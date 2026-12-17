'use client';

import { shopifyLoginUrl } from '@/lib/shopify-auth';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/**
 * 账号守卫（P0 2026-12-15 重写）：唯一身份 = verified Shopify Customer Accounts。
 * 静态导出无服务端 middleware，守卫在客户端做；不再重定向 /login（旧密码登录已退役，
 * 避免重定向循环），各状态原地渲染：
 * - loading：骨架（10s 超时）
 * - unavailable：临时故障 + Retry（不踢人、不清会话）
 * - unconfigured：owner 未配置 Shopify 登录
 * - 未登录：Sign in with Shopify（回跳当前路径）
 * - auth 错误（?auth=...）：明确提示，可重试登录
 */
export default function AccountGuard({ children }: { children: React.ReactNode }) {
  const { status, loading, refresh } = useShopifyStatus();

  if (loading || !status) {
    return (
      <div className="bg-off-white px-6 pt-32 pb-24 max-w-md mx-auto w-full">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-warm-gray rounded w-2/3 mx-auto" />
          <div className="h-40 bg-warm-gray rounded-2xl" />
        </div>
      </div>
    );
  }

  if (status.unavailable) {
    return (
      <div className="bg-off-white px-6 pt-32 pb-24 max-w-md mx-auto w-full text-center">
        <h1 className="text-xl font-bold text-charcoal">Account temporarily unavailable</h1>
        <p className="mt-2 text-sm text-charcoal-light">
          We couldn&apos;t verify your session. Your sign-in is preserved — please retry.
        </p>
        <button
          onClick={() => void refresh()}
          className="mt-5 rounded-full border-2 border-brand px-6 py-2 text-sm font-semibold text-brand transition hover:bg-brand hover:text-cream"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!status.configured) {
    return (
      <div className="bg-off-white px-6 pt-32 pb-24 max-w-md mx-auto w-full text-center">
        <h1 className="text-xl font-bold text-charcoal">Account sign-in is being set up</h1>
        <p className="mt-2 text-sm text-charcoal-light">
          Shopify Customer Accounts hasn&apos;t been configured yet. Please check back soon.
        </p>
      </div>
    );
  }

  if (!status.loggedIn) {
    return (
      <div className="bg-off-white px-6 pt-32 pb-24 max-w-md mx-auto w-full text-center">
        <h1 className="text-xl font-bold text-charcoal">Sign in to your account</h1>
        <p className="mt-2 text-sm text-charcoal-light">
          One secure Shopify sign-in for orders, likes and your account — no password needed.
        </p>
        <a
          href={shopifyLoginUrl(
            typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/account/'
          )}
          className="mt-5 inline-block rounded-full border-2 border-brand px-6 py-2 text-sm font-semibold text-brand transition hover:bg-brand hover:text-cream"
        >
          Sign in with Shopify
        </a>
      </div>
    );
  }

  return <>{children}</>;
}
