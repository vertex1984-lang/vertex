const FAVORITES_KEY = 'makimoo-favorites';

export function getFavorites(): string[] {
  if (typeof window === 'undefined') return [];
  const saved = localStorage.getItem(FAVORITES_KEY);
  return saved ? JSON.parse(saved) : [];
}

export function isFavorite(id: string): boolean {
  return getFavorites().includes(id);
}

// 切换收藏态，返回切换后是否为收藏；并广播事件给 Header 角标等监听方
export function toggleFavorite(id: string): boolean {
  const favorites = getFavorites();
  const index = favorites.indexOf(id);
  if (index >= 0) {
    favorites.splice(index, 1);
  } else {
    favorites.push(id);
  }
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
  return index < 0;
}

// 剪掉目录里已不存在的收藏 id（ghost），保持原顺序；有变更时写回并广播事件，
// 让 Header 角标与收藏页网格数量一致（角标按 localStorage id 计数）
export function pruneFavorites(keep: (id: string) => boolean): string[] {
  const favorites = getFavorites();
  const pruned = favorites.filter(keep);
  if (pruned.length !== favorites.length) {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(pruned));
    window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
  }
  return pruned;
}

/* ============================================================================
 * 心愿单云同步（P0 2026-12-15 退役）：旧 /api/wishlist 以「调用方传 customerId +
 * 共享 x-wishlist-token」授权，任何访客可伪造/读写他人 wl:{customerId}，不满足
 * P0 买家身份底线，服务端已整体返回 410。以下为安全 no-op 兼容层：
 * 本地收藏（makimoo-favorites）完全保留；云端 buyer-scoped 心愿单待 P2 评审重建。
 * ========================================================================== */

/** @deprecated P0：云端心愿单已退役，永远返回 null（调用方按「云不可达」保持本地） */
export async function pullFavoritesFromCloud(_customerId: string): Promise<string[] | null> {
  void _customerId;
  return null;
}

/** @deprecated P0：不再向任何云端写入心愿单 */
export async function pushFavoritesToCloud(_customerId: string, _ids: string[]): Promise<boolean> {
  void _customerId;
  void _ids;
  return false;
}

/** @deprecated P0：云同步关闭，返回本地列表（不写回、不广播、不联网） */
export async function syncFavoritesWithCloud(_customerId: string): Promise<string[]> {
  void _customerId;
  return getFavorites();
}
