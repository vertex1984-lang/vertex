import { v2url } from '@/lib/v2paths';
import { getCurrentDropFeaturedScenes } from '@/data/scene-registry';

/**
 * DropInspirationRail —— Drop 主主页官方场景区（4A 任务4，方案 6.2A "Inspiration for This Drop"）。
 * 服务端组件（数据层依赖产品库，不进客户端 bundle）。
 * featuredSceneIds 未配置 → 整块不渲染（自然降级，不放假内容）。
 */
export default function DropInspirationRail() {
  const scenes = getCurrentDropFeaturedScenes();
  if (scenes.length === 0) return null;

  return (
    <section className="bg-off-white py-12 lg:py-16">
      <div className="px-6 lg:px-10">
        <p className="text-xs font-semibold tracking-[0.25em] uppercase text-brand">Inspiration for This Drop</p>
        <h2 className="mt-2 text-2xl lg:text-[32px] font-extrabold tracking-tight text-charcoal">
          Official scenes styled with this Drop
        </h2>
      </div>
      <div className="mt-8 flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-6 pb-2 px-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden lg:gap-6 lg:px-10">
        {scenes.map((s) => (
          <a
            key={s.slug}
            href={v2url(`/scenes/${s.slug}/`)}
            className="group block w-[68vw] shrink-0 snap-start overflow-hidden rounded-2xl border border-warm-gray bg-white transition hover:border-brand/50 sm:w-[46vw] lg:w-[calc((100%-3rem)/4)]"
          >
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.heroImage}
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
              <p className="mt-1 line-clamp-2 text-xs text-charcoal-light">{s.tagline}</p>
              <p className="mt-2 text-[11px] text-charcoal-light">{s.productCount} products · Shop this look</p>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
