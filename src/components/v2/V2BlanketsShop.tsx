'use client';

import { useMemo } from 'react';
import { MakimooProduct } from '@/data/products';
import { buildBlanketFamilies, blanketSectionOf, BLANKET_SECTIONS } from '@/data/blanket-families';
import GroupProductCard from '@/components/v2/GroupProductCard';
import V2PreOrderZone from '@/components/v2/V2PreOrderZone';
import V2CarouselRow from '@/components/v2/V2CarouselRow';
import V2WishCard from '@/components/v2/V2WishCard';
import { buildGroupCards } from '@/lib/group-cards';
import { sortByWeight } from '@/lib/weights';
import { sortDropCards, buildWishlistPicks, hasDropPreorderZone } from '@/lib/drop-cards';

/**
 * /products?cat=blankets 选购视图：
 * - 2026-09-27 用户定：家族卡网格（复用 BeddingSetCard：From 价 + 尺寸带，sizesSuffix="cm" 统一补单位）
 * - 2026-10-19 用户定：按 bedding/towels 页标准重构——按系列分区（分区注册表 BLANKET_SECTIONS，
 *   与页头 hero 快链同口径，见 V2BlanketsShop 的分区锚点 = section.key），
 *   卡面加标题下浅色颜色行（同 bedding/pillows/cushions/towels）；排序固定 Featured（权重序）
 * 无筛选条/排序下拉（blanketsMode 在 page.tsx 已豁免）；卡片不叠 badge（全站开关关闭中）。
 * blanketCardTitle 2026-10-21 抽入 @/data/blanket-families（familyCardDisplay 全站分派复用同一份）。
 * 2026-11-28 用户定（Drop 模式全类目推广，bedding 试点同款）：
 * - 分区前挂预售专区（V2PreOrderZone）+ "Unlocking next" 心愿区（逻辑共用 src/lib/drop-cards.ts）；
 * - 分区结构不动，三态排序在每个分区内部套用：可售卡保持权重序在前，
 *   Concept 卡沉到该区末尾（入池款 wanted 倒序排最前）；
 * - 推广区与分区之间渲染发丝线 + "All Blankets" 小标题（有推广区时才渲染）。
 */

export default function V2BlanketsShop({ products }: { products: MakimooProduct[] }) {
  const families = useMemo(() => buildBlanketFamilies(products), [products]);

  // 固定 Featured 序：按权重降序（与 V2BeddingShop 一致）
  const sorted = useMemo(() => {
    const reps = sortByWeight(families.map((f) => f.rep));
    const byRep = new Map(families.map((f) => [f.rep.id, f]));
    return reps.map((r) => byRep.get(r.id)!).filter(Boolean);
  }, [families]);

  // 按系列分区（无产品的分区不出；顺序 = BLANKET_SECTIONS 注册表）
  const sections = BLANKET_SECTIONS
    .map((def) => ({ def, list: sorted.filter((f) => blanketSectionOf(f) === def.key) }))
    .filter((s) => s.list.length > 0);

  // "Unlocking next" 心愿区选品（2026-11-28 用户定；入池款 ∩ 本类目产品，wanted 倒序）
  const wishlistPicks = useMemo(() => buildWishlistPicks(products), [products]);

  // 预售专区是否有卡（与 V2PreOrderZone 选品口径一致）——决定发丝线 + "All Blankets" 小标题是否渲染
  const hasPreorderZone = useMemo(() => hasDropPreorderZone(products), [products]);

  return (
    <div>
      {/* 预售专区 + 心愿区（2026-11-28 用户定，Drop 模式全类目推广，bedding 同款）；均无命中时零痕迹 */}
      <V2PreOrderZone products={products} />
      {wishlistPicks.length > 0 && (
        <div className="mb-10 lg:mb-14">
          <h2 className="text-xl lg:text-2xl font-extrabold tracking-tight text-charcoal">
            Unlocking next.{' '}
            <span className="block lg:inline mt-1 lg:mt-0 text-base lg:text-xl font-semibold text-brand">
              Wishlist a design — when it hits the goal, we make the batch.
            </span>
          </h2>
          <V2CarouselRow className="mt-5 flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 lg:gap-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {wishlistPicks.map(({ wish, product }) => (
              <div key={wish.handle} className="w-[68vw] shrink-0 snap-start lg:w-auto lg:flex-1 lg:min-w-[440px]">
                <V2WishCard wish={wish} product={product} />
              </div>
            ))}
          </V2CarouselRow>
        </div>
      )}
      {/* 推广区与分区网格的区隔：发丝线 + All Blankets 小标题（同 bedding 口径，无推广区时不渲染） */}
      {(hasPreorderZone || wishlistPicks.length > 0) && (
        <>
          <div className="border-t border-warm-gray/70" />
          <h3 className="mt-4 mb-4 text-lg lg:text-2xl font-extrabold text-[#333]">All Blankets</h3>
        </>
      )}
      {sections.map((s, i) => (
        <section
          key={s.def.key}
          id={s.def.key}
          className={`py-8 lg:py-12 scroll-mt-24 lg:scroll-mt-28 ${
            i === 0 ? 'pt-0' : 'border-t border-[#E8E2DA]'
          }`}
        >
          <div className="mb-5 lg:mb-8">
            <h2 className="text-lg lg:text-2xl font-extrabold text-charcoal">{s.def.label}</h2>
            {s.def.blurb && <p className="mt-1 text-xs lg:text-sm text-[#999]">{s.def.blurb}</p>}
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 lg:gap-6">
            {/* 2026-10-22 一组一卡：同组各色并卡，色卡展示全部颜色；
                卡面标题走 familyCardDisplay（blankets = blanketCardTitle，同口径）。
                2026-11-28 用户定：三态排序在分区内部套用（Concept 沉到该区末尾） */}
            {sortDropCards(buildGroupCards(s.list)).map((c) => (
              <GroupProductCard key={c.key} card={c} compactText />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
