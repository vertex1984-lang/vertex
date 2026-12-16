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
 * 心愿单云同步（P2 2026-12-15 重建，customerId 键化）：
 * - 旧 /api/wishlist（410）已封死，永不复活；旧 wl:* 数据不迁移（单独评审项）。
 * - 新端点 /api/social/wishlist：verified Shopify 会话（同源），逐项键
 *   wishlist:{customerId}:{handle}（并发合并不丢项）。
 * - 本地 favorites 仍是离线权威；登录后提供幂等合并（本地 → 云端），绝不静默覆盖。
 * - 游客/降级：保持纯本机（下方各函数按诚实降级返回）。
 * ========================================================================== */

/** 云端心愿单读取（登录态）；游客/故障 → null（调用方保持本地） */
export async function pullFavoritesFromCloud(): Promise<string[] | null> {
  try {
    const r = await fetch('/api/social/wishlist', { credentials: 'same-origin', cache: 'no-store' });
    if (!r.ok) return null;
    const j = (await r.json()) as { loggedIn?: boolean; wishlist?: { handles?: string[] } };
    return j.loggedIn && Array.isArray(j.wishlist?.handles) ? j.wishlist!.handles : null;
  } catch {
    return null;
  }
}

/** 幂等合并本地收藏 → 云端（逐项键，部分失败 503+failedHandles 整体重试即收敛）；
 *  每批最多 1000 项（端点单请求边界），本地超过 1000 项时顺序分批，绝不静默截断；
 *  全部批次成功后拉回云端全量；任一批失败 → null，已写批次由下次幂等重试收敛。 */
export async function mergeFavoritesToCloud(localIds: string[]): Promise<string[] | null> {
  try {
    for (let i = 0; i < localIds.length; i += 1000) {
      const r = await fetch('/api/social/wishlist', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ merge: localIds.slice(i, i + 1000) }),
      });
      if (!r.ok) return null; // 503（含部分失败）：调用方保持本地，可整体重试（逐项幂等收敛）
      const j = (await r.json()) as { ok?: boolean; loggedIn?: boolean; truncated?: boolean };
      if (!(j.ok && j.loggedIn) || j.truncated) return null; // 截断绝非同步成功
    }
    return await pullFavoritesFromCloud();
  } catch {
    return null;
  }
}

/** 登录后同步：本地 → 云端幂等合并，再拉云端全量（含其他设备条目，只并集不删除本地） */
export async function syncFavoritesWithCloud(): Promise<{ cloud: string[]; merged: boolean }> {
  const local = getFavorites();
  const result = await mergeFavoritesToCloud(local);
  if (!result) return { cloud: local, merged: false }; // 降级：保持本地
  const set = new Set([...local, ...result]);
  return { cloud: Array.from(set), merged: true };
}
