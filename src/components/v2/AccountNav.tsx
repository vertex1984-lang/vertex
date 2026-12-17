'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { shopifyLogout } from '@/lib/shopify-auth';
import { v2url } from '@/lib/v2paths';

/**
 * 账户子导航（P0 2026-12-15 重写）：Overview / Orders / Rewards / Addresses / Profile /
 * Wishlist + Sign out。仅在 AccountGuard 放行（Shopify 已登录）后渲染。
 * Sign out = POST /api/shopify-auth/logout（同源校验）→ 返回 logoutUrl 跳转
 * （Shopify 统一登出；降级时本地登出落 /account/?logout=local）。
 */
const ITEMS = [
  { href: '/account/', label: 'Overview' },
  { href: '/account/orders/', label: 'Orders' },
  { href: '/account/rewards/', label: 'Rewards' },
  { href: '/account/addresses/', label: 'Addresses' },
  { href: '/account/profile/', label: 'Profile' },
  { href: '/account/wishlist/', label: 'Wishlist' },
];

export default function AccountNav() {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError('');
    const r = await shopifyLogout();
    if (!r.ok) {
      setError(r.error || 'Sign-out failed. Please retry.');
      setSigningOut(false);
      return;
    }
    window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
    window.location.href = r.logoutUrl || '/account/?logout=local';
  }

  return (
    <div className="border-b border-warm-gray">
      <nav className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Account">
        {ITEMS.map((item) => {
          const active = pathname === item.href || (item.href !== '/account/' && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={v2url(item.href)}
              className={`relative whitespace-nowrap px-3.5 py-3 text-sm font-medium transition-colors ${
                active ? 'text-brand' : 'text-charcoal-light hover:text-charcoal'
              }`}
            >
              {item.label}
              <span className={`absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-all ${active ? 'bg-brand' : 'bg-transparent'}`} />
            </Link>
          );
        })}
        <button
          onClick={signOut}
          disabled={signingOut}
          className="ml-auto whitespace-nowrap px-3.5 py-3 text-sm font-medium text-charcoal-light hover:text-red-600 transition disabled:opacity-50"
        >
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </nav>
      {error && <p className="pb-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
