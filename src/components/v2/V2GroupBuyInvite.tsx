'use client';

import { useState } from 'react';
import { resolveUrl } from '@/lib/paths';

/**
 * V2GroupBuyInvite —— 拼单营案 B（第二期块 4，领导拍板：简化推荐变体）：
 * drop（预售）商品页的"邀请 N 人买同款，双方得券"组件。N 可配置
 * （NEXT_PUBLIC_GROUP_BUY_N，默认 2）。
 * 诚实原则：第三期真推荐归因（专属链接/双方发券）上线前，本组件只做
 * 文案展示 + 复制商品链接——不虚构"我的专属链接"。
 */
export default function V2GroupBuyInvite({ productUrl }: { productUrl: string }) {
  const n = Number(process.env.NEXT_PUBLIC_GROUP_BUY_N || 2) || 2;
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    const url = resolveUrl(productUrl);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 剪贴板不可用（http 非安全上下文等）：退回选中文案提示
      setCopied(false);
      window.prompt('Copy this link:', url);
    }
  }

  return (
    <div className="mb-6 rounded-xl border border-brand/30 bg-brand-50/60 p-4">
      <p className="text-sm font-bold text-charcoal">
        Invite {n} friends to buy the same drop — you both get a coupon.
      </p>
      <p className="mt-1 text-xs text-charcoal-light">
        Share this Drop with friends; when they order the same piece, you each receive a thank-you coupon.
      </p>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={copyLink}
          className="rounded-lg border border-brand bg-white px-4 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand-50"
        >
          {copied ? 'Link copied ✓' : 'Copy product link'}
        </button>
        <span className="text-[11px] text-zinc-400">
          Personal referral links arrive with full accounts.
        </span>
      </div>
    </div>
  );
}
