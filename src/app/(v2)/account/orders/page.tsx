'use client';

import AccountGuard from '@/components/v2/AccountGuard';
import { v2url } from '@/lib/v2paths';

/**
 * /account/orders（P0 2026-12-15 重写）：订单列表/详情/Buy again 保留在 Shopify
 * 原生账号门户（account.makimoohome.com），不在本站用 Storefront token 复刻。
 * Customer Account API 订单摘要接入属 P1。预售查单（免登录）入口保留。
 */
export default function AccountOrdersPage() {
  return (
    <AccountGuard>
      <div className="space-y-5">
        <div className="rounded-2xl border border-warm-gray bg-white p-6">
          <h2 className="text-base font-bold text-charcoal">Your orders</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-charcoal-light">
            Order history, tracking, cancellations, returns and Buy again live in your secure
            Shopify account portal — same sign-in, no extra password.
          </p>
          <a
            href="https://account.makimoohome.com"
            className="mt-4 inline-block rounded-full border-2 border-brand px-5 py-2 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
          >
            Open orders in your Shopify portal
          </a>
        </div>
        <a
          href={v2url('/orders/track/')}
          className="block rounded-2xl border border-warm-gray bg-white p-4 transition hover:border-brand/50"
        >
          <p className="text-sm font-semibold text-charcoal">Track a pre-order</p>
          <p className="mt-0.5 text-xs text-charcoal-light">Follow your order from workshop to door, no sign-in needed.</p>
        </a>
      </div>
    </AccountGuard>
  );
}
