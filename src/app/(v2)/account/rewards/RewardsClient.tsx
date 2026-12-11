'use client';

/**
 * My Points & Rewards —— 卡片式积分商城（2026-12-11 积分兑换落地批）。
 * - 余额卡：12 个月滚动过期口径 + 当月兑换次数（≤2）
 * - 兑换档位卡：$5/$12 折扣券（满额门槛）/ 免邮券 / 随单赠礼 / 心愿助力票
 * - 我的权益：折扣码（可复制）+ 状态（active / manual-pending / applied）
 * - 流水：近 50 条可展开
 * 账号口径 = 社交轻账号 uid；未登录 → 页内登录引导（去 /account OTP 登录）。
 * 降级：接口不可用（SOCIAL_KV/SHOPIFY 未配）→ 友好提示，页面其余正常。
 * 每单限一种积分权益：折扣码 combinesWith 全关（服务端 Shopify 下单口径，前台说明文案注明）。
 */

import { useCallback, useEffect, useState } from 'react';
import { fetchPointsSummary, redeemReward, socialMe, type PointsSummary, type RedeemTierCfg, type SocialMe } from '@/lib/social';
import { v2url } from '@/lib/v2paths';

function fmtDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-emerald-100 text-emerald-700' },
  'manual-pending': { label: 'Pending — ships with your order', cls: 'bg-amber-100 text-amber-700' },
  applied: { label: 'Applied', cls: 'bg-brand/10 text-brand' },
};

export default function RewardsClient() {
  const [me, setMe] = useState<SocialMe | null>(null); // null = 检测中
  const [data, setData] = useState<PointsSummary | null>(null);
  const [loadError, setLoadError] = useState('');
  const [busyTier, setBusyTier] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [showLog, setShowLog] = useState(false);
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    const r = await fetchPointsSummary();
    if ('ok' in r && r.ok === false) {
      if (r.needLogin) {
        setMe({ loggedIn: false });
      } else {
        setLoadError(r.error);
      }
      setData(null);
      return;
    }
    setLoadError('');
    setData(r as PointsSummary);
  }, []);

  useEffect(() => {
    socialMe().then((m) => {
      setMe(m);
      if (m.loggedIn) load();
    });
  }, [load]);

  async function redeem(t: RedeemTierCfg) {
    setBusyTier(t.type);
    setMsg('');
    setErr('');
    // vote 档需要目标心愿 handle——当前弹窗让用户粘贴心愿链接/句柄
    let handle: string | undefined;
    if (t.kind === 'vote') {
      const picked = window.prompt('Paste the wishlist item handle (from /next-drops), e.g. makimoo-chunky-knit-throw-...');
      if (!picked) {
        setBusyTier('');
        return;
      }
      handle = picked;
    }
    const r = await redeemReward(t.type, handle);
    setBusyTier('');
    if (r.ok) {
      setMsg(`Redeemed: ${t.title}${'code' in r.entitlement && r.entitlement.code ? ` — code ${r.entitlement.code}` : ''}`);
      load();
    } else {
      setErr(r.error);
    }
  }

  // ── 登录检测中 ──
  if (me === null) {
    return (
      <div className="animate-pulse space-y-3">
        <div className="h-24 bg-warm-gray rounded-2xl" />
        <div className="h-40 bg-warm-gray rounded-2xl" />
      </div>
    );
  }

  // ── 未登录：引导去 /account OTP 登录 ──
  if (!me.loggedIn) {
    return (
      <div className="rounded-2xl border border-warm-gray bg-white p-8 text-center">
        <p className="text-sm font-semibold text-charcoal">Sign in to see your points & rewards</p>
        <p className="mt-1.5 text-xs leading-relaxed text-charcoal-light">
          Points live on your Makimoo sign-in — a one-time code is all it takes.
        </p>
        <a
          href={v2url('/account/')}
          className="mt-4 inline-flex h-10 items-center rounded-full bg-brand px-6 text-sm font-semibold text-cream transition hover:bg-brand-dark"
        >
          Sign in with email
        </a>
      </div>
    );
  }

  // ── 接口不可用（降级）──
  if (loadError) {
    return (
      <div className="rounded-2xl border border-warm-gray bg-white p-8 text-center">
        <p className="text-sm text-charcoal">{loadError}</p>
        <p className="mt-1.5 text-xs text-charcoal-light">Points & rewards are being set up — check back soon.</p>
        <button type="button" onClick={load} className="mt-3 text-xs font-semibold text-brand underline underline-offset-4">
          Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="animate-pulse space-y-3">
        <div className="h-24 bg-warm-gray rounded-2xl" />
        <div className="h-40 bg-warm-gray rounded-2xl" />
      </div>
    );
  }

  const { balance, tiers, monthRedeemed, monthlyLimit, entitlements, log } = data;
  const redeemLeft = Math.max(0, monthlyLimit - monthRedeemed);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">{msg}</div>}
      {err && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-600">{err}</div>}

      {/* 余额卡 */}
      <section className="rounded-2xl bg-brand px-5 py-5 text-cream">
        <p className="text-[11px] uppercase tracking-[0.2em] text-cream/70">My points</p>
        <p className="mt-1 text-4xl font-extrabold">{balance}</p>
        <p className="mt-1.5 text-xs text-cream/80">
          {data.expiryNote} Redeem up to {monthlyLimit}× per month — {redeemLeft} left this month.
        </p>
      </section>

      {/* 兑换档位 */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-charcoal">Redeem points</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {tiers.map((t) => {
            const affordable = balance >= t.cost;
            const canRedeem = affordable && redeemLeft > 0;
            return (
              <div key={t.type} className="flex flex-col rounded-2xl border border-warm-gray bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold leading-snug text-charcoal">{t.title}</p>
                  <span className="shrink-0 rounded-full bg-cream px-2.5 py-0.5 text-xs font-bold text-brand">{t.cost} pts</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-charcoal-light">{t.desc}</p>
                {t.kind === 'coupon' && t.minSpent && (
                  <p className="mt-1 text-[11px] text-charcoal-light/70">Minimum order ${parseInt(t.minSpent, 10)}. One use per customer.</p>
                )}
                {t.kind === 'coupon' && (
                  <p className="mt-1 text-[11px] text-charcoal-light/70">Cannot be combined with other points rewards or discount codes.</p>
                )}
                <button
                  type="button"
                  onClick={() => redeem(t)}
                  disabled={!canRedeem || busyTier === t.type}
                  className="mt-3 h-9 w-full rounded-full bg-brand text-sm font-semibold text-cream transition hover:bg-brand-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busyTier === t.type ? 'Redeeming…' : redeemLeft === 0 ? 'Monthly limit reached' : affordable ? 'Redeem' : `Need ${t.cost - balance} more pts`}
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-charcoal-light/70">
          One points reward per order — rewards can&apos;t be combined with each other or other discount codes. Free-shipping value is being finalized.
        </p>
      </section>

      {/* 我的权益 */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-charcoal">My rewards</h2>
        {entitlements.length === 0 ? (
          <div className="rounded-2xl border border-warm-gray bg-white p-6 text-center text-sm text-charcoal-light">
            Nothing redeemed yet — your codes will appear here.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {entitlements.map((e) => {
              const badge = STATUS_BADGE[e.status] ?? { label: e.status, cls: 'bg-zinc-100 text-zinc-600' };
              return (
                <li key={e.id} className="rounded-2xl border border-warm-gray bg-white p-4">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-charcoal">{e.title}</span>
                    <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>{badge.label}</span>
                  </div>
                  {e.code && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(e.code!);
                        setCopied(e.code!);
                        setTimeout(() => setCopied(''), 1500);
                      }}
                      className="mt-2 w-full rounded-lg border border-dashed border-brand/50 bg-cream/60 px-3 py-2 text-left font-mono text-sm font-bold tracking-wide text-brand"
                      title="Click to copy"
                    >
                      {e.code}
                      <span className="ml-2 text-[10px] font-sans font-normal text-charcoal-light">
                        {copied === e.code ? 'Copied ✓' : 'Copy code'}
                      </span>
                    </button>
                  )}
                  {e.note && <p className="mt-1.5 text-xs text-charcoal-light">{e.note}</p>}
                  <p className="mt-1.5 text-[11px] text-charcoal-light/70">
                    {e.minSpent && parseFloat(e.minSpent) > 0 && `Min. order $${parseInt(e.minSpent, 10)} · `}
                    {e.expiresAt ? `Valid until ${fmtDate(e.expiresAt)}` : ''}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-charcoal-light/70">
          Enter the code at checkout (when payment goes live). One points reward per order.
        </p>
      </section>

      {/* 流水 */}
      <section>
        <button
          type="button"
          onClick={() => setShowLog((s) => !s)}
          className="text-sm font-semibold text-brand underline underline-offset-4"
        >
          {showLog ? 'Hide points history' : 'Points history'}
        </button>
        {showLog && (
          <ul className="mt-3 divide-y divide-warm-gray/60">
            {log.length === 0 && <li className="py-3 text-sm text-charcoal-light">No points yet.</li>}
            {log.map((e, i) => (
              <li key={`${e.ts}-${i}`} className="flex items-baseline gap-3 py-2.5">
                <span className={`w-14 shrink-0 text-right text-sm font-bold ${e.delta >= 0 ? 'text-emerald-600' : 'text-charcoal'}`}>
                  {e.delta >= 0 ? `+${e.delta}` : e.delta}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-charcoal/80">{e.reason}</span>
                <span className="shrink-0 text-[11px] text-charcoal-light/70">{fmtDate(new Date(e.ts).toISOString())}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
