/**
 * Shopify Customer Accounts 前端客户端（P0，2026-12-15）。
 *
 * 全站唯一买家登录入口 = Shopify Customer Accounts（Authorization Code + PKCE）。
 * - 状态：GET /api/shopify-auth/status（恒 200；unconfigured/unavailable 友好降级）
 * - 登录：跳 /api/shopify-auth/start?returnTo=<站内路径>
 * - 退出：POST /api/shopify-auth/logout（同源校验）→ 按返回 logoutUrl 跳转
 *   （Shopify end_session + post_logout_redirect_uri=/account；GET logout 不改状态）
 * - 旧 makimoo-customer-token（Storefront 本地 token）一律清除，绝不用于鉴权；
 *   旧 mk_session JWT cookie 由服务端 status/me 清除。
 *
 * 游客预点赞（lead 2026-12-15 验收口径）：
 * - 本地动作 { imageId, actionId, createdAt, boundCustomerId? }，≤20 条，24h TTL；
 * - 只在 verified Shopify 登录后按 source='prelogin' + liked:true 重放（绝不 toggle 重放）；
 * - flush 开始时把动作绑定实际 customerId；A logout → B login 后，A 的已绑定/处理中/
 *   过期动作绝不由 B 自动执行；身份切换后未绑定的匿名意图必须显式重确认，
 *   不静默归给新买家；服务端 journal 按 customerId 隔离，B 重放 A 的 actionId
 *   也读不到/改不到 A 的记录；
 * - ≥24h 的动作不自动执行：移入 expired 列表，由用户显式「重新点赞」生成新动作；
 * - 失败项保留可重试；只有服务端确认当前状态后才清除。
 */
'use client';

import { clearCustomerToken } from '@/lib/customer';
import { clearLocalFavorites } from '@/lib/favorites';

export interface ShopifyAuthStatus {
  configured: boolean;
  loggedIn: boolean;
  customerId?: string;
  email?: string;
  displayName?: string;
  provider?: string;
  expiresAt?: number;
  /** 网络/服务异常（与未登录区分，UI 给重试而非登录误导） */
  unavailable?: boolean;
}

export const PENDING_LIKE_TTL_MS = 24 * 3600 * 1000;
const PENDING_KEY = 'makimoo-pending-likes';
const EXPIRED_KEY = 'makimoo-expired-likes';
const LAST_CUSTOMER_KEY = 'makimoo-last-shopify-customer';
const LOGGED_OUT_AT_KEY = 'makimoo-shopify-logged-out-at';
const MAX_PENDING = 20;

export interface PendingLike {
  imageId: string;
  actionId: string;
  createdAt: number;
  /** flush 开始时绑定的实际买家；绑定后只能由该买家继续执行 */
  boundCustomerId?: string;
}

function storage(): Storage | null {
  return typeof window === 'undefined' ? null : window.localStorage;
}

function readList(key: string): PendingLike[] {
  const s = storage();
  if (!s) return [];
  try {
    const raw = JSON.parse(s.getItem(key) || '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((e): e is PendingLike => {
        const v = e as PendingLike;
        return (
          !!v &&
          typeof v.imageId === 'string' &&
          /^[A-Za-z0-9_-]{8,80}$/.test(v.actionId) &&
          Number.isFinite(v.createdAt) &&
          v.createdAt > 0
        );
      })
      .slice(0, MAX_PENDING);
  } catch {
    return [];
  }
}

function writeList(key: string, list: PendingLike[]): void {
  storage()?.setItem(key, JSON.stringify(list.slice(0, MAX_PENDING)));
}

export function getPendingLikes(): PendingLike[] {
  return readList(PENDING_KEY);
}

export function getExpiredLikes(): PendingLike[] {
  return readList(EXPIRED_KEY);
}

function emitChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('makimoo:pending-likes-changed'));
  }
}

/** 游客点爱心 401 后落地：同 imageId 只留最新动作，最多 20 条 */
export function savePendingLike(imageId: string): PendingLike {
  const entry: PendingLike = {
    imageId,
    actionId: crypto.randomUUID(),
    createdAt: Date.now(),
  };
  const rest = readList(PENDING_KEY).filter((e) => e.imageId !== imageId);
  writeList(PENDING_KEY, [entry, ...rest]);
  emitChanged();
  return entry;
}

/** 记录最近一次 verified 买家（身份切换检测依据；显式 logout 只清展示 hint，
 *  不清该基线——A→B 切换隔离依赖 last !== current 判定） */
export function recordShopifyCustomer(customerId: string): void {
  const s = storage();
  s?.setItem(LAST_CUSTOMER_KEY, customerId);
  s?.removeItem(LOGGED_OUT_AT_KEY); // 重新登录后恢复展示 hint
}

function lastShopifyCustomer(): string | null {
  return storage()?.getItem(LAST_CUSTOMER_KEY) || null;
}

/** 展示级提示（非鉴权）：是否曾有 verified Shopify 登录。仅用于营销捕获抑制等 UI 判断 */
export function hasShopifySessionHint(): boolean {
  return lastShopifyCustomer() !== null && storage()?.getItem(LOGGED_OUT_AT_KEY) == null;
}

/** 清除全部本地旧身份痕迹（Storefront token；旧 cookie 由服务端清） */
export function clearLegacyIdentity(): void {
  clearCustomerToken();
}

let statusCache: { value: ShopifyAuthStatus; at: number } | null = null;
let statusInflight: Promise<ShopifyAuthStatus> | null = null;
const STATUS_CACHE_TTL_MS = 10_000;

/** 清空 status 缓存/去重（logout、显式重试等需要新状态的场景调用） */
export function invalidateShopifyStatusCache(): void {
  statusCache = null;
}

/** 测试用：完全重置缓存与去重 */
export function resetShopifyStatusCacheForTest(): void {
  statusCache = null;
  statusInflight = null;
}

export async function getShopifyStatus(force = false): Promise<ShopifyAuthStatus> {
  clearLegacyIdentity(); // 旧 Storefront token 永远不再使用，见到即清
  // 短 TTL 缓存 + 在途去重（2026-12-24 问题5）：同一页面多个组件挂载会各发一次
  // status 请求，慢网络下登录按钮要等最慢的那次；10s 内共享同一次结果，
  // unavailable 结果不缓存（瞬时故障不能被放大成 10s 的假降级）。
  if (!force && statusCache && Date.now() - statusCache.at < STATUS_CACHE_TTL_MS) {
    return statusCache.value;
  }
  if (!force && statusInflight) return statusInflight;
  const p = (async (): Promise<ShopifyAuthStatus> => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const r = await fetch('/api/shopify-auth/status', {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));
      if (!r.ok) return { configured: true, loggedIn: false, unavailable: true };
      // 注意：这里绝不记录 last-customer —— 身份切换证据必须先留给
      // flushPendingLikes() 判定，确认/隔离 pending 后才由 flush 记录。
      const s = (await r.json()) as ShopifyAuthStatus;
      if (!s.unavailable) statusCache = { value: s, at: Date.now() };
      return s;
    } catch {
      return { configured: true, loggedIn: false, unavailable: true };
    }
  })();
  statusInflight = p;
  try {
    return await p;
  } finally {
    statusInflight = null;
  }
}

/** 仅允许站内相对路径（与服务端 sanitizeReturnTo 同口径；反斜杠一并拒绝防 `/\evil` → `//evil`） */
export function shopifyLoginUrl(returnTo?: string): string {
  const safe =
    returnTo &&
    returnTo.startsWith('/') &&
    !returnTo.startsWith('//') &&
    !returnTo.includes('://') &&
    !returnTo.includes('\\')
      ? returnTo
      : '/account/';
  return `/api/shopify-auth/start?returnTo=${encodeURIComponent(safe)}`;
}

/** 退出：POST（同源）→ logoutUrl 跳转；失败返回错误文案，不伪装成功 */
export async function shopifyLogout(): Promise<{ ok: boolean; logoutUrl?: string; error?: string }> {
  try {
    const r = await fetch('/api/shopify-auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; logoutUrl?: string; error?: string } | null;
    if (!r.ok || !j?.ok) return { ok: false, error: j?.error || 'Sign-out failed. Please retry.' };
    // 显式退出后抑制展示 hint（保留 last-customer 基线供 A→B 隔离判定）
    storage()?.setItem(LOGGED_OUT_AT_KEY, String(Date.now()));
    invalidateShopifyStatusCache(); // logout 后同页立刻重取 status 不吃 10s 缓存
    // 退出即清本机收藏与归属人（验收问题4，尽力而为）：服务器跳转路径来不及清时，
    // 由账号页的游客兜底（resolveFavoritesForSession）再清一次
    clearLocalFavorites();
    return { ok: true, logoutUrl: j.logoutUrl || '/account/?logout=local' };
  } catch {
    return { ok: false, error: 'Network error during sign-out. Please retry.' };
  }
}

export interface PendingFlushResult {
  synced: number;
  failed: number;
  /** 身份切换/他买家绑定，需用户显式重确认（保留在队列） */
  blocked: PendingLike[];
  /** ≥24h 未执行，已移入 expired 列表（绝不自动执行） */
  expired: PendingLike[];
  /** 服务端确认的当前状态（含 stale/replayed），供 UI 合并 */
  confirmed: Record<string, { liked: boolean; count: number }>;
}

/**
 * 登录后重放预点赞。只对「未绑定且同买家连续会话」或「绑定=当前买家」的动作执行；
 * 其余进入 blocked，等待用户显式重确认（reconfirmPendingLikes）。
 */
export async function flushPendingLikes(customerId: string): Promise<PendingFlushResult> {
  const result: PendingFlushResult = { synced: 0, failed: 0, blocked: [], expired: [], confirmed: {} };
  const queue = readList(PENDING_KEY);
  const last = lastShopifyCustomer();
  if (queue.length === 0) {
    recordShopifyCustomer(customerId); // 无 pending 也要推进身份基线
    return result;
  }
  const blockedKeep: PendingLike[] = [];
  const executable: PendingLike[] = [];
  const expiredAll = readList(EXPIRED_KEY);
  const now = Date.now();

  // 第一遍：分类 + 绑定（先于任何网络请求落盘，确保 A→B 切换可检测）
  for (const entry of queue) {
    if (now - entry.createdAt >= PENDING_LIKE_TTL_MS) {
      result.expired.push(entry);
      expiredAll.unshift(entry);
      continue;
    }
    if (entry.boundCustomerId && entry.boundCustomerId !== customerId) {
      result.blocked.push(entry); // A 的动作绝不自动归给 B
      blockedKeep.push(entry);
      continue;
    }
    if (!entry.boundCustomerId && last && last !== customerId) {
      result.blocked.push(entry); // 身份切换后的匿名意图：必须显式重确认
      blockedKeep.push(entry);
      continue;
    }
    entry.boundCustomerId = customerId; // flush 开始即绑定实际买家
    executable.push(entry);
  }
  writeList(PENDING_KEY, [...blockedKeep, ...executable]);

  const removed = new Set<string>(); // 已确认 / 服务端过期 / 永久冲突 → 出队
  for (const entry of executable) {
    try {
      const r = await fetch('/api/social/like', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageId: entry.imageId,
          liked: true,
          source: 'prelogin',
          actionId: entry.actionId,
          createdAt: entry.createdAt,
        }),
      });
      const j = (await r.json().catch(() => null)) as
        | { ok?: boolean; liked?: boolean; count?: number; expired?: boolean }
        | null;
      if (r.ok && j?.ok) {
        result.synced += 1;
        result.confirmed[entry.imageId] = { liked: j.liked === true, count: j.count ?? 0 };
        removed.add(entry.actionId);
        continue;
      }
      if (j?.expired) {
        result.expired.push(entry);
        expiredAll.unshift(entry);
        removed.add(entry.actionId);
        continue;
      }
      if (r.status === 400) {
        result.failed += 1; // 永久冲突（payload 不符等）：出队，不无限重试
        removed.add(entry.actionId);
        continue;
      }
      result.failed += 1; // 401/403/503/5xx：保留可重试
      if (r.status === 401) break; // 会话失效：剩余留队列，下次登录再试
    } catch {
      result.failed += 1;
      break; // 网络异常：停止本轮，剩余全部保留
    }
  }
  writeList(
    PENDING_KEY,
    [...blockedKeep, ...executable].filter((e) => !removed.has(e.actionId))
  );
  writeList(EXPIRED_KEY, expiredAll.slice(0, MAX_PENDING));
  recordShopifyCustomer(customerId); // 全部判定完成后才推进身份基线
  emitChanged();
  return result;
}

/**
 * 显式用户重确认：为 blocked/expired 动作生成全新 actionId + createdAt 并绑定当前买家
 * （用户点击 = 新的点赞意图），随后按正常 flush 执行。绝不自动调用。
 */
export function reconfirmPendingLikes(entries: PendingLike[], customerId: string): void {
  const now = Date.now();
  const fresh: PendingLike[] = entries.map((e) => ({
    imageId: e.imageId,
    actionId: crypto.randomUUID(),
    createdAt: now,
    boundCustomerId: customerId,
  }));
  const oldIds = new Set(entries.map((e) => e.actionId));
  const rest = readList(PENDING_KEY).filter((e) => !oldIds.has(e.actionId));
  writeList(PENDING_KEY, [...fresh, ...rest]);
  writeList(
    EXPIRED_KEY,
    readList(EXPIRED_KEY).filter((e) => !oldIds.has(e.actionId))
  );
  emitChanged();
}

/** 用户显式丢弃 expired 记录（清理提示） */
export function dismissExpiredLikes(): void {
  writeList(EXPIRED_KEY, []);
  emitChanged();
}
