'use client';

import { useEffect, useState } from 'react';
import ProductCard from '@/components/ProductCard';
import { v2url } from '@/lib/v2paths';
import { pruneFavorites, syncFavoritesWithCloud } from '@/lib/favorites';
import { PRODUCTS_DATA, enrichProductsWithShopifyData, MakimooProduct } from '@/data/products';
import { useCustomer } from '@/lib/use-customer';
import AccountGuard from '@/components/v2/AccountGuard';

/**
 * /account/wishlist：登录态心愿单 = 本地 localStorage 与主站 D1
 * /api/wishlist（Shopify 会话鉴权）「拉取合并 → 本地 → 覆盖回写」后的并集视图。
 * 渲染口径与游客 /favorites/ 页一致（ProductCard 网格，爱心移除后回写 D1）。
 * 守卫 2026-12-08 从 account/layout 下沉：本子页需 Shopify 顾客态，游客 → /login。
 */
export default function AccountWishlistPage() {
  return (
    <AccountGuard>
      <AccountWishlistInner />
    </AccountGuard>
  );
}

function AccountWishlistInner() {
  const { profile, loading } = useCustomer();
  const [products, setProducts] = useState<MakimooProduct[] | null>(null);
  const [syncMsg, setSyncMsg] = useState('');
  const [shareId, setShareId] = useState('');

  useEffect(() => {
    if (loading || !profile) return;
    let cancelled = false;
    const run = async () => {
      // 云合并（本地为主，云端并入；失败保持本地）
      const synced = await syncFavoritesWithCloud();
      if (cancelled) return;
      setShareId(synced.shareId || '');
      const enriched = enrichProductsWithShopifyData(PRODUCTS_DATA);
      const inCatalog = new Set(enriched.map((p) => p.id));
      const kept = pruneFavorites((id) => inCatalog.has(id)).slice().reverse();
      setProducts(kept.map((id) => enriched.find((p) => p.id === id)).filter((p): p is MakimooProduct => Boolean(p)));
      setSyncMsg(synced.synced ? 'Synced to your account.' : 'Saved on this device. Cloud sync is temporarily unavailable.');
    };
    run();
    const refresh = () => {
      if (cancelled) return;
      const enriched = enrichProductsWithShopifyData(PRODUCTS_DATA);
      const inCatalog = new Set(enriched.map((p) => p.id));
      const kept = pruneFavorites((id) => inCatalog.has(id)).slice().reverse();
      setProducts(kept.map((id) => enriched.find((p) => p.id === id)).filter((p): p is MakimooProduct => Boolean(p)));
      // 本地变化（爱心移除）→ 推云端
      void pushQuiet(kept);
    };
    window.addEventListener('makimoo:favorites-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('makimoo:favorites-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, profile?.id]);

  if (loading || !profile) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-6 bg-warm-gray rounded w-1/3" />
        <div className="h-40 bg-warm-gray rounded-2xl" />
      </div>
    );
  }

  const count = products?.length ?? 0;

  /** 复制随机 shareId 的公开只读链接；旧 customerId 链接由接口兼容 */
  async function copyShareLink() {
    if (!profile) return;
    if (!shareId) {
      setSyncMsg('Cloud sync is unavailable. Your list is saved on this device; please try sharing again later.');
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

  async function pushQuiet(ids: string[]) {
    const { pushFavoritesToCloud } = await import('@/lib/favorites');
    const saved = await pushFavoritesToCloud(ids.slice().reverse());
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
          <p className="text-xs text-charcoal-light mb-5">Tap the heart on any product to save it here — synced to your account.</p>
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
