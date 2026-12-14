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

  // 登录后拉当前绑定（邮箱绑定列表存 emailbind:{uid}；前端通过 orders 聚合端点间接拿不到清单，故从 orders 响应反查不可靠——改为直接调 points-config 不对；用 GET orders 的 degraded 标记也不行。
  // 正确做法：绑定后本地维护；首次进入时通过「orders 总数变化」不可知。简单口径：组件挂载时 GET /api/social/orders 看 note；绑定/解绑成功后更新本地列表。
  // 已绑定清单：直接用 /api/social/points 的 log 无；用 /api/social/orders 响应中的 degraded 无。→ 让后端补一个 GET /api/social/email-bind 返回 bound 列表（已实装）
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

  async function unbind(target: string) {
    if (!window.confirm(`Unlink ${target}?`)) return;
    setErr(''); setMsg('');
    // 解绑需再验码：让后端先向该邮箱发码，用户回填后提交
    const c = window.prompt(`Enter the 6-digit code sent to ${target} (check inbox):`);
    if (!c || !/^\d{6}$/.test(c)) { setErr('Enter the 6-digit code to unbind.'); return; }
    setBusy(true);
    try {
      const r = await fetch(`${SOCIAL_API}/email-unbind`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target, code: c.trim() }),
      });
      const j = await r.json().catch(() => ({}));
      setBusy(false);
      if (j.ok === true) {
        setBound(Array.isArray(j.bound) ? j.bound : []);
        setMsg('Email unlinked ✓');
      } else {
        setErr(String(j.error || 'Failed to unbind'));
      }
    } catch {
      setBusy(false); setErr('Network error');
    }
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
              <button type="button" onClick={() => unbind(e)} disabled={busy} className="ml-auto shrink-0 text-xs font-semibold text-red-500 hover:underline">Unlink</button>
            </li>
          ))}
        </ul>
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
