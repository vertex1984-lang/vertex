'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { shopifyLogout } from '@/lib/shopify-auth';
import { useShopifyStatus } from '@/lib/use-shopify-status';
import { v2url } from '@/lib/v2paths';

/**
 * 账户子导航（P0 2026-12-15 重写）：Overview / Orders / Rewards / Addresses / Profile /
 * Wishlist + Sign out。移动端激活标签自动居中，右侧仍有内容时显示滑动提示。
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
  const { status } = useShopifyStatus();
  const navRef = useRef<HTMLElement>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const update = () => setShowMore(nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 8);
    const frame = requestAnimationFrame(() => {
      nav.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
      update();
    });
    nav.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    return () => {
      cancelAnimationFrame(frame);
      nav.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [pathname, status?.loggedIn]);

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
    <div className="relative border-b border-warm-gray">
      <nav ref={navRef} className="flex items-center gap-1 overflow-x-auto pr-10 lg:pr-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0" aria-label="Account">
        {ITEMS.map((item) => {
          const active = pathname === item.href || (item.href !== '/account/' && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={v2url(item.href)}
              data-active={active}
              className={`relative whitespace-nowrap px-3.5 py-3 text-sm font-medium transition-colors ${
                active ? 'text-brand' : 'text-charcoal-light hover:text-charcoal'
              }`}
            >
              {item.label}
              <span className={`absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-all ${active ? 'bg-brand' : 'bg-transparent'}`} />
            </Link>
          );
        })}
        {status?.loggedIn && (
          <button
            onClick={signOut}
            disabled={signingOut}
            className="ml-auto whitespace-nowrap px-3.5 py-3 text-sm font-medium text-charcoal-light hover:text-red-600 transition disabled:opacity-50"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        )}
      </nav>
      {showMore && (
        <button
          type="button"
          aria-label="Scroll account tabs right"
          onClick={() => navRef.current?.scrollBy({ left: (navRef.current.clientWidth || 300) * 0.75, behavior: 'smooth' })}
          className="absolute inset-y-0 right-0 z-10 flex w-16 items-center justify-end bg-gradient-to-l from-off-white via-off-white/95 to-transparent pr-1 text-2xl text-brand lg:hidden"
        >
          <span aria-hidden="true">›</span>
        </button>
      )}
      {error && <p className="pb-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
