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
  visibleTowelFamilies,
  sortTowelFamilies,
} from '@/data/towel-families';

/**
 * /products?cat=towels 选购视图（2026-10-15 用户定：按 pillows/cushions 家族卡结构重建）：
 * - 复用 buildBlanketFamilies 按颜色成族；卡片标题/排序逻辑在 @/data/towel-families
 * - 按类型分区展示：towels(Bath Towels) / beach（Beach Towels）两区，
 *   注册表见 subcategories.ts，归位逻辑见 classifyTowel
 * - 2026-10-18 用户定：按 bedding 页结构重构——Type/Fabric 筛选 UI（下拉 + 移动端弹层）整块移除，
 *   类型导航由类目 hero 快链承担（V2TowelsCatHero → 页内锚点 #bath-towels / #beach-towels）；
 *   卡面加标题下浅色颜色行（同 bedding/pillows/cushions）
 * - 排序固定 Featured（权重序）
 * 2026-11-28 用户定（Drop 模式全类目推广，bedding 试点同款）：
 * - 分区前挂预售专区（V2PreOrderZone）+ "Unlocking next" 心愿区（逻辑共用 src/lib/drop-cards.ts）；
 * - 分区结构不动，三态排序在每个分区内部套用：可售卡保持权重序在前，
 *   Concept 卡沉到该区末尾（入池款 wanted 倒序排最前）；
 * - 推广区与分区之间渲染发丝线 + "All Towels" 小标题（有推广区时才渲染）。
 */
export default function V2TowelsShop({ products }: { products: MakimooProduct[] }) {
  const families = useMemo(() => visibleTowelFamilies(products), [products]);

  const sorted = useMemo(() => sortTowelFamilies(families), [families]);

  // 家族类型 = 代表品的二级分类（enrich 时 classifyTowel 已归位）
  const typeOf = (f: (typeof sorted)[number]) => f.rep.subcategory || '';

  // 有产品的类型才出分区（顺序按注册表：towels → beach）
  const sections = getSubcategoriesOf('towels')
    .map((s) => ({ def: s, list: sorted.filter((f) => typeOf(f) === s.key) }))
    .filter((s) => s.list.length > 0);

  // 分区锚点 id（hero 快链页内跳转用）：towels → bath-towels，beach → beach-towels
  const anchorOf = (key: string) => (key === 'towels' ? 'bath-towels' : `${key}-towels`);

  // "Unlocking next" 心愿区选品（2026-11-28 用户定；入池款 ∩ 本类目产品，wanted 倒序）
  const wishlistPicks = useMemo(() => buildWishlistPicks(products), [products]);

  // 预售专区是否有卡（与 V2PreOrderZone 选品口径一致）——决定发丝线 + "All Towels" 小标题是否渲染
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
      {/* 推广区与分区网格的区隔：发丝线 + All Towels 小标题（同 bedding 口径，无推广区时不渲染） */}
      {(hasPreorderZone || wishlistPicks.length > 0) && (
        <>
          <div className="border-t border-warm-gray/70" />
          <h3 className="mt-4 mb-4 text-lg lg:text-2xl font-extrabold text-[#333]">All Towels</h3>
        </>
      )}
      {sections.map((s, i) => (
        <section
          key={s.def.key}
          id={anchorOf(s.def.key)}
          className={`py-8 lg:py-12 scroll-mt-24 lg:scroll-mt-28 ${
            i === 0 ? 'pt-0' : 'border-t border-[#E8E2DA]'
          }`}
        >
          <h2 className="mb-5 lg:mb-8 text-lg lg:text-2xl font-extrabold text-charcoal">
            {s.def.label}
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 lg:gap-6">
            {/* 2026-10-22 一组一卡：同组同色并卡 + 色卡行（取代颜色文字行）；
                按二级分类拆卡的策略保留（家族 key 带 ::二级分类 后缀，组 key 同口径拆分）；
                卡面标题走 familyCardDisplay（towels = towelCardTitle，同口径）。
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
