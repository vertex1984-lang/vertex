'use client';

import { v2url } from '@/lib/v2paths';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/** /account 收藏卡片（缺口二 2026-12-16）：文案按登录态区分（账号页为服务端组件，
 * 登录态文案收进本 client 组件）。 */
export default function AccountFavoritesCard() {
  const { status, loading } = useShopifyStatus();

  return (
    <a href={v2url('/account/wishlist/')} className="rounded-2xl border border-warm-gray bg-white p-4 transition hover:border-brand/50">
      <p className="text-sm font-semibold text-charcoal">Your favorites</p>
      <p className="mt-0.5 text-xs text-charcoal-light">
        {loading
          ? 'Checking your wishlist…'
          : status?.loggedIn
            ? 'Saved to your account — available on every device you sign in from.'
            : 'Saved on this device only. Sign in to sync them to your account.'}
      </p>
    </a>
  );
}
