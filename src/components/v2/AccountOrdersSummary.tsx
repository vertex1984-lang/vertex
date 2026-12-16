'use client';

import { useEffect, useState } from 'react';
import {
  ACCOUNT_PORTAL_URL,
  getAccountOrders,
  orderDateLabel,
  orderTotalLabel,
  type AccountOrder,
} from '@/lib/account-orders';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/**
 * P1（2026-12-15）：/account 订单摘要模块（Customer Account API GraphQL 代理）。
 * - 登录 → 摘要列表（≤10 条）+ 门户深链（View full order / returns / cancellations
 *   全部跳 Shopify 托管门户，不在本站复刻订单详情）
 * - 游客 → 登录引导（Sign in with Shopify）
 * - 降级（unavailable/网络故障）→ 骨架保留 + 诚实提示重试；不假数据、不死循环
 * - 预防性加固 CONCERN-D（2026-12-16）：缓存按 customerId 失效——退出/切号立即清空
 *   旧订单；pageshow（含 bfcache 恢复）重新核验身份并刷新，绝不把 A 的订单短暂
 *   展示给 B；bfcache 只触发一次重核验，不引入请求死循环。
 */
export default function AccountOrdersSummary() {
  const { status, loading, refresh } = useShopifyStatus();
  const [orders, setOrders] = useState<AccountOrder[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  async function load() {
    if (fetching) return;
    setFetching(true);
    setUnavailable(false);
    const r = await getAccountOrders();
    setFetching(false);
    if (!r || r.unavailable) {
      setUnavailable(true);
      setOrders(null);
      return;
    }
    setOrders(r.loggedIn ? r.orders || [] : null);
  }

  // 身份键控：customerId 变化（登录/切号/退出）→ 立即清空旧数据再核验
  useEffect(() => {
    const cid = status?.customerId || null;
    if (cid !== customerId) {
      setCustomerId(cid);
      setOrders(null);
      setUnavailable(false);
    }
    if (status?.loggedIn && orders === null && !unavailable) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.loggedIn, status?.customerId, reloadTick]);

  // 退出登录：立即清空旧账号订单展示
  useEffect(() => {
    if (status && status.loggedIn === false) {
      setOrders(null);
      setUnavailable(false);
      setCustomerId(status.customerId || null);
    }
  }, [status?.loggedIn]);

  // bfcache 恢复（pageshow persisted）：重新核验身份 + 刷新账号数据（单次触发，非循环）
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setReloadTick((t) => t + 1);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  if (loading) {
    return (
      <section className="rounded-2xl border border-warm-gray bg-white p-5">
        <div className="animate-pulse space-y-3">
          <div className="h-5 w-1/3 rounded bg-warm-gray" />
          <div className="h-4 w-2/3 rounded bg-warm-gray" />
        </div>
      </section>
    );
  }

  if (status?.unavailable) {
    return (
      <section className="rounded-2xl border border-warm-gray bg-white p-5">
        <h2 className="text-sm font-semibold text-charcoal">Your orders</h2>
        <p className="mt-1 text-xs text-charcoal-light">Account service is temporarily unavailable. Your session is preserved.</p>
        <button
          onClick={() => void refresh()}
          className="mt-3 rounded-full border-2 border-brand px-4 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
        >
          Retry
        </button>
      </section>
    );
  }

  if (!status?.loggedIn) {
    return null; // 游客登录引导由 AccountSocialModules 承担，不重复
  }

  return (
    <section className="rounded-2xl border border-warm-gray bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-charcoal">Recent orders</h2>
        <a
          href={ACCOUNT_PORTAL_URL}
          className="text-xs font-semibold text-brand hover:underline underline-offset-2"
        >
          Manage in Shopify portal
        </a>
      </div>

      {unavailable ? (
        <div className="mt-3 rounded-xl bg-cream p-3">
          <p className="text-xs text-charcoal-light">
            We couldn&apos;t load your order summary just now — nothing is missing, the service is
            temporarily unavailable. Your orders are safe in your Shopify portal.
          </p>
          <button
            onClick={() => void load()}
            disabled={fetching}
            className="mt-2 rounded-full border-2 border-brand px-4 py-1 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream disabled:opacity-50"
          >
            {fetching ? 'Loading…' : 'Retry'}
          </button>
        </div>
      ) : orders && orders.length > 0 ? (
        <ul className="mt-3 divide-y divide-warm-gray">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="text-sm font-semibold text-charcoal">{o.name}</p>
                <p className="mt-0.5 text-xs text-charcoal-light">
                  {[
                    orderDateLabel(o.processedAt),
                    o.financialStatus,
                    o.fulfillmentStatus === 'UNFULFILLED' ? 'Preparing' : o.fulfillmentStatus,
                    orderTotalLabel(o.totalPrice, o.currencyCode),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <a
                href={o.statusPageUrl || ACCOUNT_PORTAL_URL}
                className="rounded-full border border-warm-gray px-3 py-1 text-xs font-semibold text-charcoal-light transition hover:border-brand/50 hover:text-brand"
              >
                View order
              </a>
              {o.statusPageUrl && (
                <a
                  href={o.statusPageUrl}
                  className="rounded-full border border-warm-gray px-3 py-1 text-xs font-semibold text-charcoal-light transition hover:border-brand/50 hover:text-brand"
                >
                  Return or cancel
                </a>
              )}
            </li>
          ))}
        </ul>
      ) : orders && orders.length === 0 ? (
        <p className="mt-3 text-xs text-charcoal-light">
          No orders yet. When you place an order it will appear here and in your Shopify portal.
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-charcoal-light">
        <a href={ACCOUNT_PORTAL_URL} className="font-semibold text-brand hover:underline underline-offset-2">Request a return</a>
        <a href={ACCOUNT_PORTAL_URL} className="font-semibold text-brand hover:underline underline-offset-2">Request a cancellation</a>
      </div>
    </section>
  );
}
