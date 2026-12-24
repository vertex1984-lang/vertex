const FAVORITES_KEY = 'makimoo-favorites';
/** 本机收藏归属人（Shopify Customer GID）。验收问题4（2026-12-24）：
 *  没有归属判断时，A 退出后本机残留收藏会被 B 登录时整份并入 B 的账号——错并。
 *  有意保留的兼容口径：老设备/游客先点的心没有主人键，按「无主人」处理——
 *  登录时合并一次并写上主人（保留游客先收藏、登录后自动入库的既有体验）。 */
const FAVORITES_OWNER_KEY = 'makimoo-favorites-owner';
const WISHLIST_API = '/api/wishlist';

export function getFavorites(): string[] {
  if (typeof window === 'undefined') return [];
  const saved = localStorage.getItem(FAVORITES_KEY);
  return saved ? JSON.parse(saved) : [];
}

export function getFavoritesOwner(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(FAVORITES_OWNER_KEY);
}

function setFavoritesOwner(owner: string | null): void {
  if (typeof window === 'undefined') return;
  if (owner) localStorage.setItem(FAVORITES_OWNER_KEY, owner);
  else localStorage.removeItem(FAVORITES_OWNER_KEY);
}

/** 清空本机收藏 + 主人标记并广播（游客兜底清理 / 归属切换丢弃 / logout 尽力清理共用） */
export function clearLocalFavorites(): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(FAVORITES_KEY, '[]');
  setFavoritesOwner(null);
  window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
}

/** 会话快照（由调用方从 useShopifyStatus 的 status 取值传入，favorites.ts 不自己探测） */
export interface FavoritesOwnerStatus {
  loggedIn: boolean;
  customerId?: string;
  unavailable?: boolean;
}

export type FavoritesMergeAction =
  | 'merged'    // 无主人（游客先点/老设备）或主人=当前用户 → 本机并入云端
  | 'kept'      // 纯游客（无主人且未登录）→ 本机保留
  | 'discarded' // 主人≠当前用户 → 丢弃本机，以云端为准渲染，主人改为当前用户
  | 'cleared'   // 退出后残留（游客态但有主人）→ 兜底清空并广播
  | 'skipped';  // 加载中 / unavailable / 登录但拿不到 customerId → 宁可不同步，不可错并

/**
 * 「登录时怎么合」的集中判断（验收问题4，2026-12-24）。所有同步/上传调用点必须走这里，
 * 不得各自实现归属判断：
 * - 无主人：合并进账号，主人记为当前用户（保留游客先收藏的既有体验）
 * - 主人 = 当前用户：合并
 * - 主人 ≠ 当前用户：丢弃本机收藏（云端为准渲染），主人改为当前用户
 * - 登录但拿不到 customerId、或 unavailable、或 status 未返回：不动本机、不上传、不合并
 */
export function resolveFavoritesForSession(status: FavoritesOwnerStatus | null): { action: FavoritesMergeAction; handles: string[] } {
  if (typeof window === 'undefined') return { action: 'skipped', handles: getFavorites() };
  if (!status || status.unavailable) {
    // 加载中/会话状态查不到：绝不清空、绝不上传（宁可不同步，不可错并）
    return { action: 'skipped', handles: getFavorites() };
  }
  if (!status.loggedIn) {
    // 游客态：有主人 = 退出后的残留（退出走服务器跳转、客户端来不及清的兜底）→ 清空
    if (getFavoritesOwner()) {
      clearLocalFavorites();
      return { action: 'cleared', handles: [] };
    }
    // 无主人 = 纯游客本机收藏，保留
    return { action: 'kept', handles: getFavorites() };
  }
  if (!status.customerId) {
    // 登录但拿不到 customerId：不确定归属，不动本机、不上传
    return { action: 'skipped', handles: getFavorites() };
  }
  const owner = getFavoritesOwner();
  if (owner === status.customerId) {
    return { action: 'merged', handles: getFavorites() };
  }
  if (!owner) {
    // 老设备存量/游客先点：无主人键 → 合并一次并写上主人（有意保留既有体验，见文件头注释）
    setFavoritesOwner(status.customerId);
    return { action: 'merged', handles: getFavorites() };
  }
  // 主人 ≠ 当前用户：本机收藏是上一位账号的残留 → 丢弃，以云端为准
  clearLocalFavorites();
  setFavoritesOwner(status.customerId);
  return { action: 'discarded', handles: [] };
}

/** pushQuiet 等写云调用点的闸门：仅「已登录 + 有 customerId + 本机收藏确属当前用户」才放行 */
export function isOwnedBySession(status: FavoritesOwnerStatus | null): boolean {
  if (typeof window === 'undefined') return false;
  if (!status || status.unavailable || !status.loggedIn || !status.customerId) return false;
  return resolveFavoritesForSession(status).action === 'merged';
}

export function isFavorite(id: string): boolean {
  return getFavorites().includes(id);
}

export function toggleFavorite(id: string): boolean {
  const favorites = getFavorites();
  const index = favorites.indexOf(id);
  if (index >= 0) favorites.splice(index, 1);
  else favorites.push(id);
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
  return index < 0;
}

export function pruneFavorites(keep: (id: string) => boolean): string[] {
  const favorites = getFavorites();
  const pruned = favorites.filter(keep);
  if (pruned.length !== favorites.length) {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(pruned));
    window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
  }
  return pruned;
}

export interface CloudWishlist {
  handles: string[];
  shareId?: string;
  synced: boolean;
  /** 仅 discarded 且拉云端失败：账号心愿单暂时加载不了（页面文案据此区分，不说“本机保存”） */
  loadFailed?: boolean;
}

export async function pullFavoritesFromCloud(): Promise<CloudWishlist | null> {
  try {
    // 鉴权走 cookie 会话（HttpOnly，token 只在服务端 KV），浏览器不接触 token；
    // 401（未登录/会话失效）= 诚实降级：返回 null，前端保持本地心愿单。
    const response = await fetch(WISHLIST_API, {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (response.status === 401 || !response.ok) return null;
    const body = await response.json() as { handles?: string[]; shareId?: string };
    return {
      handles: Array.isArray(body.handles) ? body.handles : [],
      shareId: body.shareId,
      synced: true,
    };
  } catch {
    return null;
  }
}

export async function pullSharedFavorites(share: string): Promise<string[] | null> {
  try {
    const response = await fetch(`${WISHLIST_API}?share=${encodeURIComponent(share)}`, { cache: 'no-store' });
    if (!response.ok) return null;
    const body = await response.json() as { handles?: string[] };
    return Array.isArray(body.handles) ? body.handles : [];
  } catch {
    return null;
  }
}

export async function pushFavoritesToCloud(ids: string[]): Promise<{ ok: boolean; shareId?: string }> {
  try {
    // 鉴权走 cookie 会话；401（未登录/会话失效）= 诚实失败，不静默假装成功
    const response = await fetch(WISHLIST_API, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handles: ids }),
    });
    if (response.status === 401 || !response.ok) return { ok: false };
    const body = await response.json() as { ok?: boolean; shareId?: string };
    return { ok: body.ok === true, shareId: body.shareId };
  } catch {
    return { ok: false };
  }
}

/**
 * 登录态同步（集中归属判断的唯一同步入口，2026-12-24 验收问题4）：
 * resolveFavoritesForSession 判定后，merged 走「拉云端 → 并集写本地 → 覆盖回写云端」。
 * skipped/cleared 绝不上传本机内容；discarded（2026-12-24 二审）= 本机已清空后仍拉云端，
 * 成功 → 云端 handles 覆盖写本地（synced:true），失败 → 本机保持空 + loadFailed:true。
 */
export async function syncFavoritesWithCloud(status: FavoritesOwnerStatus): Promise<CloudWishlist> {
  const outcome = resolveFavoritesForSession(status);
  const local = outcome.handles;
  const cloud = await pullFavoritesFromCloud();
  if (outcome.action === 'discarded') {
    if (cloud === null) {
      // 拉失败：本机保持已清空，页面按“暂时无法加载账号心愿单”提示（不说“本机保存”）
      return { handles: [], synced: false, loadFailed: true };
    }
    // 以云端为准真正落地：云端 handles 覆盖写本地（全程绝不把本机旧内容上传）
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(cloud.handles));
    window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
    return { handles: cloud.handles, shareId: cloud.shareId, synced: true };
  }
  if (outcome.action !== 'merged') {
    // skipped（不可错并）/cleared：保持本地（或已清空）现状，不动云端
    return { handles: local, synced: false };
  }
  if (cloud === null) return { handles: local, synced: false };
  const merged = [...local, ...cloud.handles.filter((id) => !local.includes(id))];
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(merged));
  window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
  let shareId = cloud.shareId;
  let synced = true;
  if (JSON.stringify(merged) !== JSON.stringify(cloud.handles) || !shareId) {
    const saved = await pushFavoritesToCloud(merged);
    synced = saved.ok;
    shareId = saved.shareId || shareId;
  }
  return { handles: merged, shareId, synced };
}
