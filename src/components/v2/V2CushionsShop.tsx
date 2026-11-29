'use client';

import { useMemo } from 'react';
import { MakimooProduct } from '@/data/products';
import GroupProductCard from '@/components/v2/GroupProductCard';
import V2PreOrderZone from '@/components/v2/V2PreOrderZone';
import V2CarouselRow from '@/components/v2/V2CarouselRow';
import V2WishCard from '@/components/v2/V2WishCard';
import { buildGroupCards } from '@/lib/group-cards';
import { getSubcategoriesOf } from '@/data/subcategories';
import { sortDropCards, buildWishlistPicks, hasDropPreorderZone } from '@/lib/drop-cards';
import {
  visibleCushionFamilies,
  sortCushionFamilies,
} from '@/data/cushion-families';

/**
 * /products?cat=cushions 选购视图：
 * - 2026-10-09 用户定：按 pillows/bedding 的家族卡结构改造（复用 buildBlanketFamilies 按颜色成族）；
 *   卡片标题/Set of 4 隐藏/变体聚拢排序逻辑抽在 @/data/cushion-families（与 /cushions/[slug]/ 二级页共用）；
 *   compactText 与 pillows/bedding 卡片字体一致
 * - 2026-10-23 用户定：取消 corduroy/solids/prints 风格 3 区，全部并入 Outdoor Cushions 单分区（见 classifyCushion）
 * - 2026-10-18 用户定：筛选 UI 整块移除（粘性 Style 下拉 / 移动端 Filter 按钮 + 底部弹层 / URL sub 过滤）——
 *   分类导航由类目 hero 快链承担（见 V2CushionsCatHero → /cushions/[slug]/ 二级页）
 * - 排序固定 Featured（权重序）
 * 2026-11-28 用户定（Drop 模式全类目推广，bedding 试点同款）：
 * - 分区前挂预售专区（V2PreOrderZone）+ "Unlocking next" 心愿区（逻辑共用 src/lib/drop-cards.ts）；
 * - 分区结构不动，三态排序在每个分区内部套用：可售卡保持权重序在前，
 *   Concept 卡沉到该区末尾（入池款 wanted 倒序排最前）；
 * - 推广区与分区之间渲染发丝线 + "All Cushions" 小标题（有推广区时才渲染）。
 */
export default function V2CushionsShop({ products }: { products: MakimooProduct[] }) {
  const families = useMemo(() => visibleCushionFamilies(products), [products]);

  const sorted = useMemo(() => sortCushionFamilies(families), [families]);

  // 家族风格 = 代表品的二级分类（enrich 时 classifyCushion 已按变体组归位）
  const styleOf = (f: (typeof sorted)[number]) => f.rep.subcategory || '';

  // 有产品的分类才出分区（2026-10-23 起单分区 Outdoor Cushions）
  const sections = getSubcategoriesOf('cushions')
    .map((s) => ({ def: s, list: sorted.filter((f) => styleOf(f) === s.key) }))
    .filter((s) => s.list.length > 0);

  // "Unlocking next" 心愿区选品（2026-11-28 用户定；入池款 ∩ 本类目产品，wanted 倒序）
  const wishlistPicks = useMemo(() => buildWishlistPicks(products), [products]);

  // 预售专区是否有卡（与 V2PreOrderZone 选品口径一致）——决定发丝线 + "All Cushions" 小标题是否渲染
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
      {/* 推广区与分区网格的区隔：发丝线 + All Cushions 小标题（同 bedding 口径，无推广区时不渲染） */}
      {(hasPreorderZone || wishlistPicks.length > 0) && (
        <>
          <div className="border-t border-warm-gray/70" />
          <h3 className="mt-4 mb-4 text-lg lg:text-2xl font-extrabold text-[#333]">All Cushions</h3>
        </>
      )}
      {sections.map((s, i) => (
        <section
          key={s.def.key}
          className={`py-8 lg:py-12 ${i === 0 ? 'pt-0' : 'border-t border-[#E8E2DA]'}`}
        >
          <h2 className="mb-5 lg:mb-8 text-lg lg:text-2xl font-extrabold text-charcoal">
            {s.def.label}
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 lg:gap-6">
            {/* 2026-10-22 一组一卡：同组各色并卡 + 色卡行；Set of 4 隐藏策略保留
                （visibleCushionFamilies 上游剔除）；卡面标题走 familyCardDisplay（cushionCardTitle 同口径）。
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
