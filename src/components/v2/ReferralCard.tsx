'use client';

/**
 * ReferralCard —— /account 概览「我的推荐链接」卡（2026-12-13 收口批 R6 前端部分）。
 * 链接 = https://makimoohome.com/?ref={uid}（30 天首触 cookie 归因，RefCapture 全站捕获）。
 * 首单支付触发 +150（服务端 stub，Order data 授权后接真环境；防自邀三查在发放时校验）。
 */
import { useState } from 'react';

export default function ReferralCard({ uid }: { uid?: string }) {
  const [copied, setCopied] = useState(false);
  if (!uid || process.env.NEXT_PUBLIC_REFERRAL_ENABLED !== '1') return null;
  const link = `https://makimoohome.com/?ref=${uid}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Your referral link:', link);
    }
  }

  return (
    <div className="rounded-xl border border-warm-gray bg-white p-3">
      <p className="text-sm font-semibold text-charcoal">My referral link</p>
      <p className="mt-0.5 text-xs text-charcoal-light">Invite friends — you both get 150 points after their first paid order.</p>
      <button
        type="button"
        onClick={copy}
        className="mt-2 w-full truncate rounded-lg border border-dashed border-brand/50 bg-cream/60 px-2.5 py-1.5 text-left font-mono text-[11px] text-brand"
        title="Click to copy"
      >
        {link.length > 34 ? `${link.slice(0, 34)}…` : link}
        <span className="ml-2 font-sans text-[10px] font-normal text-charcoal-light">{copied ? 'Copied ✓' : 'Copy'}</span>
      </button>
    </div>
  );
}
