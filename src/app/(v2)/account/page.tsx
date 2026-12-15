'use client';

import { useEffect, useState } from 'react';
import { v2url } from '@/lib/v2paths';
import AccountSocialModules from '@/components/v2/AccountSocialModules';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/**
 * /account 概览（P0 2026-12-15 重写）：
 * - 唯一身份 = Shopify Customer Accounts（旧密码账号/OTP 轻账号均退役）
 * - 账号区（登录/登出/预点赞同步/异常态）由 AccountSocialModules 承担
 * - 订单/地址/退货保留在 Shopify 原生账号门户 account.makimoohome.com；
 *   订单摘要的 Customer Account API 化属 P1，本页不做
 * - 积分/券包/推荐：P1 只读占位，本期不启用任何发放/兑换
 * - ?logout=local（修复批 FAIL#5）：明示「本设备已退出，Shopify 统一退出未完成」
 */
export default function AccountOverviewPage() {
  const { status, loading } = useShopifyStatus();
  const [localLogout, setLocalLogout] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('logout') === 'local') setLocalLogout(true);
  }, []);

  return (
    <div className="space-y-8">
      <section>
        {loading ? (
          <div className="h-7 w-1/2 animate-pulse rounded bg-warm-gray" />
        ) : status?.loggedIn ? (
          <>
            <h1 className="font-serif text-2xl font-medium text-charcoal">
              Welcome back{status.displayName ? `, ${status.displayName}` : ''}.
            </h1>
            <p className="mt-1 text-sm text-charcoal-light">Your Makimoo account, secured by Shopify.</p>
          </>
        ) : (
          <>
            <h1 className="font-serif text-2xl font-medium text-charcoal">Your account.</h1>
            <p className="mt-1 text-sm text-charcoal-light">
              Sign in with Shopify to sync likes and manage your account.
            </p>
          </>
        )}
        {localLogout && !status?.loggedIn && (
          <p className="mt-3 rounded-xl bg-cream p-3 text-xs text-charcoal-light">
            You have been signed out on this device. Shopify&apos;s unified sign-out did not complete — if you shared a
            browser, also sign out of your Shopify account.
          </p>
        )}
      </section>

      <AccountSocialModules />

      <section className="grid gap-3 sm:grid-cols-3">
        <a
          href="https://account.makimoohome.com"
          className="rounded-2xl border border-warm-gray bg-white p-4 transition hover:border-brand/50"
        >
          <p className="text-sm font-semibold text-charcoal">Orders &amp; addresses</p>
          <p className="mt-0.5 text-xs text-charcoal-light">
            Track orders, buy again, manage addresses and returns in your Shopify portal.
          </p>
        </a>
        <a href={v2url('/favorites/')} className="rounded-2xl border border-warm-gray bg-white p-4 transition hover:border-brand/50">
          <p className="text-sm font-semibold text-charcoal">Your favorites</p>
          <p className="mt-0.5 text-xs text-charcoal-light">Saved on this device. Cloud sync is being rebuilt.</p>
        </a>
        <a href={v2url('/orders/track/')} className="rounded-2xl border border-warm-gray bg-white p-4 transition hover:border-brand/50">
          <p className="text-sm font-semibold text-charcoal">Track a pre-order</p>
          <p className="mt-0.5 text-xs text-charcoal-light">Follow your order from workshop to door, no sign-in needed.</p>
        </a>
      </section>

      <section>
        <div className="rounded-2xl border border-dashed border-warm-gray bg-cream/60 p-4 opacity-80">
          <p className="text-sm font-semibold text-charcoal-light">Rewards</p>
          <p className="mt-0.5 text-xs text-charcoal-light">
            Points, coupons and referrals are being prepared — read-only preview in a later phase.
            Nothing is issued or redeemed yet.
          </p>
        </div>
      </section>
    </div>
  );
}
