'use client';

import { useEffect, useState } from 'react';
import { getPendingLikes, replayPendingLikes, requestOtp, socialLogout, socialMe, verifyOtp, type SocialMe } from '@/lib/social';
import { v2url } from '@/lib/v2paths';
import { resolveUrl } from '@/lib/paths';
import ReferralCard from './ReferralCard';

const POINTS_UI_ENABLED = process.env.NEXT_PUBLIC_POINTS_ENABLED === '1';

/**
 * /account 轻账号区 + 四模块（2026-11-30 第二期块 5，方案 §四「/account 页扩展」）：
 * - 轻账号（magic link）：邮箱 → OTP → 登录；RESEND_API_KEY 留空时 devCode 内联显示（本地测试）
 * - 心愿单（链接 /favorites 本地心愿 + 云同步）/ 积分余额（第三期占位）/
 *   我的推荐链接（第三期占位）/ 券包（链 My Rewards）
 * - Google 登录（2026-12-07 方案变更）：Shopify 原生社交登录链接恒渲染（rebase 合并时
 *   取代上游 SHOW_GOOGLE_OAUTH 隐藏逻辑），社交方式由领导在 Shopify 后台连接
 * 降级口径：SOCIAL_KV 等未配置时接口返回「功能配置中」，展示友好文案，不报错。
 */

export default function AccountSocialModules() {
  const [me, setMe] = useState<SocialMe | null>(null); // null = 检测中
  // 登录表单状态
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [devCode, setDevCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  // 我点赞的场景（2026-12-07 完整版定稿：登录才计数；mine 列表 = /account 前台展示）
  const [likedIds, setLikedIds] = useState<string[]>([]);

  useEffect(() => {
    socialMe().then(async (m) => {
      setMe(m);
      if (m.loggedIn) {
        // 登录后补记本地预点赞（完整版定稿口径）
        await replayPendingLikes();
        try {
          const res = await fetch(`${process.env.NEXT_PUBLIC_SOCIAL_API || '/api/social'}/like?mine=1`);
          const j = (await res.json().catch(() => ({}))) as { ids?: string[] };
          if (Array.isArray(j.ids)) setLikedIds(j.ids);
        } catch {
          // 静默：列表拉取失败不影响账户区
        }
      }
    });
  }, []);

  async function send() {
    setBusy(true);
    setMsg('');
    const r = await requestOtp(email);
    setBusy(false);
    if (!r.ok) {
      setMsg(r.error);
      return;
    }
    if (r.devMode && r.devCode) {
      setDevCode(r.devCode);
      setMsg(`Email service not configured (local test mode) — your code: ${r.devCode}`);
    } else {
      setMsg('Code sent to your email — valid for 10 minutes');
    }
    setStep('code');
  }

  async function verify() {
    setBusy(true);
    setMsg('');
    const r = await verifyOtp(email, code);
    setBusy(false);
    if (!r.ok) {
      setMsg(r.error);
      return;
    }
    setMe({ loggedIn: true, email });
    setLikedIds([]);
    setStep('email');
    setCode('');
    setDevCode('');
    window.dispatchEvent(new Event('mk-social-session-changed'));
    // 登录成功即补记本地预点赞 + 拉点赞清单（完整版定稿口径）
    const pendingBefore = getPendingLikes().length;
    const remaining = await replayPendingLikes();
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SOCIAL_API || '/api/social'}/like?mine=1`);
      const j = (await res.json().catch(() => ({}))) as { ids?: string[] };
      if (Array.isArray(j.ids)) setLikedIds(j.ids);
    } catch {
      // 静默
    }
    if (remaining < pendingBefore) setMsg(`Added ${pendingBefore - remaining} saved like${pendingBefore - remaining === 1 ? '' : 's'} to your account`);
  }

  async function logout() {
    setLikedIds([]);
    setMe({ loggedIn: false });
    window.dispatchEvent(new Event('mk-social-session-changed'));
    await socialLogout();
  }

  return (
    <section className="rounded-2xl border border-brand/35 bg-brand/5 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-charcoal">Makimoo account</h3>
        {me?.loggedIn && (
          <button onClick={logout} className="text-xs text-charcoal-light hover:text-red-600">
            Sign out
          </button>
        )}
      </div>

      {me === null ? (
        <p className="mt-2 text-xs text-zinc-400">…</p>
      ) : me.loggedIn ? (
        <>
          <p className="mt-1 text-sm text-charcoal-light">
            Signed in as <span className="font-semibold text-charcoal">{me.email}</span>
          </p>
          {/* 四模块（心愿单 / 积分 / 推荐链接 / 券包） */}
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a href={v2url('/favorites/')} className="rounded-xl border border-warm-gray bg-white p-3 transition hover:border-brand/50">
              <p className="text-sm font-semibold text-charcoal">Wishlist ♡</p>
              <p className="mt-0.5 text-xs text-charcoal-light">Items you saved — synced across devices.</p>
            </a>
            {POINTS_UI_ENABLED && (
              <>
                <a href={v2url('/account/rewards/')} className="rounded-xl border border-warm-gray bg-white p-3 transition hover:border-brand/50">
                  <p className="text-sm font-semibold text-charcoal">Points & Rewards</p>
                  <p className="mt-0.5 text-xs text-charcoal-light">Your balance, reward codes and the points mall.</p>
                </a>
                <a href={v2url('/account/rewards/')} className="rounded-xl border border-warm-gray bg-white p-3 transition hover:border-brand/50">
                  <p className="text-sm font-semibold text-charcoal">Coupon wallet 🎟️</p>
                  <p className="mt-0.5 text-xs text-charcoal-light">Your reward codes and their terms.</p>
                </a>
              </>
            )}
            <ReferralCard uid={me.uid} />
          </div>
          {/* 我点赞的场景（2026-12-07 完整版定稿：登录才计数，此处为前台展示位） */}
          {likedIds.length > 0 && (
            <div className="mt-3 rounded-xl border border-warm-gray bg-white p-3">
              <p className="text-sm font-semibold text-charcoal">Liked scenes ♥ {likedIds.length}</p>
              <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {likedIds.slice(0, 12).map((id) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={id}
                    src={resolveUrl(id)}
                    alt="Liked scene"
                    className="aspect-square w-full rounded-lg border border-warm-gray object-cover"
                  />
                ))}
              </div>
              {likedIds.length > 12 && (
                <p className="mt-1.5 text-[11px] text-zinc-400">and {likedIds.length - 12} more…</p>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <p className="mt-1 text-xs text-charcoal-light">
            Sign in with a one-time code — no password needed.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              type="email"
              className="w-56 rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-brand"
            />
            {step === 'code' && (
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="6-digit code"
                inputMode="numeric"
                maxLength={6}
                className="w-32 rounded-lg border border-zinc-300 px-3 py-2 text-sm tracking-[0.3em] outline-none focus:border-brand"
              />
            )}
            <button
              onClick={step === 'email' ? send : verify}
              disabled={busy || !email}
              className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
            >
              {busy ? '…' : step === 'email' ? 'Send code' : 'Sign in'}
            </button>
            {step === 'code' && (
              <button onClick={() => { setStep('email'); setMsg(''); }} className="text-xs text-charcoal-light hover:underline">
                Change email
              </button>
            )}
          </div>
          {msg && (
            <p className={`mt-2 text-xs ${devCode ? 'text-amber-700' : 'text-charcoal-light'}`}>
              {msg}
              {devCode && (
                <>
                  {' '}—— <span className="font-mono font-bold">{devCode}</span>
                  <button
                    onClick={() => { setCode(devCode); }}
                    className="ml-2 text-brand underline underline-offset-2"
                  >
                    Fill in
                  </button>
                </>
              )}
            </p>
          )}
          {/* 账号区分说明（2026-12-08 用户定）：社交账号 ≠ 购买账号，给购买账号入口 */}
          <p className="mt-2 text-[11px] leading-relaxed text-charcoal-light/80">
            This sign-in is for likes and wishlist sync only. Orders and addresses live in your{' '}
            <a href={v2url('/login/?next=/account/')} className="font-semibold text-brand underline underline-offset-2">store account</a>
            {' '}—{' '}
            <a href={v2url('/register/')} className="text-brand underline underline-offset-2">create one</a>
            {' '}if you don&apos;t have it yet.
          </p>
          {/* Google 登录（2026-12-07 方案变更：改用 Shopify 原生社交登录，弃自建 OAuth）——
              链接 = 新版 customer accounts 标准登录入口（主域名 /customer_authentication/login，
              return_to 带回当前页）；Google 等社交登录方式由领导在 Shopify 后台
              Customer accounts → Sign-in options 连接（Google Cloud OAuth 注册走 Shopify Connect 流程）。
              链接恒渲染，无 secret、无服务端依赖。rebase 采纳：上游 SHOW_GOOGLE_OAUTH 隐藏逻辑被本方案取代。 */}
          <div className="mt-3 flex items-center gap-3">
            <div className="h-px flex-1 bg-warm-gray" />
            <span className="text-[11px] uppercase tracking-wide text-charcoal-light">or</span>
            <div className="h-px flex-1 bg-warm-gray" />
          </div>
          <a
            href={`https://shop.makimoohome.com/customer_authentication/login?return_to=${encodeURIComponent(typeof location !== 'undefined' ? (location.pathname + location.search) : '/account')}`}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-warm-gray bg-white px-4 py-2 text-sm font-semibold text-charcoal transition hover:border-brand/50 hover:text-brand"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
              <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.7-.2-2.5H12v4.7h6.4c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.8z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.8-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24z" />
              <path fill="#FBBC05" d="M5.2 14.3c-.3-.8-.4-1.5-.4-2.3s.2-1.6.4-2.3V6.6H1.2C.4 8.2 0 10.1 0 12s.4 3.8 1.2 5.4l4-3.1z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.6l4 3.1c1-2.9 3.6-4.9 6.8-4.9z" />
            </svg>
            Continue with Google
          </a>
        </>
      )}
    </section>
  );
}
