/* ============================================================================
 * 社交前端封装（P0 2026-12-15 重写）。
 * 旧邮箱 OTP 轻账号（mk_session JWT）已退役：auth-request/auth-verify 服务端返回 410，
 * mk_session 永不再签发。唯一买家身份 = verified Shopify Customer Accounts。
 * 本文件仅保留兼容封装；新代码请直接用 @/lib/shopify-auth。
 * ========================================================================== */

import { getShopifyStatus, shopifyLogout, type ShopifyAuthStatus } from '@/lib/shopify-auth';

export interface SocialMe {
  loggedIn: boolean;
  /** = verified Shopify customerId（不再有独立 uid） */
  uid?: string;
  email?: string;
  unavailable?: boolean;
}

/** 当前账号（未登录 loggedIn:false；临时故障 unavailable:true，由 UI 给重试）。
 *  3s 超时（2026-12-24 问题2 打回批）：点赞点击路径会调用本函数做会话核准，
 *  慢网下不能让交互无限等待——超时按 unavailable 处理（本地保存，不给误导提示）。 */
export async function socialMe(): Promise<SocialMe> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<ShopifyAuthStatus>((resolve) => {
    timer = setTimeout(() => resolve({ configured: true, loggedIn: false, unavailable: true }), 3000);
  });
  try {
    const s: ShopifyAuthStatus = await Promise.race([getShopifyStatus(), timeout]);
    return {
      loggedIn: s.loggedIn === true,
      uid: s.customerId,
      email: s.email,
      unavailable: s.unavailable,
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

const RETIRED = { ok: false as const, error: 'Email code sign-in has been retired. Please use Sign in with Shopify.' };

/** @deprecated P0：OTP 已退役（服务端 410） */
export async function requestOtp(_email: string): Promise<{ ok: true; devMode?: boolean; devCode?: string } | { ok: false; error: string }> {
  void _email;
  return RETIRED;
}

/** @deprecated P0：OTP 已退役（服务端 410） */
export async function verifyOtp(
  _email: string,
  _code: string
): Promise<{ ok: true; email?: string; isNew?: boolean } | { ok: false; error: string }> {
  void _email;
  void _code;
  return RETIRED;
}

/** 退出 = Shopify 统一登出（POST 同源校验；降级时本地登出） */
export async function socialLogout(): Promise<void> {
  const r = await shopifyLogout();
  if (r.ok && typeof window !== 'undefined') {
    window.location.href = r.logoutUrl || '/account/?logout=local';
  }
}

/* ============================================================================
 * 点赞本地预点（2026-12-07 完整版定稿：登录才计数 + 未登录本地预点 + 登录后补记）。
 * localStorage key = mk-social-pending-likes（imageId 数组）；登录后 replay 逐条补记。
 * ========================================================================== */

const PENDING_LIKES_KEY = 'mk-social-pending-likes';

export function getPendingLikes(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING_LIKES_KEY) || '[]') as unknown;
    return Array.isArray(raw) ? raw.map(String).slice(0, 100) : [];
  } catch {
    return [];
  }
}

export function addPendingLike(imageId: string): void {
  const ids = getPendingLikes();
  if (!ids.includes(imageId)) ids.push(imageId);
  localStorage.setItem(PENDING_LIKES_KEY, JSON.stringify(ids.slice(-100)));
}

export function removePendingLike(imageId: string): void {
  localStorage.setItem(PENDING_LIKES_KEY, JSON.stringify(getPendingLikes().filter((i) => i !== imageId)));
}

/* ============================================================================
 * 场景评价（社交三期 2026-12-08 需求2）。GET 列表（倒序分页）/ POST 发表（登录态）。
 * 降级口径：degraded / KV 缺失 → ok:false + error，调用方展示友好提示不抛异常。
 * ========================================================================== */

/** 社交 API 基址（Pages Functions 同源；cookie 会话鉴权，credentials 默认 same-origin） */
const SOCIAL_API = '/api/social';

/** POST JSON 小封装（P0 合并修复：重写时遗留的 helper，2026-12-17 补回） */
async function post<T extends object>(path: string, body: unknown): Promise<({ ok: true } & T) | { ok: false; error: string; needLogin?: boolean }> {
  try {
    const res = await fetch(`${SOCIAL_API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok && json.ok === true) return { ok: true, ...(json as unknown as T) } as { ok: true } & T;
    return { ok: false, error: String(json.error || `请求失败（${res.status}）`), needLogin: json.needLogin === true };
  } catch {
    return { ok: false, error: '网络异常，请稍后再试' };
  }
}

export interface SceneComment {
  id: string;
  email: string;
  text: string;
  createdAt: string;
}

export async function fetchComments(
  scene: string,
  page: number
): Promise<{ ok: true; comments: SceneComment[]; total: number; hasMore: boolean; degraded?: boolean } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${SOCIAL_API}/comments?scene=${encodeURIComponent(scene)}&page=${page}`);
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok && json.ok === true) {
      return {
        ok: true,
        comments: Array.isArray(json.comments) ? (json.comments as SceneComment[]) : [],
        total: Number(json.total || 0),
        hasMore: json.hasMore === true,
        degraded: json.degraded === true,
      };
    }
    return { ok: false, error: String(json.error || `请求失败（${res.status}）`) };
  } catch {
    return { ok: false, error: '网络异常，请稍后再试' };
  }
}

export async function postComment(
  scene: string,
  text: string
): Promise<{ ok: true; comment: SceneComment } | { ok: false; error: string; needLogin?: boolean }> {
  const r = await post<{ comment: SceneComment }>('/comments', { scene, text });
  if (!r.ok) return r;
  return { ok: true, comment: r.comment };
}

/* ============================================================================
 * 积分商城（2026-12-11 积分兑换落地批）。GET 概览 / POST 兑换。
 * 降级口径：degraded / 接口不可用 → ok:false + error，调用方展示友好提示。
 * ========================================================================== */

export interface RedeemTierCfg {
  type: string;
  cost: number;
  title: string;
  desc: string;
  kind: 'coupon' | 'freeship' | 'gift' | 'vote';
  minSpent?: string;
  amount?: number;
}

export interface PointLogEntry {
  delta: number;
  reason: string;
  ts: number;
}

export interface PointsEntitlement {
  id: string;
  type: string;
  kind: string;
  title: string;
  code?: string;
  minSpent?: string;
  amount?: number;
  status: string;
  expiresAt?: string;
  createdAt?: string;
  handle?: string;
  note?: string;
}

export interface PointsSummary {
  balance: number;
  log: PointLogEntry[];
  entitlements: PointsEntitlement[];
  monthRedeemed: number;
  monthlyLimit: number;
  tiers: RedeemTierCfg[];
  expiryNote?: string;
  degraded?: boolean;
  uid?: string;
}

export async function fetchPointsSummary(): Promise<PointsSummary | { ok: false; error: string; needLogin?: boolean }> {
  try {
    const res = await fetch(`${SOCIAL_API}/points`);
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok && json.ok === true) return json as unknown as PointsSummary;
    return { ok: false, error: String(json.error || `Request failed (${res.status})`), needLogin: json.needLogin === true };
  } catch {
    return { ok: false, error: 'Network error, please try again' };
  }
}

export async function redeemReward(
  tier: string,
  handle?: string,
  requestId?: string
): Promise<{ ok: true; entitlement: PointsEntitlement; balance: number } | { ok: false; error: string }> {
  const r = await post<{ entitlement: PointsEntitlement; balance: number }>('/points', { tier, handle, requestId });
  if (!r.ok) return r;
  return { ok: true, entitlement: r.entitlement, balance: r.balance };
}

/** 登录后补记：逐条 POST 待补点赞，成功的从队列移除；返回仍待补数量 */
export async function replayPendingLikes(): Promise<number> {
  const pending = getPendingLikes();
  if (pending.length === 0) return 0;
  const remaining: string[] = [];
  for (const imageId of pending) {
    try {
      // mode=replay：服务端已赞时幂等成功出队（不 toggle 取消——跨设备防误取消，2026-12-07 P2 修复）
      const res = await fetch(`${SOCIAL_API}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageId, mode: 'replay' }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean };
      if (json.ok === true) continue; // 补记成功（已赞过也算成功幂等，跳过）
    } catch {
      // 网络失败保留待重试
    }
    remaining.push(imageId);
  }
  localStorage.setItem(PENDING_LIKES_KEY, JSON.stringify(remaining));
  return remaining.length;
}
