'use client';

import { useEffect, useState } from 'react';
import ProductCard from '@/components/ProductCard';
import { v2url } from '@/lib/v2paths';
import { pruneFavorites, pullFavoritesFromCloud, getFavorites } from '@/lib/favorites';
import { useShopifyStatus } from '@/lib/use-shopify-status';
import { PRODUCTS_DATA, enrichProductsWithShopifyData, MakimooProduct } from '@/data/products';

/**
 * 共用心愿单界面（缺口二，2026-12-16）：/favorites 与 /account/wishlist 共用，
 * 避免两页逻辑分叉。
 * - 登录：显示云端 ∪ 本机心愿单；本机未同步项给 "Sync to my account" 按钮
 *   （本机 → 云端幂等合并，绝不静默覆盖）；同步失败诚实提示可重试。
 * - 游客：仍显示本机，文案 "保存在本机，登录后可同步到账号"，绝不触发上云。
 * 网格：最近收藏在前；卡片爱心点击即移除；已下架产品灰显 + Unavailable 角标。
 */
export default function WishlistGrid() {
  // null = 尚未挂载（SSR/首帧），避免 hydration 不一致
  const [products, setProducts] = useState<MakimooProduct[] | null>(null);
  const { status } = useShopifyStatus();
  const [syncState, setSyncState] = useState<'idle' | 'busy' | 'done' | 'unavailable'>('idle');
  const [cloudIds, setCloudIds] = useState<string[]>([]);

  const refresh = () => {
    const enriched = enrichProductsWithShopifyData(PRODUCTS_DATA);
    const inCatalog = new Set(enriched.map((p) => p.id));
    // 先剪掉目录里已不存在的 ghost id（写回 localStorage 并同步 Header 角标），再渲染网格
    const ids = pruneFavorites((id) => inCatalog.has(id)).slice().reverse();
    setProducts(
      ids
        .map((id) => enriched.find((p) => p.id === id))
        .filter((p): p is MakimooProduct => Boolean(p))
    );
  };

  useEffect(() => {
    refresh();
    window.addEventListener('makimoo:favorites-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('makimoo:favorites-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  // 登录后拉云端（用于合并提示与并集展示）；游客绝不触发上云请求
  useEffect(() => {
    if (status?.loggedIn !== true) {
      setCloudIds([]);
      return;
    }
    void pullFavoritesFromCloud().then((h) => setCloudIds(h || []));
  }, [status?.loggedIn]);
  const localOnly = getFavorites().filter((id) => !cloudIds.includes(id));

  async function mergeToCloud() {
    if (syncState === 'busy') return;
    setSyncState('busy');
    const { mergeFavoritesToCloud, pullFavoritesFromCloud } = await import('@/lib/favorites');
    const m = await mergeFavoritesToCloud(getFavorites());
    if (!m) {
      setSyncState('unavailable');
      return;
    }
    const all = await pullFavoritesFromCloud();
    setSyncState('done');
    // 云端全量并集写回本地（只增不删），刷新网格与角标
    const current = new Set(getFavorites());
    for (const id of all || m) current.add(id);
    localStorage.setItem('makimoo-favorites', JSON.stringify(Array.from(current)));
    setCloudIds(all || m);
    window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
  }

  return (
    <>
      {/* 云端同步提示条（仅登录显示；游客本机口径在空态/副标题文案中体现） */}
      {status?.loggedIn && (
        <section className="max-w-[1400px] lg:max-w-none lg:w-[80%] mx-auto px-3 lg:px-10 pt-8">
          <div className="rounded-2xl border border-warm-gray bg-cream/50 p-4 text-xs text-charcoal-light">
            {syncState === 'done' ? (
              <p>Wishlist synced to your account. Items you save on this device are merged in — nothing is overwritten.</p>
            ) : syncState === 'unavailable' ? (
              <p>Cloud sync is temporarily unavailable. Your wishlist is safe on this device — please retry later.</p>
            ) : syncState === 'busy' ? (
              <p>Syncing…</p>
            ) : localOnly.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>
                  {localOnly.length} saved {localOnly.length === 1 ? 'item is' : 'items are'} only on this device.
                  Sync them to your account to keep them across sign-ins.
                </p>
                <button
                  onClick={() => void mergeToCloud()}
                  className="rounded-full border-2 border-brand px-4 py-1 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
                >
                  Sync to my account
                </button>
              </div>
            ) : (
              <p>Signed in — your wishlist is saved to your account and available on every device you sign in from.</p>
            )}
          </div>
        </section>
      )}

      <section className="max-w-[1400px] lg:max-w-none lg:w-[80%] mx-auto px-3 lg:px-10 py-10 lg:py-14">
        {products === null ? null : products.length === 0 ? (
          /* 空状态：心形线框 + 引导；文案按登录态区分 */
          <div className="py-16 lg:py-24 text-center">
            <svg
              viewBox="0 0 24 24"
              className="w-16 h-16 mx-auto mb-6 text-warm-gray"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
            <h2 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-charcoal mb-3">
              Your wishlist is empty
            </h2>
            <p className="text-sm lg:text-base text-charcoal-light max-w-md mx-auto mb-8">
              {status?.loggedIn
                ? 'Tap the heart on any product to save it to your account.'
                : 'Tap the heart on any product to save it here. Sign in to keep it across devices.'}
            </p>
            <a
              href={v2url('/categories/')}
              className="inline-block px-9 py-3.5 rounded-full border-2 border-brand text-brand text-sm font-semibold tracking-wide uppercase transition hover:bg-brand hover:text-cream"
            >
              Discover Products
            </a>
          </div>
        ) : (
          /* 收藏网格：与 /products 列表页同款 ProductCard，爱心点击即移除 */
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 lg:gap-6">
            {products.map((p) => {
              const unavailable = p.hasShopifyData && !p.shopifyAvailable;
              return (
                <div key={p.id} className={`relative ${unavailable ? 'opacity-60' : ''}`}>
                  <ProductCard product={p} href={v2url(`/products/${p.handle}/`)} />
                  {unavailable && (
                    <span className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full bg-charcoal/80 text-cream text-[10px] font-semibold tracking-widest uppercase">
                      Unavailable
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
