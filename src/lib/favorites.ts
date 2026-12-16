import { getCustomerToken } from './customer';

const FAVORITES_KEY = 'makimoo-favorites';
const WISHLIST_API = '/api/wishlist';

export function getFavorites(): string[] {
  if (typeof window === 'undefined') return [];
  const saved = localStorage.getItem(FAVORITES_KEY);
  return saved ? JSON.parse(saved) : [];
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
}

function authorizationHeader(): Record<string, string> {
  const token = getCustomerToken();
  return token ? { Authorization: `Bearer ${token.accessToken}` } : {};
}

export async function pullFavoritesFromCloud(): Promise<CloudWishlist | null> {
  if (!getCustomerToken()) return null;
  try {
    const response = await fetch(WISHLIST_API, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: authorizationHeader(),
    });
    if (!response.ok) return null;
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
  if (!getCustomerToken()) return { ok: false };
  try {
    const response = await fetch(WISHLIST_API, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...authorizationHeader() },
      body: JSON.stringify({ handles: ids }),
    });
    if (!response.ok) return { ok: false };
    const body = await response.json() as { ok?: boolean; shareId?: string };
    return { ok: body.ok === true, shareId: body.shareId };
  } catch {
    return { ok: false };
  }
}

export async function syncFavoritesWithCloud(): Promise<CloudWishlist> {
  const local = getFavorites();
  const cloud = await pullFavoritesFromCloud();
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
