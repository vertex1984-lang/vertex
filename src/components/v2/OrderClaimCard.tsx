'use client';

/**
 * OrderClaimCard —— 订单认领入口（2026-12-14 收口批 UI 实装）。
 * 流程：输订单号尾 4 位 + 下单邮箱 → 该邮箱发 OTP（auth-request）→ 输码提交（order-claim）
 * 透传 API 行为：月限 5（第 6 次被拒文案）、通用错误（不泄露订单存在性）、成功即提示已挂到账号。
 * 社交登录态必须（未登录时本卡不渲染——概览页已引导）。
 */
import { useState } from 'react';

const SOCIAL_API = process.env.NEXT_PUBLIC_SOCIAL_API || '/api/social';

export default function OrderClaimCard() {
  const [email, setEmail] = useState('');
  const [tail, setTail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'idle' | 'otp-sent' | 'done'>('idle');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function sendOtp() {
    setBusy(true); setErr(''); setMsg('');
    try {
      const r = await fetch(`${SOCIAL_API}/auth-request`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const j = await r.json().catch(() => ({}));
      setBusy(false);
      if (j.ok === true) {
        setStep('otp-sent');
        setMsg('Code sent — check that inbox. Valid 10 minutes.');
      } else {
        setErr(String(j.error || 'Failed to send code'));
      }
    } catch {
      setBusy(false); setErr('Network error');
    }
  }

  async function claim() {
    setBusy(true); setErr(''); setMsg('');
    try {
      const r = await fetch(`${SOCIAL_API}/order-claim`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderTail: tail.trim(), email: email.trim().toLowerCase(), code: code.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      setBusy(false);
      if (j.ok === true) {
        setStep('done');
        setMsg(`Order ${j.name || 'claimed'} linked to your account ✓`);
      } else {
        setErr(String(j.error || 'Claim failed'));
      }
    } catch {
      setBusy(false); setErr('Network error');
    }
  }

  if (step === 'done') {
    return (
      <div className="rounded-2xl border border-warm-gray bg-white p-4">
        <p className="text-sm font-semibold text-charcoal">Claim an order</p>
        <p className="mt-1.5 text-sm text-emerald-600">{msg}</p>
        <button type="button" onClick={() => { setStep('idle'); setEmail(''); setTail(''); setCode(''); setMsg(''); }} className="mt-2 text-xs font-semibold text-brand underline underline-offset-2">
          Claim another
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-warm-gray bg-white p-4">
      <p className="text-sm font-semibold text-charcoal">Claim an order</p>
      <p className="mt-0.5 text-xs text-charcoal-light">Ordered with a different email? Link it here by order number and email.</p>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <input
          value={tail}
          onChange={(e) => setTail(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="Last 4 digits of order no."
          inputMode="numeric"
          className="rounded-lg border border-warm-gray px-3 py-2 text-sm"
        />
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email used for the order"
          inputMode="email"
          className="rounded-lg border border-warm-gray px-3 py-2 text-sm"
        />
      </div>

      {step === 'otp-sent' && (
        <div className="mt-2.5 flex gap-2.5">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="6-digit code"
            inputMode="numeric"
            className="flex-1 rounded-lg border border-warm-gray px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={claim}
            disabled={busy || tail.length !== 4 || code.length !== 6}
            className="h-10 rounded-full bg-brand px-5 text-sm font-semibold text-cream transition hover:bg-brand-dark disabled:opacity-50"
          >
            {busy ? 'Claiming…' : 'Claim'}
          </button>
        </div>
      )}

      {step === 'idle' && (
        <button
          type="button"
          onClick={sendOtp}
          disabled={busy || tail.length !== 4 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
          className="mt-3 h-10 rounded-full border-2 border-brand px-5 text-sm font-semibold text-brand transition hover:bg-brand hover:text-cream disabled:opacity-50"
        >
          {busy ? 'Sending…' : 'Send code to that email'}
        </button>
      )}

      {msg && <p className="mt-2 text-xs text-emerald-600">{msg}</p>}
      {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
      <p className="mt-2 text-[11px] text-charcoal-light/70">Up to 5 claims per month. We never reveal whether an order exists for a given email.</p>
    </div>
  );
}
