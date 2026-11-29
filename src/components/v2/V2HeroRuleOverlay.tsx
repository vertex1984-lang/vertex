'use client';

import { useState } from 'react';
import { v2url } from '@/lib/v2paths';

/**
 * V2HeroRuleOverlay —— 类目页 hero 图底部居中的 Drop 模式规则叠字（2026-11-28 用户定，
 * 取代初版图下横条 V2PreorderInfoBar，首发 bedding 页用）。
 * 文案："Most Makimoo pieces are made to order — pre-order the live drop, or wishlist
 * a concept to unlock its batch. How it works →"（链 /pre-order/）。
 * hero 底部加深色渐变滤镜（charcoal 75% → 透明）让白色文字凸显（同日用户定）。
 * 桌面端：整句单行居中；移动端：只显示前半句 + "…" + chevron，点击展开余下文字与链接
 * （链接不能嵌在 <button> 里，故行内 button + 行内 a 连续排版）。
 * 用法：放在 hero 图的 relative 容器内（absolute 定位到底部）。
 */

const LEAD = 'Most Makimoo pieces are made to order';
const REST =
  ' — pre-order the live drop, or wishlist a concept to unlock its batch.';

export default function V2HeroRuleOverlay() {
  const [open, setOpen] = useState(false);

  return (
    <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-charcoal/85 via-charcoal/50 to-transparent px-4 lg:px-10 pt-10 pb-3 lg:pt-14 lg:pb-4 text-center">
      {/* 桌面端：整句 + 链接，单行居中（14px→16px，2026-11-28 用户定调大） */}
      <p className="hidden lg:block text-base leading-snug text-cream/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.4)]">
        {LEAD}
        {REST}{' '}
        <a
          href={v2url('/pre-order/')}
          className="font-semibold text-cream underline underline-offset-4 decoration-cream/50 transition-colors hover:text-white hover:decoration-cream"
        >
          How it works →
        </a>
      </p>

      {/* 移动端：前半句 + "…" + chevron（提示可展开），点击展开余下文字与链接
          （13px→14px，2026-11-28 用户定调大） */}
      <div className="lg:hidden text-sm leading-relaxed text-cream/90 [text-shadow:0_1px_3px_rgba(0,0,0,0.4)]">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline"
        >
          {LEAD}
          {!open && <span aria-hidden="true"> …</span>}
          {open && <>{REST} </>}
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={`ml-1 inline-block align-baseline text-cream/70 transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        {open && (
          <a
            href={v2url('/pre-order/')}
            className="font-semibold text-cream underline underline-offset-4 decoration-cream/50"
          >
            How it works →
          </a>
        )}
      </div>
    </div>
  );
}
