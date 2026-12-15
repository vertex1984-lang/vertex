'use client';

import { v2url } from '@/lib/v2paths';

/**
 * 心愿单分享只读视图（P0 2026-12-15 收口）：旧数据源（按调用方 customerId + 共享
 * token 拉云端清单）已随 /api/wishlist 410 退役，不再发起任何云端读取。
 * 保留路由与说明；安全分享能力待 buyer-scoped 云端心愿单（P2）重建后恢复。
 */
export default function SharedWishlistPage() {
  return (
    <div className="bg-off-white px-4 lg:px-10 pt-28 lg:pt-36 pb-16 lg:pb-24">
      <div className="mx-auto w-full max-w-[1400px]">
        <p className="text-xs font-semibold tracking-[0.2em] uppercase text-brand mb-2 text-center">Wishlist</p>
        <h1 className="text-xl lg:text-3xl font-extrabold tracking-tight text-charcoal leading-tight mb-2 text-center">Shared wishlist</h1>
        <div className="rounded-2xl border border-warm-gray bg-white p-10 text-center max-w-md mx-auto">
          <p className="text-sm text-charcoal-light">
            Shared cloud wishlists have been retired while we rebuild them with secure Shopify
            account sign-in. Favorites are still saved on your own device.
          </p>
          <a href={v2url('/categories/')} className="mt-4 inline-block px-7 py-2.5 rounded-full border-2 border-brand text-brand text-xs font-semibold uppercase tracking-wide transition hover:bg-brand hover:text-cream">
            Browse products
          </a>
        </div>
      </div>
    </div>
  );
}
