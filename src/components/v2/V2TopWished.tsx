import { PRODUCTS_DATA, enrichProductsWithShopifyData } from '@/data/products';
import { buildWishlistPicks } from '@/lib/drop-cards';
import V2CarouselRow from '@/components/v2/V2CarouselRow';
import V2ProductCard from '@/components/v2/V2ProductCard';

/**
 * 首页「Top Wished」心愿榜区（2026-12-04 用户定）：Drop 01 首发预售区下方，
 * 展示 wanted 倒序前 6 的入池概念款；卡片与预售区同款压图卡（标题 + 心愿进度条 +
 * CONCEPT 角标 + No.1-6 榜单序号），口径同 bedding 页 Top Wished 区。
 * 入池数据 = admin-wishlist.json（运营后台发布；当前 6 条全部为 G 盘新品组）。
 */
export default function V2TopWished() {
  const enriched = enrichProductsWithShopifyData(PRODUCTS_DATA);
  const picks = buildWishlistPicks(enriched).slice(0, 6);
  if (picks.length === 0) return null; // 心愿池为空时零痕迹

  return (
    <section id="top-wished">
      <div className="w-full py-12 lg:py-16">
        {/* 标题口径同 bedding 页 Top Wished 区（2026-12-04 用户定） */}
        <div className="px-6 lg:px-10">
          <h2 className="text-2xl lg:text-[32px] font-extrabold tracking-tight text-charcoal">
            Top Wished.{' '}
            <span className="block lg:inline mt-1 lg:mt-0 text-lg lg:text-2xl font-semibold text-brand">
              The most wanted designs right now — wishlist your favorite to unlock its batch.
            </span>
          </h2>
        </div>
        {/* 卡片规格与首页 The Latest 区一致：移动端 68vw 横滑，桌面 flex-1 + min-w-[440px] */}
        <V2CarouselRow className="mt-8 flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-6 lg:scroll-px-10 pb-2 px-6 lg:gap-6 lg:px-10 lg:pb-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {picks.map(({ wish, product }, i) => (
            <div key={wish.handle} className="w-[68vw] shrink-0 snap-start lg:w-auto lg:flex-1 lg:min-w-[440px]">
              <V2ProductCard
                product={product}
                overlayInfo
                sizesLabel="Queen/King"
                scarcity={{ claimed: wish.wanted, total: wish.goal, noun: 'wanted', rank: i + 1 }}
              />
            </div>
          ))}
        </V2CarouselRow>
      </div>
    </section>
  );
}
