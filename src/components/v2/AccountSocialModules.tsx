'use client';

import { useEffect, useState } from 'react';
import {
  dismissExpiredLikes,
  flushPendingLikes,
  getExpiredLikes,
  getPendingLikes,
  reconfirmPendingLikes,
  shopifyLoginUrl,
  shopifyLogout,
  type PendingLike,
} from '@/lib/shopify-auth';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/**
 * /account 账号区（P0 2026-12-15 重写，替换旧 OTP 轻账号区）：
 * - Shopify 登录态（email/displayName）+ Sign out（POST 同源 → Shopify 统一登出）
 * - 游客：Sign in with Shopify；unconfigured / unavailable+Retry / auth 错误 全覆盖
 * - 预点赞闭环：待同步数量、同步结果、跨身份 blocked（显式重确认）、
 *   ≥24h expired（显式「Like again」生成新动作；绝不自动复活）
 */
export default function AccountSocialModules() {
  const { status, loading, refresh, lastFlush } = useShopifyStatus();
  const [pending, setPending] = useState<PendingLike[]>([]);
  const [expired, setExpired] = useState<PendingLike[]>([]);
  const [signingOut, setSigningOut] = useState(false);
  const [message, setMessage] = useState('');

  const reloadLists = () => {
    setPending(getPendingLikes());
    setExpired(getExpiredLikes());
  };

  useEffect(() => {
    reloadLists();
    // ?logout=local 明示已上移至 AccountHeader（缺口三：account 页拆分服务端/客户端）
    window.addEventListener('makimoo:pending-likes-changed', reloadLists);
    return () => window.removeEventListener('makimoo:pending-likes-changed', reloadLists);
  }, []);

  // P3（2026-12-15）：verified 登录后触发一次旧社交数据迁移（幂等只读复制；
  // 服务端 migratemap/migrationlog 去重，重复调用零副作用；绝不激活任何权益）
  useEffect(() => {
    if (status?.loggedIn !== true) return;
    const flag = 'makimoo-p3-migrate-done';
    try {
      if (sessionStorage.getItem(flag)) return;
      sessionStorage.setItem(flag, '1');
    } catch {
      return; // storage 不可用：跳过本次触发（服务端幂等保证无重复迁移风险）
    }
    void fetch('/api/social/migrate', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then((r) => r.json().catch(() => null))
      .catch(() => null); // 失败静默：下次登录重试；迁移失败不影响账号页可用性
  }, [status?.loggedIn]);

  useEffect(() => {
    reloadLists();
    if (!lastFlush) return;
    if (lastFlush.synced > 0) setMessage(`${lastFlush.synced} pre-login like${lastFlush.synced > 1 ? 's' : ''} synced to your account.`);
    else if (lastFlush.failed > 0) setMessage('Some likes could not be synced yet. They are saved and will retry on your next visit.');
  }, [lastFlush]);

  const blocked = status?.customerId
    ? pending.filter((e) => e.boundCustomerId && e.boundCustomerId !== status.customerId)
    : [];
  const ready = status?.customerId ? pending.filter((e) => !blocked.includes(e)) : [];

  async function reconfirm(entries: PendingLike[]) {
    if (!status?.customerId) return;
    reconfirmPendingLikes(entries, status.customerId);
    setMessage('Re-confirmed. Syncing your likes…');
    await flushPendingLikes(status.customerId);
    reloadLists();
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    const r = await shopifyLogout();
    if (!r.ok) {
      setMessage(r.error || 'Sign-out failed. Please retry.');
      setSigningOut(false);
      return;
    }
    window.location.href = r.logoutUrl || '/account/?logout=local';
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-warm-gray bg-white p-5">
        {loading ? (
          <div className="animate-pulse space-y-3">
            <div className="h-5 w-1/2 rounded bg-warm-gray" />
            <div className="h-9 rounded-full bg-warm-gray" />
          </div>
        ) : status?.unavailable ? (
          <div>
            <p className="text-sm font-semibold text-charcoal">Account service temporarily unavailable</p>
            <p className="mt-1 text-xs text-charcoal-light">Your session is preserved. Please retry.</p>
            <button
              onClick={() => void refresh()}
              className="mt-3 rounded-full border-2 border-brand px-4 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
            >
              Retry
            </button>
          </div>
        ) : status && !status.configured ? (
          <p className="text-sm text-charcoal-light">Account sign-in is being set up. Please check back soon.</p>
        ) : status?.loggedIn ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-charcoal">
                {status.displayName || 'Signed in'}
              </p>
              {status.email && <p className="mt-0.5 text-xs text-charcoal-light">{status.email}</p>}
            </div>
            <button
              onClick={signOut}
              disabled={signingOut}
              className="rounded-full border border-warm-gray px-4 py-1.5 text-xs font-semibold text-charcoal-light transition hover:border-brand/50 hover:text-brand disabled:opacity-50"
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        ) : (
          <div>
            <p className="text-sm font-semibold text-charcoal">Sign in to sync your likes</p>
            <p className="mt-1 text-xs text-charcoal-light">
              One Shopify sign-in for your account, orders and likes — no password needed.
            </p>
            <a
              href={shopifyLoginUrl('/account/')}
              className="mt-3 inline-block rounded-full border-2 border-brand px-4 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
            >
              Sign in with Shopify
            </a>
          </div>
        )}
      </section>

      {message && <p className="rounded-xl bg-cream p-3 text-xs text-charcoal-light">{message}</p>}

      {status?.loggedIn && pending.length > 0 && (
        <section className="rounded-2xl border border-warm-gray bg-white p-5">
          <h2 className="text-sm font-semibold text-charcoal">Your saved likes</h2>
          {ready.length > 0 && (
            <p className="mt-1 text-xs text-charcoal-light">{ready.length} like{ready.length > 1 ? 's' : ''} pending sync.</p>
          )}
          {blocked.length > 0 && (
            <div className="mt-3 rounded-xl bg-cream p-3">
              <p className="text-xs text-charcoal-light">
                {blocked.length} like{blocked.length > 1 ? 's were' : ' was'} saved under a different account or before
                switching accounts. They are never applied automatically to a new account.
              </p>
              <button
                onClick={() => void reconfirm(blocked)}
                className="mt-2 rounded-full border-2 border-brand px-4 py-1 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
              >
                Like with this account
              </button>
            </div>
          )}
        </section>
      )}

      {expired.length > 0 && (
        <section className="rounded-2xl border border-dashed border-warm-gray bg-cream/60 p-4">
          <p className="text-sm font-semibold text-charcoal-light">Expired likes</p>
          <p className="mt-0.5 text-xs text-charcoal-light">
            {expired.length} like{expired.length > 1 ? 's' : ''} older than 24 hours expired and were not applied.
          </p>
          {status?.loggedIn && (
            <button
              onClick={() => void reconfirm(expired)}
              className="mt-2 rounded-full border-2 border-brand px-4 py-1 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
            >
              Like again
            </button>
          )}
          <button
            onClick={() => { dismissExpiredLikes(); reloadLists(); }}
            className="ml-2 mt-2 rounded-full border border-warm-gray px-4 py-1 text-xs font-semibold text-charcoal-light transition hover:border-brand/50"
          >
            Dismiss
          </button>
        </section>
      )}
    </div>
  );
}
