import type { Metadata } from 'next';
import Reveal from '@/components/Reveal';
import StorySplit from '@/components/v2/StorySplit';
import { resolveUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';

export const metadata: Metadata = {
  title: 'Our Craft',
  description:
    'Every Makimoo piece begins on our design table — patterns sketched and strike-off printed, fabrics picked by hand for feel and weave, colors tested to last.',
};

/**
 * Our Craft 品牌页（2026-11-30 新建）：从 drop-home 的 V2Manifesto「Discover More」进入。
 * 素材全部为用户实拍（scripts/staging/craft-raw/ → scripts/build-craft-images.js 生成），
 * 保留毛边/工作台痕迹；选料两张的手写字与人脚已由 AI 清理（2026-11-30 用户定）。
 * 叙事线：设计打样（印花 strike-off 瀑布流）→ 选料（色卡/纯色样/双层纱）→ 做工（提花+刺绣特写）。
 * 2026-12-01：新增双层纱素材——2 张印花打样并入画廊（11 张），6 色样条新增 Fabric Spotlight 段。
 */
const PRINTS = [
  { src: '/images/craft/craft-print-01.webp', alt: 'Strike-off of a watercolor floral bouquet print on slub cotton', caption: 'Watercolor Bouquet — color strike-off', orient: 'port' },
  { src: '/images/craft/craft-print-02.webp', alt: 'Line-work proof of a hand-sketched rose print', caption: 'Rose Sketch — line-work proof', orient: 'port' },
  { src: '/images/craft/craft-print-03.webp', alt: 'Tonal strike-off of a vintage bloom print in warm beige', caption: 'Vintage Bloom — tonal strike-off', orient: 'port' },
  { src: '/images/craft/craft-print-04.webp', alt: 'Butterfly and scroll floral print, gold colorway', caption: 'Butterfly Scroll — gold colorway', orient: 'land' },
  { src: '/images/craft/craft-print-05.webp', alt: 'Butterfly and scroll floral print, crimson colorway', caption: 'Butterfly Scroll — crimson colorway', orient: 'port' },
  { src: '/images/craft/craft-print-06.webp', alt: 'Cherry sprig line print, red colorway', caption: 'Cherry Sprig — red colorway', orient: 'port' },
  { src: '/images/craft/craft-print-07.webp', alt: 'Layout proof of a stripe and floral border print', caption: 'Stripe & Floral Border — layout proof', orient: 'land' },
  { src: '/images/craft/craft-print-08.webp', alt: 'Botanical study print with lilies and ferns, sepia colorway', caption: 'Botanical Study — sepia colorway', orient: 'port' },
  { src: '/images/craft/craft-print-09.webp', alt: 'Cherry sprig line print, ink colorway', caption: 'Cherry Sprig — ink colorway', orient: 'land' },
  { src: '/images/craft/craft-print-gauze-leaf.webp', alt: 'Leaf vine print strike-off on crinkled double gauze', caption: 'Leaf Vine — strike-off on double gauze', orient: 'land' },
  { src: '/images/craft/craft-print-gauze-rose.webp', alt: 'Rose print strike-off on brown double gauze', caption: 'Rose Print — strike-off on double gauze', orient: 'land' },
];

/** 单张印花卡：布样名在图下方（2026-12-01 用户定，曾试底部暗滤镜白字后移除，移动端横滑与桌面瀑布流共用） */
function PrintCard({ p, className }: { p: (typeof PRINTS)[number]; className?: string }) {
  return (
    <figure className={className}>
      <div className="rounded-2xl overflow-hidden bg-white border border-warm-gray">
        <img src={resolveUrl(p.src)} alt={p.alt} loading="lazy" className="w-full h-auto block" />
      </div>
      <figcaption className="mt-2 text-[11px] lg:text-xs text-charcoal-light text-center">
        {p.caption}
      </figcaption>
    </figure>
  );
}

export default function OurCraftPage() {
  return (
    <>
      {/* Hero：负 margin 大图页头，整幅印花面料工作台实拍。桌面横幅 / 移动竖幅双图按断点切换。
          2026-12-01 修：负 margin 从 52/88 改为 48/76——现行页头实高：移动 py-1.5(12)+图标 w-9/h-9(36)=48px、
          桌面 py-4(32)+图标 lg:w-11/h-11(44)=76px（图标按钮才是最高项，不是 logo h-7/h-10）。
          旧值 52/88 是 logo h-14 时代遗留，多上移会盖住信任条底部（"信任条变窄"的真正原因）；
          第一次改 40/72 按 logo 高度算少拉了 8/4px 留缝，再按图标实测值修正。
          /about/ 同值未改，仅本页修正（用户定只改本页）。/our-craft 已加入 V2Header transparentStart 白名单 */}
      <section className="relative h-[440px] sm:h-[520px] lg:h-[600px] overflow-hidden -mt-[48px] lg:-mt-[76px]">
        <img
          src={resolveUrl('/images/craft/craft-hero-desktop.webp')}
          alt="A full length of Makimoo floral print fabric laid out on the workroom table"
          className="absolute inset-0 w-full h-full object-cover hidden sm:block"
        />
        <img
          src={resolveUrl('/images/craft/craft-hero-mobile.webp')}
          alt="A full length of Makimoo floral print fabric laid out on the workroom table"
          className="absolute inset-0 w-full h-full object-cover sm:hidden"
        />
        <div className="absolute inset-0 bg-charcoal/50" />
        {/* 2026-12-01 用户定：副标段落先删后恢复（同日），标题组保持上下居中（无 pt-16） */}
        <div className="relative h-full flex flex-col items-center justify-center text-center px-6">
          <p className="text-xs sm:text-sm font-semibold tracking-[0.3em] uppercase text-cream/80 mb-3">
            Our Craft
          </p>
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-cream mb-4 drop-shadow-lg">
            Premium Fabrics. Finely Crafted.
          </h1>
          <p className="text-base sm:text-lg text-cream/90 max-w-2xl">
            From sketch to finished piece, felt by hand before it reaches your home.
          </p>
        </div>
      </section>

      {/* From Sketch to Strike-Off：印花打样墙（11 张实拍 strike-off）。
          2026-12-01 用户定：移动端改为竖版组+横版组两行横滑，桌面保持瀑布流；容器对齐 Drop 01 区
          （w-full + px-6 lg:px-10，全宽打满、两侧留白边距），自然比例不裁印花；
          布样名在图下方（PrintCard 共用）；移动端标题组左对齐（桌面仍居中） */}
      <section className="bg-off-white py-16 lg:py-24">
        <div className="w-full px-6 lg:px-10">
          <Reveal>
            {/* 2026-12-01 用户定：全端左对齐（桌面不再居中）；原本整段文字在桌面端恢复展示
                （移动端同一文案拆成两句放在两行横滑图下方，避免重复故 hidden sm:block） */}
            <div className="text-left mb-10 lg:mb-14 max-w-2xl">
              <p className="text-xs lg:text-sm font-semibold tracking-[0.25em] uppercase text-brand mb-3">
                From Sketch to Strike-Off
              </p>
              {/* 2026-12-01 用户定：移动端字号对齐 StorySplit 标题（text-2xl），桌面 lg:text-4xl 不变 */}
              <h2 className="text-2xl lg:text-4xl font-extrabold tracking-tight text-charcoal">
                Every Pattern Starts in Our Studio
              </h2>
              <p className="hidden sm:block mt-4 text-base text-charcoal-light leading-relaxed">
                Each motif is drawn, printed on real cloth, and held up to the light — then adjusted and printed again until the color and line feel right. These are actual strike-offs from our design table.
              </p>
            </div>
          </Reveal>
          {/* 2026-12-01 用户定：移动端两组横滑——竖版 6 张一行、横版 5 张一行；卡片收回容器内
              （去掉 -mx-6 出血，左右留缝、左缘与标题对齐）；两行下方各放一句拆开的原文，桌面保持瀑布流 */}
          <div className="sm:hidden">
            <div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
              {PRINTS.filter((p) => p.orient === 'port').map((p) => (
                <PrintCard key={p.src} p={p} className="w-[62vw] shrink-0 snap-start" />
              ))}
            </div>
            <p className="mt-2 mb-6 text-sm text-charcoal-light leading-relaxed">
              Each motif is drawn, printed on real cloth, and held up to the light — then adjusted and printed again until the color and line feel right
            </p>
            <div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
              {PRINTS.filter((p) => p.orient === 'land').map((p) => (
                <PrintCard key={p.src} p={p} className="w-[82vw] shrink-0 snap-start" />
              ))}
            </div>
            <p className="mt-2 text-sm text-charcoal-light leading-relaxed">
              These are actual strike-offs from our design table.
            </p>
          </div>
          <div className="hidden sm:block columns-3 lg:columns-4 gap-4 lg:gap-6">
            {PRINTS.map((p, i) => (
              <Reveal key={p.src} delay={(i % 4) * 60} className="mb-4 lg:mb-6 break-inside-avoid">
                <PrintCard p={p} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Choosing the Cloth：色织提花色卡条实拍（手写色号已 AI 清理，2026-11-30 用户定） */}
      <StorySplit
        eyebrow="Choosing the Cloth"
        title="Selected by Hand, Not by Catalog"
        body="We compare every candidate fabric in person — weight, weave, and the way it drapes over a hand. Only cloth that feels as good as it looks makes it into a Makimoo collection."
        ctaLabel="Explore Our Fabrics"
        ctaHref="/fabric-guide/"
        image="/images/craft/craft-swatch-colors.webp"
        imageAlt="Jacquard fabric color strips compared side by side at the mill"
        tone="cream"
      />

      {/* Colors You Can Live With：纯色样横排实拍（手写字与人脚已 AI 清理，仅保留桌面范围） */}
      <StorySplit
        eyebrow="Color, Tested to Last"
        title="Colors You Can Live With"
        body="Every colorway is checked in daylight and after washing before it is approved. Soft, livable tones — and they stay that way, season after season."
        ctaLabel="Shop the Collection"
        ctaHref="/categories/"
        image="/images/craft/craft-swatch-solids.webp"
        imageAlt="A row of pastel solid fabric swatches laid out on the work table"
        reverse
        tone="off-white"
      />

      {/* Finely Crafted：提花+刺绣花边特写；文案与 about 页 Quality Promise 口径对齐。
          2026-12-01 用户定：去掉 reverse（图回左侧）——上方 Color 区图在右侧，两图同侧相邻不要 */}
      <StorySplit
        eyebrow="Finely Crafted"
        title="Checked Piece by Piece"
        body="Jacquard weaves, embroidered borders, reinforced seams — every weave, stitch and finish is inspected piece by piece before it leaves our workshop, backed by a 30-day worry-free return policy."
        ctaLabel="Read Our Story"
        ctaHref="/about/"
        image="/images/craft/craft-detail-jacquard.webp"
        imageAlt="Close-up of a light grey jacquard swatch beside an embroidered floral border"
        tone="off-white"
      />

      {/* 收尾 CTA（沿用 about 页双按钮样式） */}
      <section className="bg-off-white py-16 lg:py-24">
        <Reveal>
          <div className="max-w-[1400px] mx-auto px-6 lg:px-10 text-center">
            <h2 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-charcoal mb-4">
              Feel the Difference
            </h2>
            <p className="text-charcoal-light max-w-xl mx-auto mb-8">
              From our design table to your home — explore the fabrics behind every Makimoo piece.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <a
                href={v2url('/fabric-guide/')}
                className="inline-block px-8 py-3.5 bg-brand text-cream text-sm font-semibold rounded-full transition hover:bg-brand-dark"
              >
                Explore Our Fabrics
              </a>
              <a
                href={v2url('/categories/')}
                className="inline-block px-8 py-3.5 text-brand text-sm font-semibold rounded-full border-2 border-brand transition hover:bg-brand hover:text-cream"
              >
                Shop All Products
              </a>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
