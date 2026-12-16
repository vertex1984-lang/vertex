'use client';

import AccountGuard from '@/components/v2/AccountGuard';
import AccountOrdersSummary from '@/components/v2/AccountOrdersSummary';
import { v2url } from '@/lib/v2paths';

/**
 * /account/orders（P1 2026-12-15）：订单摘要 = Customer Account API GraphQL 同源代理
 * （AccountOrdersSummary，降级诚实）；完整订单/跟踪/Buy again 保留在 Shopify 原生
 * 账号门户。预售查单（免登录）入口保留。
 */
export default function AccountOrdersPage() {
  return (
    <AccountGuard>
      <div className="space-y-5">
        <AccountOrdersSummary />
        <div className="rounded-2xl border border-warm-gray bg-white p-6">
          <h2 className="text-base font-bold text-charcoal">Full order history</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-charcoal-light">
            Order details, tracking, cancellations, returns and Buy again live in your secure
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
