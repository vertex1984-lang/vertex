'use client';

import { resolveUrl } from '@/lib/paths';
import { trackEvent } from '@/lib/gtag';

/**
 * DropHeroCta —— Drop 主主页阶段 CTA 条（4A 任务4，方案 5.1；验收 A4 修复后移到 Hero 下方）。
 * client 微组件：点击埋 drop_hero_click；只链到已存在的页面/本页锚点。
 */
export interface DropCtaLink {
  label: string;
  href: string;
  primary?: boolean;
}

export default function DropHeroCta({ links }: { links: DropCtaLink[] }) {
  return (
    <div className="bg-charcoal py-3 text-center">
      <div className="flex flex-wrap items-center justify-center gap-3">
        {links.map((l) => (
          <a
            key={l.label}
            href={l.href.startsWith('#') ? l.href : resolveUrl(l.href)}
            onClick={() => trackEvent('drop_hero_click', { drop_phase_cta: l.label })}
            className={`rounded-full px-5 py-2 text-xs font-semibold tracking-wide transition ${
              l.primary
                ? 'bg-brand text-cream hover:bg-brand-dark'
                : 'border border-cream/70 text-cream hover:bg-cream hover:text-charcoal'
            }`}
          >
            {l.label}
          </a>
        ))}
      </div>
    </div>
  );
}
