'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clearCustomerToken, getCustomerToken } from '@/lib/customer';
import { v2url } from '@/lib/v2paths';

/**
 * 账户子导航（批次 2）：概览 / 订单 / 地址簿 / 资料 / 心愿单 + Sign out。
 * 桌面 = 顶部横排 tab；移动端 = 横向滚动 tab（比 bottom sheet 简单可靠，
 * 5 项横滚在 375px 宽度无布局压力）。
 * 2026-12-08 用户定：无 Shopify 顾客 token 时只显示 Overview——其余 tab 数据全来自
 * Shopify 顾客账号，对游客/社交 OTP 用户隐藏可避免跳转死胡同；登录后恢复完整导航。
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
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  // null = 检查中（按游客渲染，避免 tab 闪现后消失）；true = Shopify 顾客已登录
  const [hasShopify, setHasShopify] = useState<boolean | null>(null);

  useEffect(() => {
    setHasShopify(Boolean(getCustomerToken()));
  }, []);

  const items = hasShopify === true ? ITEMS : [ITEMS[0]];

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    clearCustomerToken();
    // 心愿单回到纯本地视图（云合并失效），广播一次让已挂载页面刷新
    window.dispatchEvent(new CustomEvent('makimoo:favorites-updated'));
    router.replace(v2url('/login/?signedOut=1'));
  }

  return (
    <div className="border-b border-warm-gray">
      <nav className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Account">
        {items.map((item) => {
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
        {hasShopify === true && (
          <button
            onClick={signOut}
            disabled={signingOut}
            className="ml-auto whitespace-nowrap px-3.5 py-3 text-sm font-medium text-charcoal-light hover:text-red-600 transition disabled:opacity-50"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        )}
      </nav>
    </div>
  );
}
