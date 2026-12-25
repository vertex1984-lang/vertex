'use client';

import { resolveUrl } from '@/lib/paths';
import { trackEvent } from '@/lib/gtag';

/**
 * DropHeroCta —— Drop 主主页阶段 CTA 条（4A 任务4，方案 5.1）。
 * client 微组件：点击埋 drop_hero_click（方案第 9 节事件）；纯链接，不涉购买。
 */
export default function DropHeroCta({ label, href }: { label: string; href: string }) {
  const hrefIsHash = href.startsWith('#');
  return (
    <div className="bg-charcoal py-3 text-center">
      <a
        href={hrefIsHash ? href : resolveUrl(href)}
        onClick={() => trackEvent('drop_hero_click', { drop_phase_cta: label })}
        className="text-xs font-semibold tracking-wide text-cream transition hover:text-brand"
      >
        {label}
      </a>
    </div>
  );
}
