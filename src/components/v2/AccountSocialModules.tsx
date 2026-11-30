'use client';

import { useEffect, useState } from 'react';
import { requestOtp, socialLogout, socialMe, verifyOtp, type SocialMe } from '@/lib/social';
import { v2url } from '@/lib/v2paths';

/**
 * /account 轻账号区 + 四模块（2026-11-30 第二期块 5，方案 §四「/account 页扩展」）：
 * - 轻账号（magic link）：邮箱 → OTP → 登录；RESEND_API_KEY 留空时 devCode 内联显示（本地测试）
 * - 心愿单（链接 /favorites 本地心愿 + 云同步）/ 积分余额（第三期占位）/
 *   我的推荐链接（第三期占位）/ 券包（链 My Rewards）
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

  useEffect(() => {
    socialMe().then(setMe);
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
      setMsg(`邮件服务未配置（本地测试模式）：验证码 ${r.devCode}`);
    } else {
      setMsg('验证码已发送至你的邮箱（10 分钟内有效）');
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
    setStep('email');
    setCode('');
    setDevCode('');
  }

  async function logout() {
    await socialLogout();
    setMe({ loggedIn: false });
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
            <div className="rounded-xl border border-dashed border-warm-gray bg-cream/60 p-3 opacity-80">
              <p className="text-sm font-semibold text-charcoal-light">Points</p>
              <p className="mt-0.5 text-xs text-charcoal-light">Coming soon — earn with orders, referrals and reviews (phase 3).</p>
            </div>
            <div className="rounded-xl border border-dashed border-warm-gray bg-cream/60 p-3 opacity-80">
              <p className="text-sm font-semibold text-charcoal-light">My referral link</p>
              <p className="mt-0.5 text-xs text-charcoal-light">Coming soon — invite friends, you both get coupons (phase 3).</p>
            </div>
            <a href={v2url('/account/rewards/')} className="rounded-xl border border-warm-gray bg-white p-3 transition hover:border-brand/50">
              <p className="text-sm font-semibold text-charcoal">Coupon wallet 🎟️</p>
              <p className="mt-0.5 text-xs text-charcoal-light">Your reward codes and their terms.</p>
            </a>
          </div>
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
        </>
      )}
    </section>
  );
}
