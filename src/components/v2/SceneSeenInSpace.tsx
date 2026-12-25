import { resolveUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';
import { DROP_SOCIAL_ENABLED } from '@/data/drop-social';
import { getScenesFeaturingHandle } from '@/data/scene-registry';

/**
 * SeenInThisSpace —— PDP 官方场景入口（4A 任务5，方案 6.2D）。
 *
 * - 位置：购买主区之后（products/[handle]/page.tsx 在 ProductDetailUpgrade 之后渲染本组件）。
 * - 选品：含该商品热区的已发布官方场景；排序 = 当前 Drop 在前，其余按 addedAt 新→旧；
 *   最多展示 6 张（方案 10.1 首屏外内容不拖性能，卡片 lazy-load）。
 * - 卡片：封面 + Editorial 标识 + 标题 + Drop 归属（Current Drop / From a previous drop；
 *   存量场景 dropId 未标注 → 不显示归属标签，诚实不冒充）+ 场景详情入口。
 * - 开关：NEXT_PUBLIC_DROP_SOCIAL_ENABLED=1 才渲染；关闭 = 与历史 PDP 完全一致。
 * - 无匹配场景 → 不渲染整块（自然降级，不放假内容）。
 * - 服务端组件：scene-registry 依赖产品库，只能在服务端 import（AGENTS 站规）。
 */
export default function SceneSeenInSpace({ handle }: { handle: string }) {
  if (!DROP_SOCIAL_ENABLED) return null;
  const scenes = getScenesFeaturingHandle(handle);
  if (scenes.length === 0) return null;

  return (
    <section className="border-t border-warm-gray/60 bg-white py-10 lg:py-14">
      <div className="mx-auto max-w-[1400px] px-4 lg:px-10">
        <div className="mb-5">
          <p className="text-xs font-semibold tracking-[0.25em] uppercase text-brand">Official Inspiration</p>
          <h2 className="mt-2 text-xl lg:text-2xl font-extrabold tracking-tight text-charcoal">
            Seen in This Space
          </h2>
          <p className="mt-1 text-sm text-charcoal-light">
            Official Makimoo scenes styled with this piece.
          </p>
        </div>
        <div className="flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-4 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden lg:gap-6">
          {scenes.slice(0, 6).map((s) => (
            <a
              key={s.slug}
              href={v2url(`/scenes/${s.slug}/`)}
              className="group block w-[68vw] shrink-0 snap-start overflow-hidden rounded-2xl border border-warm-gray bg-white transition hover:border-brand/50 sm:w-[46vw] lg:w-[calc((100%-3rem)/4)]"
            >
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveUrl(s.heroImage)}
                  alt={s.heroAlt}
                  loading="lazy"
                  className="aspect-[3/4] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-charcoal">
                  Editorial
                </span>
              </div>
              <div className="p-3 lg:p-4">
                <h3 className="text-sm font-semibold text-charcoal group-hover:text-brand">{s.title}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {s.dropLabel && (
                    <span className="rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-medium text-charcoal-light">
                      {s.dropLabel}
                    </span>
                  )}
                  <span className="rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-medium text-charcoal-light">
                    {s.productCount} products
                  </span>
                </div>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
