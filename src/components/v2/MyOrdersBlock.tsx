'use client';

/**
 * MyOrdersBlock —— /account 概览「My Orders」区块（2026-12-13 收口批 R5，社交 uid 用户）。
 * 最近 3 单（GET /api/social/orders?limit=3）+ View all → /account/orders/。
 * 未登录社交账号不渲染（AccountSocialModules 的登录引导负责）；降级 → 静默隐藏（零噪音）。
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

export default function MyOrdersBlock() {
  const [orders, setOrders] = useState<SocialOrder[] | null>(null);
  const [uid, setUid] = useState<string | null>(null);

  // R6 切号重置（2026-12-14 定稿）：挂载时取一次 + 监听 mk-social-session-changed（SPA 内切号不重挂载，
  // 仅靠 uid 依赖不会触发——必须订阅会话变化事件后重取 socialMe 并清空重拉）
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      socialMe().then((me) => {
        if (!alive) return;
        setUid(me.loggedIn ? me.uid ?? '' : '');
      });
    };
    refresh();
    window.addEventListener('mk-social-session-changed', refresh);
    return () => {
      alive = false;
      window.removeEventListener('mk-social-session-changed', refresh);
    };
  }, []);

  useEffect(() => {
    if (uid === null) return; // 登录态未判定
    setOrders(null); // 切号即清空（随后重拉）
    if (!uid) {
      setOrders([]);
      return;
    }
    let alive = true;
    fetch(v2url('/api/social/orders/?limit=3'))
      .then((r) => r.json().catch(() => ({})))
      .then((j) => {
        if (alive && j.ok === true && Array.isArray(j.orders) && j.orders.length > 0) setOrders(j.orders);
        else if (alive) setOrders([]);
      })
      .catch(() => { if (alive) setOrders([]); });
    return () => { alive = false; };
  }, [uid]);

  // 设计口径（2026-12-14 lead 拍板）：0 订单也展示区块（空态+引导）——登录价值要可见
  if (orders === null) return null;

  if (orders.length === 0) {
    return (
      <section>
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-charcoal">My orders</h3>
        </div>
        <div className="rounded-2xl border border-warm-gray bg-white p-6 text-center">
          <p className="text-sm text-charcoal-light">No orders yet — your orders will appear here after your first purchase.</p>
          <a href={v2url('/categories/')} className="mt-3 inline-block rounded-full border-2 border-brand px-5 py-2 text-xs font-semibold uppercase tracking-wide text-brand transition hover:bg-brand hover:text-cream">
            Start shopping
          </a>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-charcoal">My orders</h3>
        <a href={v2url('/account/orders/')} className="text-xs font-semibold text-brand hover:underline underline-offset-2">View all</a>
      </div>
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
              <p className="mt-0.5 text-xs text-charcoal-light">
                {fmtDate(o.createdAt)} · ··{o.tail} · {o.items.reduce((s, i) => s + i.quantity, 0)} item(s)
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-bold text-brand">${o.totalPrice}</p>
              <p className="text-[11px] text-charcoal-light">{o.status.toLowerCase()}</p>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
