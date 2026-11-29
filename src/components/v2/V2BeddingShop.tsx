'use client';

import { useMemo } from 'react';
import { MakimooProduct } from '@/data/products';
import { buildSetFamilies, classifySet, clusterSetFamilies, SetFamily } from '@/data/bedding-families';
import { fabricDisplayName } from '@/data/bedding-fabrics';
import GroupProductCard from '@/components/v2/GroupProductCard';
import V2PreOrderZone from '@/components/v2/V2PreOrderZone';
import V2CarouselRow from '@/components/v2/V2CarouselRow';
import V2WishCard from '@/components/v2/V2WishCard';
import { buildGroupCards, collapseProductsToGroupCards } from '@/lib/group-cards';
import { sortByWeight } from '@/lib/weights';
import { dedupeFamilyColors } from '@/lib/listing-dedupe';
import { BEDDING_MATERIAL_ORDER } from '@/data/subcategories';
import {
  sortDropCards,
  buildWishlistPicks,
  hasDropPreorderZone,
} from '@/lib/drop-cards';
import type { EditorialTile } from '@/data/editorial-tiles';

/**
 * Bedding 类目页选购视图（/products?cat=bedding）。
 * 2026-11-01 用户定：
 * - 取消按类型分区（原 Sheets & Duvet Sets / Sheet Sets / Duvet Covers 分区标题、
 *   面料位次排序、FOUR/DUVET 分区卡位对调全部废除），全部家族融合为单一网格；
 * - 排序 = 种子随机打乱（LCG，种子定死 → 每次构建顺序稳定；想换顺序改 SHUFFLE_SEED）；
 * - 种草图插卡已于 2026-11-26 用户定移除（原 4/8/4/8 节奏；数据保留 editorial-tiles.ts，
 *   其他类目网格仍在用）；
 * - 卡片标题 = 布料+产品类型单数（beddingCardTitle，2026-11-01 用户定）。
 * 2026-11-26 新增：网格上方挂预售专区（V2PreOrderZone，配置驱动）。
 * 2026-11-28 用户定（Drop 模式试点，仅 bedding；同日推广到全类目，逻辑抽 src/lib/drop-cards.ts）：
 * - 预售专区后新增 "Unlocking next" 心愿区（admin-wishlist 入池概念款，V2CarouselRow 横滑 V2WishCard）；
 * - 主网格三态排序：可售卡（现货/预售）保持现有权重/洗牌序在前，Concept 卡（无映射 0 价规划款）沉底，
 *   其中心愿入池款按 wanted 倒序排 Concept 区最前（只动本组件的卡片序列组装，不动 lib/weights）；
 * - 预售专区的发丝线 + "All Bedding" 小标题移到本组件（夹在推广区与主网格之间），
 *   无推广区时维持原状不渲染。
 * 旧分区版组件逻辑（含位次对调）已随本重写移除；如需回退看 git 历史。
 */

/** 洗牌种子（2026-11-01 首版） */
const SHUFFLE_SEED = 20261101;

/** 种子随机洗牌（LCG；同种子同序，构建期稳定） */
function seededShuffle<T>(list: T[], seed: number): T[] {
  const a = [...list];
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function V2BeddingShop({
  products,
}: {
  products: MakimooProduct[];
  // editorialTiles 保留在签名里仅作文档说明：2026-11-26 用户定 bedding 网格不再插
  // "Shop this look" 种草图卡（数据保留 editorial-tiles.ts，其他类目仍在用）
  editorialTiles?: EditorialTile[];
}) {
  // 家族聚合 + 未匹配家族规则的兜底产品（新增 bedding 产品若不符合 ASIN 前缀规律也不会消失）。
  // 注意：上游传入的是未去重全量列表（家族需要全尺寸 SKU 拼尺寸带），
  // 兜底区逐 SKU 出卡前必须先做同色去重，否则同款 3 个尺寸并排重复（2026-09 修复）
  const families = useMemo(() => buildSetFamilies(products), [products]);
  const unclassified = useMemo(
    () => dedupeFamilyColors(products.filter((p) => !classifySet(p.asin))),
    [products]
  );

  // 2026-11-01 用户定：全家族融合 + 种子随机打乱。
  // 注意（同日修复）：先按面料位次+权重排序、聚卡后再洗【卡片位置】——
  // 卡面代表色保持 Featured 口径（洗家族会让组卡代表色随机漂移，两张相似卡面相邻易被误认为变体拆卡）
  const cards = useMemo(() => {
    const rankOf = (f: SetFamily) => {
      const i = BEDDING_MATERIAL_ORDER.indexOf(f.materials[0] || '');
      return i === -1 ? 999 : i;
    };
    const reps = sortByWeight(families.map((f) => f.rep));
    const byRep = new Map(families.map((f) => [f.rep.id, f]));
    const ordered = reps.map((r) => byRep.get(r.id)!).filter(Boolean);
    ordered.sort((a, b) => rankOf(a) - rankOf(b));
    return seededShuffle(buildGroupCards(clusterSetFamilies(ordered)), SHUFFLE_SEED);
  }, [families]);

  // 2026-11-28 用户定：主网格三态排序——可售卡（现货或预售）保持洗牌序在前；
  // Concept 卡沉底，心愿入池款按 wanted 倒序排最前，未入池款保持洗牌序垫底。
  // 逻辑抽 src/lib/drop-cards.ts（同日推广全类目共用），行为不变
  const sortedCards = useMemo(() => sortDropCards(cards), [cards]);

  // "Unlocking next" 心愿区（2026-11-28 用户定）：选品/排序逻辑在 src/lib/drop-cards.ts；
  // name/fabric 沿用家族口径推导（色系名 Bedding Set + 布料展示名），由 resolveMeta 传入
  const wishlistPicks = useMemo(() => {
    const famByRepHandle = new Map(families.map((f) => [f.rep.handle, f] as const));
    return buildWishlistPicks(products, (product) => {
      const fam = famByRepHandle.get(product.handle);
      return {
        name: fam?.color ? `${fam.color} Bedding Set` : product.title,
        fabric: fam?.materials[0] ? fabricDisplayName(fam.materials[0]) : '',
      };
    });
  }, [products, families]);

  // 预售专区是否有卡（口径与 V2PreOrderZone 选品一致，见 src/lib/drop-cards.ts）——
  // 决定推广区与主网格之间是否渲染发丝线 + "All Bedding" 小标题（2026-11-28 由 V2PreOrderZone 移至此处）
  const hasPreorderZone = useMemo(() => hasDropPreorderZone(products), [products]);

  return (
    <div>
      {/* 预售专区（2026-11-26 用户定）：正常网格上方的推广条，配置驱动；与网格重复展示属预期（方案 A） */}
      <V2PreOrderZone products={products} />
      {/* "Unlocking next" 心愿区（2026-11-28 用户定，Drop 模式试点）：预售区之后、主网格之前；
          标题风格同 V2NextDrops；卡片规格与首页 Next Drops 一致
          （68vw 移动端 → lg:flex-1 lg:min-w-[440px]，同日用户定） */}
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
      {/* 推广区（预售/心愿）与主网格的区隔：发丝线 + All Bedding 小标题
          （2026-11-28 由 V2PreOrderZone 移至此处，夹在两个推广区与网格之间；无推广区时不渲染，维持原状） */}
      {(hasPreorderZone || wishlistPicks.length > 0) && (
        <>
          <div className="border-t border-warm-gray/70" />
          <h3 className="mt-4 mb-4 text-lg lg:text-2xl font-extrabold text-[#333]">All Bedding</h3>
        </>
      )}
      {/* 单一融合网格（2026-11-01 用户定，取代原类型分区）；
          卡片按色系家族聚合（buildGroupCards 一组一卡 + 色卡）；
          Duvet Covers（kind=duvet）卡图 1:1 折叠图不偏移，其余 3:4 图 cropBiasRight（沿用原分区版口径）。
          2026-11-26 用户定：网格内不再插 "Shop this look" 种草图卡（原 4/8/4/8 节奏废除）。
          2026-11-28 用户定：sortedCards = 可售卡在前（原洗牌序）、Concept 卡沉底（入池款按 wanted 倒序） */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 lg:gap-6">
        {sortedCards.map((c) => {
          const kind = classifySet(c.rep.asin);
          return (
            <GroupProductCard
              key={c.key}
              card={c}
              badges={c.materials?.[0] ? [fabricDisplayName(c.materials[0])] : []}
              compactText
              cropBiasRight={kind !== 'duvet' && !c.key.toLowerCase().startsWith('duvset')}
              anchorLeft={kind !== 'duvet' && c.key.toLowerCase().startsWith('duvset')}
            />
          );
        })}
      </div>
      {unclassified.length > 0 && (
        <>
          <h2 className="mt-10 lg:mt-14 mb-4 text-lg lg:text-2xl font-extrabold text-[#333]">More Bedding</h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 lg:gap-6">
            {collapseProductsToGroupCards(unclassified).map((c) => (
              <GroupProductCard key={c.key} card={c} tallImage cropBiasRight />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
