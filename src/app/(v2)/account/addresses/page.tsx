'use client';

import AccountGuard from '@/components/v2/AccountGuard';

/**
 * /account/addresses（P0 2026-12-15 重写）：地址增删改保留在 Shopify 原生账号门户，
 * 旧 Storefront customerAddress*  mutations 随本地 token 退役一并下线。
 */
export default function AccountAddressesPage() {
  return (
    <AccountGuard>
      <div className="rounded-2xl border border-warm-gray bg-white p-6">
        <h2 className="text-base font-bold text-charcoal">Address book</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-charcoal-light">
          Add, edit or remove shipping addresses in your secure Shopify account portal.
          Changes apply at checkout immediately.
        </p>
        <a
          href="https://account.makimoohome.com"
          className="mt-4 inline-block rounded-full border-2 border-brand px-5 py-2 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
        >
          Manage addresses in your Shopify portal
        </a>
      </div>
    </AccountGuard>
  );
}
