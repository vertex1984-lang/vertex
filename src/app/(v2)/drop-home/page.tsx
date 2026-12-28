import type { Metadata } from 'next';
import V2HowItWorksBar from '@/components/v2/V2HowItWorksBar';
import V2DropLatest from '@/components/v2/V2DropLatest';
import V2NextDrops from '@/components/v2/V2NextDrops';
import NextDropTeaser from '@/components/v2/NextDropTeaser';
import V2Manifesto from '@/components/v2/V2Manifesto';
import V2MoodFeedDrop from '@/components/v2/V2MoodFeedDrop';
import V2InspirationRooms from '@/components/v2/V2InspirationRooms';
import CurrentDropHero from '@/components/v2/CurrentDropHero';
import DropInspirationRail from '@/components/v2/DropInspirationRail';
import RealHomesRail from '@/components/v2/RealHomesRail';
import SharedInspirationRail from '@/components/v2/SharedInspirationRail';
import V2HeroDrop from '@/components/v2/V2HeroDrop';
import { DROP_SOCIAL_ENABLED, getCurrentDropSocialConfig, type DropPhase } from '@/data/drop-social';
import { resolveUrl } from '@/lib/paths';

export const metadata: Metadata = {
  title: { absolute: 'Makimoo – Drop 01 · The First Collection (preview)' },
  description: 'Drop-mode homepage preview. Not linked from the live site.',
  robots: { index: false, follow: false },
};

/**
 * /drop-home —— Drop 模式首页试验副本（2026-11-27 用户定：做成副本，不动现主页）。
 *
 * 社交四期 4A（2026-12-25，方案 5.1/6.2A）：NEXT_PUBLIC_DROP_SOCIAL_ENABLED=1 时本页
 * 升级为 Drop 主主页编排——四种 Drop 状态（preview/preorder/ended/between）按方案 5.1
 * 调整模块顺序与主 CTA（状态由 drop-social.ts 注册表计算，不在组件写死）：
 *   preview  → Hero → 官方场景 → Top Wished → Shared Inspiration(4C)
 *   preorder → Hero → Shop This Drop → 官方场景 → Real Homes(4B) → Top Wished
 *   ended    → Hero(回顾 CTA) → Real Homes(4B) → 下一 Drop → Top Wished
 *   between  → Hero(承接 CTA) → Real Homes(4B) → 下一 Drop → Top Wished
 * 未开放的数据模块（Real Homes/Shared Inspiration/发布入口）在 4A 一律不渲染——
 * 不显示虚假内容（方案 6.2A）。Hero/流程条/Manifesto/MoodFeed/InspirationRooms
 * 为 Drop 叙事常驻件，各态保留。
 *
 * 开关关闭（默认）= 逐字节保持历史版本（下方 LegacyDropHome）。
 * 转正（替换现主页）留给店主拍板——本页 metadata 保持 noindex。
 */

function SocialDropHome() {
  const drop = getCurrentDropSocialConfig();
  const phase: DropPhase = drop?.phase ?? 'preorder';
  const showShop = phase === 'preorder';
  const showScenes = phase === 'preview' || phase === 'preorder';
  const showRealHomes = phase === 'preorder' || phase === 'ended' || phase === 'between';
  const showNextDropTeaser = (phase === 'ended' || phase === 'between') && Boolean(drop?.nextDropId);

  return (
    <>
      <div className="-mt-[48px] lg:-mt-[76px]">
        {/* Hero 文案按阶段取（方案 6.4 第 4 步）：截止徽章/"30% off" 仅 preorder */}
        <V2HeroDrop phase={phase} copy={drop?.copy} />
      </div>
      {/* 阶段主 CTA 条（方案 5.1，埋 drop_hero_click）——Hero 下方（验收 A4：原顶端位被吸顶页头遮挡） */}
      <CurrentDropHero phase={phase} />
      <V2HowItWorksBar />
      {/* Shop This Drop（预售期；Drop 01 在售批次，选品口径 V2DropLatest.DROP_REPRESENTATIVES） */}
      {showShop && <V2DropLatest />}
      {/* Inspiration for This Drop（featuredSceneIds 未配置 → 不渲染，不放假内容） */}
      {showScenes && <DropInspirationRail />}
      {/* Real Homes（4B 接数据；4A 接口与编排位已就位，恒不渲染） */}
      {showRealHomes && <RealHomesRail />}
      {/* 下一 Drop 承接（nextDropId 未配置 → 不渲染） */}
      {showNextDropTeaser && (
        <section className="bg-cream py-10 text-center">
          <p className="text-xs font-semibold tracking-[0.25em] uppercase text-brand">The next Drop</p>
          <h2 className="mt-2 text-xl lg:text-2xl font-extrabold text-charcoal">
            The next Drop is in preparation
          </h2>
          <p className="mx-auto mt-2 max-w-xl px-6 text-sm text-charcoal-light">
            We&apos;ll share the theme, scenes and wishlist soon — no dates to announce yet.
          </p>
          <a
            href={resolveUrl('/next-drops/')}
            className="mt-4 inline-block rounded-full border-2 border-brand px-6 py-2.5 text-sm font-semibold text-brand transition hover:bg-brand hover:text-cream"
          >
            Explore the next Drop
          </a>
        </section>
      )}
      {/* Top Wished / 心愿解锁（沿用原心愿逻辑；wanted 与图片点赞分离） */}
      <V2NextDrops />
      {/* Shared Inspiration / Inspire the Next Drop（4C 接数据；4A 接口已就位） */}
      <SharedInspirationRail />
      {/* 4C e2：Next Drop 模块底部（建议数/回复数/精选建议/Join the discussion；D-13 只在 ended/between） */}
      <NextDropTeaser phase={phase} />
      <V2Manifesto />
      <V2MoodFeedDrop />
      <V2InspirationRooms />
    </>
  );
}

/** 历史版本（开关关闭 = 逐字节保持本实现） */
function LegacyDropHome() {
  return (
    <>
      <link rel="preload" as="image" href={resolveUrl('/images/brand/hero-drop-mobile.webp')} media="(max-width: 1023px)" />
      <link rel="preload" as="image" href={resolveUrl('/images/brand/hero-drop-desktop.webp')} media="(min-width: 1024px)" />
      <div className="-mt-[48px] lg:-mt-[76px]">
        <V2HeroDrop />
      </div>
      {/* 紧贴 hero 的流程说明条（2026-11-28 用户定，仿 Parachute）；原 V2HowItWorks 卡片区
          内容重复，已撤下（组件保留在 V2HowItWorks.tsx，可恢复） */}
      <V2HowItWorksBar />
      <V2DropLatest />
      {/* Top Wished 区已移除（2026-12-04 用户定：与 Next Drops 内容同池重复，只保留 Next Drops，
          副标题改用 Top Wished 文案）；V2TopWished 现主页仍在用 */}
      <V2NextDrops />
      <V2Manifesto />
      <V2MoodFeedDrop />
      {/* BrandBanner（Inspiration 视频区）已撤下：视频素材移给 Manifesto 做背景（2026-11-28 用户定），
          组件保留在 V2BrandBanner.tsx 供现主页继续使用 */}
      <V2InspirationRooms />
    </>
  );
}

export default function DropHomePage() {
  // 4A 编排（方案 5.1/11.3）：开关开启 = 四态主主页；关闭 = 历史试验页（与现状完全一致，
  // 不含任何 4A 模块）
  if (DROP_SOCIAL_ENABLED) return <SocialDropHome />;
  return <LegacyDropHome />;
}
