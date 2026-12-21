'use client';

/**
 * SocialOrdersClient —— 社交 uid 订单视图（2026-12-13 收口批 R5）。
 * 无 Shopify 顾客态时接管 /account/orders：列表（GET /api/social/orders）+ ?id= 详情。
 * ?id= = 订单 id（Shopify 节点 id 尾段）；未登录 → /account 登录引导（轻账号 OTP）。
 */
import { useEffect, useState } from 'react';
import { v2url } from '@/lib/v2paths';
import { socialMe } from '@/lib/social';

interface OrderItem { title: string; quantity: number; amount: string; image?: string }
interface SocialOrder {
  id: string; tail: string; name?: string; createdAt: string; status: string;
  totalPrice: string; currency: string; items: OrderItem[]; address?: string;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function SocialOrdersClient({ detailId }: { detailId: string }) {
  const [state, setState] = useState<'loading' | 'guest' | 'ready'>('loading');
  const [orders, setOrders] = useState<SocialOrder[]>([]);
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    socialMe().then((me) => {
      if (!alive) return;
      if (!me.loggedIn) {
        setState('guest');
        return;
      }
      fetch(v2url('/api/social/orders/?limit=50'))
        .then((r) => r.json().catch(() => ({})))
        .then((j) => {
          if (!alive) return;
          setOrders(Array.isArray(j.orders) ? j.orders : []);
          if (j.degraded) setNote('Orders are being connected — check back soon.');
          setState('ready');
        })
        .catch(() => {
          if (!alive) return;
          setNote('Something went wrong loading your orders.');
          setState('ready');
        });
    });
    return () => { alive = false; };
  }, []);

  if (state === 'loading') {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-6 bg-warm-gray rounded w-1/3" />
        <div className="h-24 bg-warm-gray rounded-2xl" />
        <div className="h-24 bg-warm-gray rounded-2xl" />
      </div>
    );
  }

  if (state === 'guest') {
    return (
      <div className="rounded-2xl border border-warm-gray bg-white p-8 text-center">
        <p className="text-sm font-semibold text-charcoal">Sign in to see your orders</p>
        <p className="mt-1.5 text-xs leading-relaxed text-charcoal-light">
          Your Makimoo sign-in (one-time code) unlocks orders synced from your email.
        </p>
        <a href={v2url('/account/')} className="mt-4 inline-flex h-10 items-center rounded-full bg-brand px-6 text-sm font-semibold text-cream transition hover:bg-brand-dark">
          Sign in with email
        </a>
      </div>
    );
  }

  const detail = detailId ? orders.find((o) => o.id === detailId) : undefined;

  // ── 详情视图 ──
  if (detailId) {
    if (!detail) {
      return (
        <div className="rounded-2xl border border-warm-gray bg-white p-8 text-center">
          <p className="text-sm text-charcoal-light">Order not found in your recent orders.</p>
          <a href={v2url('/account/orders/')} className="mt-3 inline-block text-xs font-semibold text-brand hover:underline underline-offset-2">← Back to orders</a>
        </div>
      );
    }
    return (
      <div className="space-y-5">
        <a href={v2url('/account/orders/')} className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline underline-offset-2">← All orders</a>
        <div className="rounded-2xl border border-warm-gray bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-bold text-charcoal">Order {detail.name || `··${detail.tail}`}</h2>
            <span className="text-sm font-bold text-brand">${detail.totalPrice}</span>
          </div>
          <p className="mt-1 text-xs text-charcoal-light">Placed {fmtDate(detail.createdAt)} · {detail.status.toLowerCase()}</p>
          {detail.address && (
            <div className="mt-4 rounded-xl bg-cream border border-warm-gray p-3.5">
              <p className="text-xs font-semibold text-charcoal">Shipping address</p>
              <address className="mt-1 not-italic text-[11px] leading-relaxed text-charcoal-light whitespace-pre-line">{detail.address}</address>
            </div>
          )}
        </div>
        <section className="rounded-2xl border border-warm-gray bg-white">
          <h3 className="border-b border-warm-gray px-5 py-3 text-sm font-semibold text-charcoal">Items</h3>
          <ul className="divide-y divide-warm-gray">
            {detail.items.map((it, i) => (
              <li key={i} className="flex items-center gap-3 px-5 py-3">
                {it.image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.image} alt="" className="h-14 w-14 shrink-0 rounded-lg border border-warm-gray object-cover" loading="lazy" />
                )}
                <div className="min-w-0 flex-1"><p className="text-sm text-charcoal line-clamp-2">{it.title}</p></div>
                <p className="shrink-0 text-sm font-semibold text-charcoal">× {it.quantity}</p>
                <p className="w-16 shrink-0 text-right text-sm text-charcoal">${it.amount}</p>
              </li>
            ))}
          </ul>
        </section>
        <p className="text-xs text-charcoal-light">Manage addresses at checkout — shipping details are read-only here.</p>
      </div>
    );
  }

  // ── 列表视图 ──
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-charcoal">Orders{orders.length > 0 ? ` (${orders.length})` : ''}</h2>
      {note && <p className="rounded-2xl border border-warm-gray bg-white p-4 text-sm text-charcoal-light">{note}</p>}
      {!note && orders.length === 0 && !state.includes('x') && (
        <div className="rounded-2xl border border-warm-gray bg-white p-8 text-center">
          <p className="text-sm text-charcoal-light">No orders yet — your orders will appear here after your first purchase.</p>
          <a href={v2url('/categories/')} className="mt-3 inline-block rounded-full border-2 border-brand px-6 py-2.5 text-xs font-semibold uppercase tracking-wide text-brand transition hover:bg-brand hover:text-cream">Start shopping</a>
        </div>
      )}
      <div className="space-y-2.5">
        {orders.map((o) => (
          <a key={o.id} href={`${v2url('/account/orders/')}?id=${o.id}`} className="flex items-center gap-3 rounded-2xl border border-warm-gray bg-white p-3.5 transition hover:border-brand/50">
            {o.items[0]?.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.items[0].image} alt="" className="h-14 w-14 shrink-0 rounded-lg border border-warm-gray object-cover" />
            ) : (
              <span className="h-14 w-14 shrink-0 rounded-lg border border-warm-gray bg-cream" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-charcoal">{o.items[0]?.title ?? `Order ··${o.tail}`}</p>
              <p className="mt-0.5 text-xs text-charcoal-light">{fmtDate(o.createdAt)} · ··{o.tail} · {o.status.toLowerCase()}</p>
            </div>
            <p className="shrink-0 text-sm font-bold text-brand">${o.totalPrice}</p>
          </a>
        ))}
      </div>
    </div>
  );
}
