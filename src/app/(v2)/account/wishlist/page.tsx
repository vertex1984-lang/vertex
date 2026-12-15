'use client';

import { useEffect, useState } from 'react';
import ProductCard from '@/components/ProductCard';
import { pruneFavorites } from '@/lib/favorites';
import { PRODUCTS_DATA, enrichProductsWithShopifyData, MakimooProduct } from '@/data/products';

/**
 * /account/wishlist（P0 2026-12-15 重写）= 本机心愿单视图（localStorage makimoo-favorites）。
 * 旧云端心愿单（调用方传 customerId + 共享 token）已退役：任何身份字段都不足以
 * 授权读写他人心愿单。云端 buyer-scoped 心愿单属 P2，经评审后重建。
 * 本地收藏对游客同样可用，故本页不再设登录守卫。
 */
export default function AccountWishlistPage() {
  const [products, setProducts] = useState<MakimooProduct[] | null>(null);

  useEffect(() => {
    const render = () => {
      const enriched = enrichProductsWithShopifyData(PRODUCTS_DATA);
      const inCatalog = new Set(enriched.map((p) => p.id));
      const kept = pruneFavorites((id) => inCatalog.has(id)).slice().reverse();
      setProducts(kept.map((id) => enriched.find((p) => p.id === id)).filter((p): p is MakimooProduct => Boolean(p)));
    };
    render();
    window.addEventListener('makimoo:favorites-updated', render);
    return () => window.removeEventListener('makimoo:favorites-updated', render);
  }, []);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-dashed border-warm-gray bg-cream/60 p-4">
        <p className="text-sm font-semibold text-charcoal-light">Wishlist on this device</p>
        <p className="mt-0.5 text-xs text-charcoal-light">
          Favorites are stored locally in this browser. Account-synced wishlist is being rebuilt
          with Shopify Customer Accounts and will return in a later phase.
        </p>
      </div>
      {products === null ? (
        <div className="h-40 animate-pulse rounded-2xl bg-warm-gray" />
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-warm-gray bg-white p-8 text-center">
          <p className="text-sm text-charcoal">No favorites yet.</p>
          <p className="mt-1.5 text-xs text-charcoal-light">Tap the heart on any product to save it here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 px-0 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
