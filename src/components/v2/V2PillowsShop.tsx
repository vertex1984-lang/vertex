'use client';

import { useMemo } from 'react';
import { MakimooProduct } from '@/data/products';
import GroupProductCard from '@/components/v2/GroupProductCard';
import V2PreOrderZone from '@/components/v2/V2PreOrderZone';
import V2CarouselRow from '@/components/v2/V2CarouselRow';
import V2WishCard from '@/components/v2/V2WishCard';
import { buildGroupCards } from '@/lib/group-cards';
import { sortFamiliesByWeight } from '@/lib/family-cards';
import { buildBlanketFamilies } from '@/data/blanket-families';
import { sortDropCards, buildWishlistPicks, hasDropPreorderZone } from '@/lib/drop-cards';
import {
  PILLOW_TYPES,
  PILLOW_MATERIALS,
  pillowTypeOf,
  pillowMaterialOf,
} from '@/data/pillows-taxonomy';

/**
 * Pillows 一级选购视图：
 * - 2026-10-16 用户定：按 bedding 类目页结构重建——Type/Filling 下拉筛选条（含移动端
 *   Filter 弹层）整体移除，页头改 Parachute 式 hero（见 V2PillowsCatHero），
 *   选购区固定按形态（Inserts / Cases / Neck）分区平铺
 * - 2026-10-22 用户定（一组一卡 + 色卡）：卡片改 GroupProductCard——同组各色并一张卡，
 *   色卡行展示全部颜色（取代颜色文字行/合并卡颜色拼接）；卡面标题走 familyCardDisplay
 *   （pillowCardTitle 同口径）；列表卡合并场景（b0-travel-memory 一族一卡）由组折叠天然覆盖
 * - badge 遵循全站统一规则：分区标题已表形态，叠填充材质标签（无填充信息不叠）
 * - 排序固定 Featured（权重序）
 * 2026-11-28 用户定（Drop 模式全类目推广，bedding 试点同款）：
 * - 分区前挂预售专区（V2PreOrderZone）+ "Unlocking next" 心愿区（逻辑共用 src/lib/drop-cards.ts）；
 * - 分区结构不动，三态排序在每个分区内部套用：可售卡保持权重序在前，
 *   Concept 卡沉到该区末尾（入池款 wanted 倒序排最前）；
 * - 推广区与分区之间渲染发丝线 + "All Pillows" 小标题（有推广区时才渲染）。
 */
export default function V2PillowsShop({ products }: { products: MakimooProduct[] }) {
  // 组卡：未去重列表成族（buildBlanketFamilies 需看到全部尺寸 SKU 才有正确 From 价）→
  // 权重序 → 按变体组并卡（同组各色 = 色卡变体）
  const cards = useMemo(
    () => buildGroupCards(sortFamiliesByWeight(buildBlanketFamilies(products))),
    [products]
  );

  // 分区标题已表形态；卡片叠填充材质标签（全站统一 badge 规则）
  const cardBadges = (c: (typeof cards)[number]): string[] => {
    const m = pillowMaterialOf(c.rep);
    const label = m ? PILLOW_MATERIALS.find((x) => x.key === m)?.label : '';
    return label ? [label] : [];
  };

  // 始终按形态分区（有产品的形态才出分区，顺序按注册表）；
  // 2026-11-28 用户定：三态排序在每个分区内部套用（Concept 沉到该区末尾，不拆散分区）
  const sections = PILLOW_TYPES.map((t) => ({
    taxon: t,
    list: sortDropCards(cards.filter((c) => pillowTypeOf(c.rep) === t.key)),
  })).filter((s) => s.list.length > 0);

  // "Unlocking next" 心愿区选品（入池款 ∩ 本类目产品，wanted 倒序）
  const wishlistPicks = useMemo(() => buildWishlistPicks(products), [products]);

  // 预售专区是否有卡（与 V2PreOrderZone 选品口径一致）——决定发丝线 + "All Pillows" 小标题是否渲染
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
      {/* 推广区与分区网格的区隔：发丝线 + All Pillows 小标题（同 bedding 口径，无推广区时不渲染） */}
      {(hasPreorderZone || wishlistPicks.length > 0) && (
        <>
          <div className="border-t border-warm-gray/70" />
          <h3 className="mt-4 mb-4 text-lg lg:text-2xl font-extrabold text-[#333]">All Pillows</h3>
        </>
      )}
      {sections.map((s, i) => (
        <section
          key={s.taxon.key}
          className={`py-8 lg:py-12 ${i === 0 ? 'pt-0' : 'border-t border-[#E8E2DA]'}`}
        >
          <h2 className="mb-5 lg:mb-8 text-lg lg:text-2xl font-extrabold text-charcoal">
            {s.taxon.label}
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 lg:gap-6">
            {s.list.map((c) => (
              <GroupProductCard
                key={c.key}
                card={c}
                badges={cardBadges(c)}
                paddedWhiteBg={!!c.rep.imageWhiteBg?.[0]}
                compactText
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
