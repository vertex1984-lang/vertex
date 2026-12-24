'use client';

import { useEffect, useState } from 'react';
import ProductCard from '@/components/ProductCard';
import { v2url } from '@/lib/v2paths';
import { pruneFavorites, syncFavoritesWithCloud, resolveFavoritesForSession, isOwnedBySession, type FavoritesOwnerStatus } from '@/lib/favorites';
import { PRODUCTS_DATA, enrichProductsWithShopifyData, MakimooProduct } from '@/data/products';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/**
 * /account/wishlist：心愿单 = 本地 localStorage 与主站 D1
 * /api/wishlist（cookie 会话鉴权，浏览器不接触 token）「拉取合并 → 本地 → 覆盖回写」后的并集视图。
 * 全站统一使用本页展示心愿（ProductCard 网格，登录时爱心移除后回写 D1）。
 * 登录态判定 2026-12-17 改用 useShopifyStatus()（统一账号 cookie 会话）：
 * 登录才触发云端同步；游客只显示本机心愿单 + 登录提示，绝不触发上云请求。
 */
export default function AccountWishlistPage() {
  const { status, loading } = useShopifyStatus();
  const loggedIn = status?.loggedIn === true;
  const [products, setProducts] = useState<MakimooProduct[] | null>(null);
  const [syncMsg, setSyncMsg] = useState('');
  const [shareId, setShareId] = useState('');

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    // 会话快照：所有归属判断都集中在 favorites.ts（resolve/isOwnedBy），页面不自行判断
    const ownerStatus: FavoritesOwnerStatus | null = status
      ? { loggedIn: status.loggedIn === true, customerId: status.customerId, unavailable: status.unavailable === true }
      : null;
    const run = async () => {
      if (loggedIn) {
        // 云合并——syncFavoritesWithCloud 内部走集中归属判断（无主人合并/本人合并/他人丢弃/不确定跳过）
        const synced = await syncFavoritesWithCloud(ownerStatus!);
        if (cancelled) return;
        setShareId(synced.shareId || '');
        setSyncMsg(
          synced.loadFailed
            ? "Couldn't load your account wishlist. Please try again later."
            : synced.synced
              ? 'Synced to your account.'
              : 'Saved on this device. Cloud sync is temporarily unavailable.'
        );
      } else {
        // 游客兜底（验收问题4）：status 已返回、非 unavailable 时经集中判断清理退出残留
        // （有主人 → 清空并广播；纯游客无主人 → 保留）。unavailable/加载中绝不触发清空。
        resolveFavoritesForSession(ownerStatus);
        setShareId('');
        setSyncMsg('Saved on this device. Sign in to sync your wishlist to your account.');
      }
      renderLocal();
    };
    run();
    const refresh = () => {
      if (cancelled) return;
      renderLocal();
      // 本地变化（爱心移除）→ 登录且确属当前用户才推云端（isOwnedBySession 集中闸门）
      if (loggedIn && isOwnedBySession(ownerStatus)) void pushQuiet();
    };
    window.addEventListener('makimoo:favorites-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('makimoo:favorites-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, loggedIn]);

  function renderLocal() {
    const enriched = enrichProductsWithShopifyData(PRODUCTS_DATA);
    const inCatalog = new Set(enriched.map((p) => p.id));
    const kept = pruneFavorites((id) => inCatalog.has(id)).slice().reverse();
    setProducts(kept.map((id) => enriched.find((p) => p.id === id)).filter((p): p is MakimooProduct => Boolean(p)));
  }

  const count = products?.length ?? 0;

  /** 复制随机 shareId 的公开只读链接；旧 customerId 链接由接口兼容 */
  async function copyShareLink() {
    if (!shareId) {
      setSyncMsg(
        loggedIn
          ? 'Cloud sync is unavailable. Your list is saved on this device; please try sharing again later.'
          : 'Sign in to sync your wishlist to your account before sharing it.'
      );
      return;
    }
    const link = `${window.location.origin}${v2url('/wishlist/')}?w=${encodeURIComponent(shareId)}`;
    try {
      await navigator.clipboard.writeText(link);
      setSyncMsg('Share link copied — anyone with it can view this list.');
    } catch {
      // 剪贴板权限被拒（http 环境等）：退化为显示链接让用户手动复制
      setSyncMsg(`Share link: ${link}`);
    }
  }

  async function pushQuiet() {
    const { pushFavoritesToCloud } = await import('@/lib/favorites');
    const { getFavorites } = await import('@/lib/favorites');
    const saved = await pushFavoritesToCloud(getFavorites().slice().reverse());
    if (saved.shareId) setShareId(saved.shareId);
    if (!saved.ok) setSyncMsg('Saved on this device. Cloud sync is temporarily unavailable.');
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-charcoal">Wishlist ({count})</h2>
        <div className="flex items-center gap-3">
          {count > 0 && (
            <button onClick={copyShareLink} className="text-xs font-semibold text-brand hover:underline underline-offset-2">
              ⇗ Share
            </button>
          )}
          {syncMsg && count > 0 && <span className="text-[11px] text-charcoal-light">{syncMsg}</span>}
        </div>
      </div>

      {products === null ? null : products.length === 0 ? (
        <div className="rounded-2xl border border-warm-gray bg-white p-8 text-center">
          <h3 className="text-lg font-bold text-charcoal mb-2">Your wishlist is empty</h3>
          <p className="text-xs text-charcoal-light mb-5">
            {loggedIn
              ? 'Tap the heart on any product to save it here — synced to your account.'
              : 'Tap the heart on any product to save it here. Sign in to sync it to your account.'}
          </p>
          <a href={v2url('/categories/')} className="inline-block px-7 py-2.5 rounded-full border-2 border-brand text-brand text-xs font-semibold uppercase tracking-wide transition hover:bg-brand hover:text-cream">
            Discover products
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 lg:gap-6">
          {products.map((p) => {
            const unavailable = p.hasShopifyData && !p.shopifyAvailable;
            return (
              <div key={p.id} className={`relative ${unavailable ? 'opacity-60' : ''}`}>
                <ProductCard product={p} href={v2url(`/products/${p.handle}/`)} imageFit="cover" />
                {unavailable && (
                  <span className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full bg-charcoal/80 text-cream text-[10px] font-semibold tracking-widest uppercase">Unavailable</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
