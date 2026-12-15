'use client';

import AccountGuard from '@/components/v2/AccountGuard';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/**
 * /account/profile（P0 2026-12-15 重写）：资料 = verified Shopify 会话的
 * email/displayName（Customer Account API 返回）。姓名/邮箱修改在 Shopify 原生门户完成；
 * 旧密码修改/邮箱重置表单随密码体系退役。
 */
export default function AccountProfilePage() {
  return (
    <AccountGuard>
      <ProfileInner />
    </AccountGuard>
  );
}

function ProfileInner() {
  const { status } = useShopifyStatus();
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-warm-gray bg-white p-6">
        <h2 className="text-base font-bold text-charcoal">Profile</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <dt className="w-28 text-charcoal-light">Name</dt>
            <dd className="text-charcoal">{status?.displayName || '—'}</dd>
          </div>
          <div className="flex flex-wrap gap-2">
            <dt className="w-28 text-charcoal-light">Email</dt>
            <dd className="text-charcoal">{status?.email || '—'}</dd>
          </div>
          <div className="flex flex-wrap gap-2">
            <dt className="w-28 text-charcoal-light">Sign-in</dt>
            <dd className="text-charcoal">Shopify Customer Accounts (passwordless)</dd>
          </div>
        </dl>
        <a
          href="https://account.makimoohome.com"
          className="mt-5 inline-block rounded-full border-2 border-brand px-5 py-2 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
        >
          Edit profile in your Shopify portal
        </a>
      </div>
    </div>
  );
}
