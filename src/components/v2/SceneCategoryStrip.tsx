'use client';

import { resolveUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';
import { DROP_SOCIAL_ENABLED } from '@/data/drop-social';
import { DROP_SCENE_STRIP } from '@/data/drop-scene-strip';

/**
 * SceneCategoryStrip —— 类目页当前 Drop 官方场景入口条（4A 任务5，方案 6.2E）。
 *
 * - 位置：/products 标题/筛选区之后、网格区之前（products/page.tsx 客户端页面内渲染）。
 * - 数据：构建期快照 drop-scene-strip.ts（scripts/build-drop-scene-strip.js 自动生成，
 *   数据源 = drop-social featuredSceneIds + scene-registry）。数据为空即整块不渲染（诚实降级）。
 * - 开关：NEXT_PUBLIC_DROP_SOCIAL_ENABLED=1 才渲染；关闭 = 与历史 PLP 完全一致。
 * - 商品卡 "Featured in [场景名]" 标签（方案 6.2E）同口径：数据为空即不渲染，
 *   运营标注场景↔Drop 归属后随数据自然生效。
 */
export default function SceneCategoryStrip() {
  if (!DROP_SOCIAL_ENABLED) return null;
  if (DROP_SCENE_STRIP.length === 0) return null;

  return (
    <section className="mb-8 border-y border-warm-gray/60 bg-white py-8" aria-label="Scenes from the current drop">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.25em] uppercase text-brand">Official Inspiration</p>
          <h2 className="mt-1.5 text-lg lg:text-xl font-extrabold tracking-tight text-charcoal">
            In the current Drop
          </h2>
        </div>
      </div>
      <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-4 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden lg:gap-6">
        {DROP_SCENE_STRIP.map((s) => (
          <a
            key={s.slug}
            href={v2url(`/scenes/${s.slug}/`)}
            className="group block w-[60vw] shrink-0 snap-start overflow-hidden rounded-2xl border border-warm-gray bg-white transition hover:border-brand/50 sm:w-[38vw] lg:w-[calc((100%-3rem)/4)]"
          >
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveUrl(s.heroImage)}
                alt={s.heroAlt}
                loading="lazy"
                className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-charcoal">
                Editorial
              </span>
            </div>
            <div className="p-3">
              <h3 className="text-sm font-semibold text-charcoal group-hover:text-brand">{s.title}</h3>
              <p className="mt-1 line-clamp-2 text-xs text-charcoal-light">{s.tagline}</p>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
