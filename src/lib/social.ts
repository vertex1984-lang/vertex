/* ============================================================================
 * 轻账号/社交前端封装（2026-11-30 第二期，设计书 Drop 预售社交元素）。
 * 生产同域 /api/social/*（CF Pages Functions）；本地/预览可用
 * NEXT_PUBLIC_SOCIAL_API 指向其它地址（如 wrangler pages dev）。
 * 会话：mk_session httpOnly cookie（服务端签发），前端只判 loggedIn。
 * 降级口径：接口返回 { ok:false, error } 时调用方展示友好提示，不抛异常。
 * ========================================================================== */

const SOCIAL_API =
  process.env.NEXT_PUBLIC_SOCIAL_API || '/api/social';

export interface SocialMe {
  loggedIn: boolean;
  uid?: string;
  email?: string;
}

type Result<T> = { ok: true } & T;

async function post<T>(path: string, body: unknown): Promise<Result<T> | { ok: false; error: string }> {
  try {
    const res = await fetch(`${SOCIAL_API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || json.ok !== true) {
      return { ok: false, error: String(json.error || `请求失败（${res.status}）`) };
    }
    return json as Result<T>;
  } catch {
    return { ok: false, error: '网络异常，请稍后再试' };
  }
}

/** 当前轻账号（未登录/降级一律 loggedIn:false，不打日志） */
export async function socialMe(): Promise<SocialMe> {
  try {
    const res = await fetch(`${SOCIAL_API}/me`);
    const json = (await res.json().catch(() => ({}))) as SocialMe & { ok?: boolean };
    return { loggedIn: json.loggedIn === true, uid: json.uid, email: json.email };
  } catch {
    return { loggedIn: false };
  }
}

/** 请求 OTP。devMode=true 表示邮件服务未配置（本地测试模式，验证码由响应 devCode 携带） */
export async function requestOtp(
  email: string
): Promise<{ ok: true; devMode?: boolean; devCode?: string } | { ok: false; error: string }> {
  const r = await post<{ sent?: boolean; devCode?: string }>('/auth-request', { email });
  if (!r.ok) return r;
  return 'devCode' in r && r.devCode ? { ok: true, devMode: true, devCode: r.devCode } : { ok: true };
}

/** OTP 换会话（成功 = 服务端已 Set-Cookie） */
export async function verifyOtp(
  email: string,
  code: string
): Promise<{ ok: true; email?: string; isNew?: boolean } | { ok: false; error: string }> {
  return post<{ email?: string; isNew?: boolean }>('/auth-verify', { email, code });
}

/** 退出轻账号 */
export async function socialLogout(): Promise<void> {
  try {
    await fetch(`${SOCIAL_API}/auth-logout`, { method: 'POST' });
  } catch {
    // 静默：cookie 清理失败无碍（30 天自动过期兜底）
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
