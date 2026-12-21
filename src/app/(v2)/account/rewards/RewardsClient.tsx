'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchPointsSummary, redeemReward, socialMe, type PointsSummary, type RedeemTierCfg, type SocialMe } from '@/lib/social';
import { v2url } from '@/lib/v2paths';

const POINTS_ENABLED = process.env.NEXT_PUBLIC_POINTS_ENABLED === '1';

function fmtDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-brand/10 text-brand' },
  'manual-pending': { label: 'Pending — ships with your order', cls: 'bg-warm-gray/50 text-charcoal' },
  applied: { label: 'Applied', cls: 'bg-brand/10 text-brand' },
  revoked: { label: 'Revoked', cls: 'bg-warm-gray/50 text-charcoal-light' },
  expired: { label: 'Expired', cls: 'bg-warm-gray/50 text-charcoal-light' },
};

function RewardsDisabled() {
  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-charcoal">My Rewards</h2>
        <div className="rounded-2xl border border-dashed border-warm-gray bg-cream/60 p-8 text-center">
          <p className="text-sm font-semibold text-charcoal-light">Rewards are being prepared.</p>
          <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-charcoal-light">
            Points, coupons and referral perks will appear here in a later phase — read-only at
            first. Nothing is issued, redeemed or transferred yet.
          </p>
        </div>
      </section>
    </div>
  );
}

function RewardsEnabled() {
  const [me, setMe] = useState<SocialMe | null>(null);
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
        setLoadError('');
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
      if (m.loggedIn) void load();
      else if (m.unavailable) setLoadError('Account status is temporarily unavailable. Please try again.');
    });
  }, [load]);

  async function redeem(t: RedeemTierCfg) {
    setBusyTier(t.type);
    setMsg('');
    setErr('');
    let handle: string | undefined;
    if (t.kind === 'vote') {
      const picked = window.prompt('Paste the wishlist item handle (from /next-drops), e.g. makimoo-chunky-knit-throw-...');
      if (!picked) {
        setBusyTier('');
        return;
      }
      handle = picked;
    }
    const r = await redeemReward(t.type, handle, crypto.randomUUID());
    setBusyTier('');
    if (r.ok) {
      setMsg(`Redeemed: ${t.title}${'code' in r.entitlement && r.entitlement.code ? ` — code ${r.entitlement.code}` : ''}`);
      await load();
    } else {
      setErr(r.error);
    }
  }

  if (me === null) {
    return (
      <div className="animate-pulse space-y-3">
        <div className="h-24 rounded-2xl bg-warm-gray/50" />
        <div className="h-40 rounded-2xl bg-warm-gray/50" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-warm-gray bg-white p-8 text-center">
        <p className="text-sm text-charcoal">{loadError}</p>
        <p className="mt-1.5 text-xs text-charcoal-light">Your existing points and rewards remain unchanged.</p>
        <button type="button" onClick={load} className="mt-3 text-xs font-semibold text-brand underline underline-offset-4">
          Retry
        </button>
      </div>
    );
  }

  if (!me.loggedIn) {
    return (
      <div className="rounded-2xl border border-warm-gray bg-white p-8 text-center">
        <p className="text-sm font-semibold text-charcoal">Sign in to see your points &amp; rewards</p>
        <p className="mt-1.5 text-xs leading-relaxed text-charcoal-light">
          Your points and rewards are linked to your Shopify account.
        </p>
        <a
          href={v2url('/account/')}
          className="mt-4 inline-flex h-10 items-center rounded-full bg-brand px-6 text-sm font-semibold text-cream transition hover:bg-brand-dark"
        >
          Sign in with Shopify
        </a>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="animate-pulse space-y-3">
        <div className="h-24 rounded-2xl bg-warm-gray/50" />
        <div className="h-40 rounded-2xl bg-warm-gray/50" />
      </div>
    );
  }

  const { balance, tiers, monthRedeemed, monthlyLimit, entitlements, log } = data;
  const redeemLeft = Math.max(0, monthlyLimit - monthRedeemed);

  return (
    <div className="space-y-6">
      {msg && <div className="rounded-lg border border-brand/30 bg-cream px-4 py-2 text-sm text-charcoal">{msg}</div>}
      {err && <div className="rounded-lg border border-brand/30 bg-cream px-4 py-2 text-sm text-brand">{err}</div>}

      <section className="rounded-2xl bg-brand px-5 py-5 text-cream">
        <p className="text-[11px] uppercase tracking-[0.2em] text-cream/70">My points</p>
        <p className="mt-1 text-4xl font-extrabold">{balance}</p>
        <p className="mt-1.5 text-xs text-cream/80">
          {data.expiryNote} Redeem up to {monthlyLimit}× per month — {redeemLeft} left this month.
        </p>
      </section>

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
                  disabled={!canRedeem || Boolean(busyTier)}
                  className="mt-3 h-9 w-full rounded-full bg-brand text-sm font-semibold text-cream transition hover:bg-brand-dark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busyTier === t.type ? 'Redeeming…' : redeemLeft === 0 ? 'Monthly limit reached' : affordable ? 'Redeem' : `Need ${t.cost - balance} more pts`}
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-charcoal-light/70">
          One points reward per order — rewards can&apos;t be combined with each other or other discount codes.
        </p>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-charcoal">My rewards</h2>
        {entitlements.length === 0 ? (
          <div className="rounded-2xl border border-warm-gray bg-white p-6 text-center text-sm text-charcoal-light">
            Nothing redeemed yet — your codes will appear here.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {entitlements.map((e) => {
              const badge = STATUS_BADGE[e.status] ?? { label: e.status, cls: 'bg-warm-gray/50 text-charcoal-light' };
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
          Discount codes can be entered at checkout. One points reward per order.
        </p>
      </section>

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
                <span className={`w-14 shrink-0 text-right text-sm font-bold ${e.delta >= 0 ? 'text-brand' : 'text-charcoal'}`}>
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

export default function RewardsClient() {
  return POINTS_ENABLED ? <RewardsEnabled /> : <RewardsDisabled />;
}
