'use client';

import WishlistGrid from '@/components/v2/WishlistGrid';

/**
 * /account/wishlist（缺口二 2026-12-16）：与 /favorites 共用 WishlistGrid。
 * - 登录：云端（wishlist:{customerId} 逐项键）∪ 本机并集展示，本机未同步项可合并
 * - 游客：仍显示本机，文案提示登录可同步（不触发上云）
 * 本地收藏对游客同样可用，故本页不设登录守卫。
 */
export default function AccountWishlistPage() {
  return <WishlistGrid />;
}
