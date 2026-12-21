'use client';

/**
 * EmailBindCard —— 多邮箱绑定/解绑入口（2026-12-14 收口批 UI 实装）。
 * 流程：输入第二邮箱 → 该邮箱发 OTP → 验证绑定（上限 3 辅助邮箱）；解绑需再验码。
 * 已绑定列表展示（脱敏前缀）+ Unbind 按钮。
 */
import { useEffect, useState } from 'react';
import { v2url } from '@/lib/v2paths';

const SOCIAL_API = process.env.NEXT_PUBLIC_SOCIAL_API || '/api/social';

export default function EmailBindCard({ loggedIn }: { loggedIn: boolean }) {
  const [bound, setBound] = useState<string[]>([]);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'idle' | 'otp-sent'>('idle');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // 已绑定清单：挂载时 GET /api/social/email-bind（2026-12-14 新接口）
  useEffect(() => {
    if (!loggedIn) return;
    fetch(v2url('/api/social/email-bind'))
      .then((r) => r.json().catch(() => ({})))
      .then((j) => { if (Array.isArray(j.bound)) setBound(j.bound); })
      .catch(() => {});
  }, [loggedIn]);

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
        setMsg('Code sent — check that inbox.');
      } else {
        setErr(String(j.error || 'Failed to send code'));
      }
    } catch {
      setBusy(false); setErr('Network error');
    }
  }

  async function bind() {
    setBusy(true); setErr(''); setMsg('');
    try {
      const r = await fetch(`${SOCIAL_API}/email-bind`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      setBusy(false);
      if (j.ok === true) {
        setBound(Array.isArray(j.bound) ? j.bound : []);
        setStep('idle'); setEmail(''); setCode('');
        setMsg('Email linked ✓');
      } else {
        setErr(String(j.error || 'Failed to link'));
      }
    } catch {
      setBusy(false); setErr('Network error');
    }
  }

  // 解绑：① 点 Unlink 先向该邮箱发码（POST auth-request）→ ② 内联输入 6 位码提交 email-unbind。
  // 不用原生 confirm/prompt（阻塞渲染，自动化测试卡死；且必须先发码用户才可能收到）。
  const [unbindTarget, setUnbindTarget] = useState('');
  const [unbindCode, setUnbindCode] = useState('');
  const [unbindSent, setUnbindSent] = useState(false);
  const [unbindBusy, setUnbindBusy] = useState(false);

  async function startUnbind(target: string) {
    setErr(''); setMsg('');
    setUnbindBusy(true);
    try {
      const r = await fetch(`${SOCIAL_API}/auth-request`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target }),
      });
      const j = await r.json().catch(() => ({}));
      setUnbindBusy(false);
      if (j.ok === true) {
        setUnbindTarget(target);
        setUnbindCode('');
        setUnbindSent(true);
        setMsg(`Code sent to ${target} — valid 10 minutes.`);
      } else {
        setErr(String(j.error || 'Failed to send code'));
      }
    } catch {
      setUnbindBusy(false); setErr('Network error');
    }
  }

  async function confirmUnbind() {
    setErr(''); setMsg('');
    if (!/^\d{6}$/.test(unbindCode)) { setErr('Enter the 6-digit code.'); return; }
    setUnbindBusy(true);
    try {
      const r = await fetch(`${SOCIAL_API}/email-unbind`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: unbindTarget, code: unbindCode.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      setUnbindBusy(false);
      if (j.ok === true) {
        setBound(Array.isArray(j.bound) ? j.bound : []);
        setMsg('Email unlinked ✓');
        setUnbindTarget('');
        setUnbindCode('');
        setUnbindSent(false);
      } else {
        setErr(String(j.error || 'Failed to unbind'));
      }
    } catch {
      setUnbindBusy(false); setErr('Network error');
    }
  }

  function cancelUnbind() {
    setUnbindTarget('');
    setUnbindCode('');
    setUnbindSent(false);
    setErr('');
    setMsg('');
  }

  if (!loggedIn) return null;

  return (
    <div className="rounded-2xl border border-warm-gray bg-white p-4">
      <p className="text-sm font-semibold text-charcoal">Linked emails</p>
      <p className="mt-0.5 text-xs text-charcoal-light">Link up to 3 extra emails — orders from those addresses sync to this account.</p>

      {bound.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {bound.map((e) => (
            <li key={e} className="flex items-center gap-2 text-sm text-charcoal">
              <span className="truncate">{e}</span>
              <button
                type="button"
                onClick={() => (unbindTarget === e ? cancelUnbind() : startUnbind(e))}
                disabled={unbindBusy}
                className="ml-auto shrink-0 text-xs font-semibold text-red-500 hover:underline"
              >
                {unbindTarget === e ? 'Cancel' : 'Unlink'}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* 内联解绑验证（替代原生 confirm/prompt）：目标邮箱已发码 → 输码确认 */}
      {unbindSent && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs text-amber-800">
            Code sent to <span className="font-semibold">{unbindTarget}</span>. Enter it below to confirm unlinking.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              value={unbindCode}
              onChange={(e) => setUnbindCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit code"
              inputMode="numeric"
              className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={confirmUnbind}
              disabled={unbindBusy || unbindCode.length !== 6}
              className="h-9 rounded-full bg-red-500 px-4 text-xs font-semibold text-white disabled:opacity-50"
            >
              {unbindBusy ? '…' : 'Confirm unlink'}
            </button>
          </div>
        </div>
      )}

      {bound.length >= 3 ? (
        <p className="mt-2 text-xs text-charcoal-light/70">Maximum of 3 linked emails reached.</p>
      ) : (
        <div className="mt-3">
          <div className="flex gap-2.5">
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Second email"
              inputMode="email"
              className="flex-1 rounded-lg border border-warm-gray px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={step === 'idle' ? sendOtp : bind}
              disabled={busy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || (step === 'otp-sent' && code.length !== 6)}
              className="h-10 rounded-full bg-brand px-4 text-sm font-semibold text-cream transition hover:bg-brand-dark disabled:opacity-50"
            >
              {busy ? '…' : step === 'idle' ? 'Send code' : 'Link'}
            </button>
          </div>
          {step === 'otp-sent' && (
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit code"
              inputMode="numeric"
              className="mt-2.5 w-full rounded-lg border border-warm-gray px-3 py-2 text-sm"
            />
          )}
        </div>
      )}

      {msg && <p className="mt-2 text-xs text-emerald-600">{msg}</p>}
      {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
    </div>
  );
}
