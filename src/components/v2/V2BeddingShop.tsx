'use client';

import { useMemo } from 'react';
import { MakimooProduct } from '@/data/products';
import { buildSetFamilies, classifySet, clusterSetFamilies, SetFamily } from '@/data/bedding-families';
import { fabricDisplayName } from '@/data/bedding-fabrics';
import GroupProductCard from '@/components/v2/GroupProductCard';
import V2PreOrderZone from '@/components/v2/V2PreOrderZone';
import V2CarouselRow from '@/components/v2/V2CarouselRow';
import V2ProductCard from '@/components/v2/V2ProductCard';
import { buildGroupCards, collapseProductsToGroupCards } from '@/lib/group-cards';
import { sortByWeight } from '@/lib/weights';
import { dedupeFamilyColors } from '@/lib/listing-dedupe';
import { BEDDING_MATERIAL_ORDER } from '@/data/subcategories';
import {
  wishOfCard,
  buildWishlistPicks,
  hasDropPreorderZone,
} from '@/lib/drop-cards';
import type { EditorialTile } from '@/data/editorial-tiles';

/**
 * Bedding 类目页选购视图（/products?cat=bedding）。
 * 2026-11-01 用户定：
 * - 取消按类型分区（原 Sheets & Duvet Sets / Sheet Sets / Duvet Covers 分区标题、
 *   面料位次排序、FOUR/DUVET 分区卡位对调全部废除），全部家族融合为单一网格；
 * - 种草图插卡已于 2026-11-26 用户定移除（原 4/8/4/8 节奏；数据保留 editorial-tiles.ts，
 *   其他类目网格仍在用）；
 * - 卡片标题 = 布料+产品类型单数（beddingCardTitle，2026-11-01 用户定）。
 * 2026-11-26 新增：网格上方挂预售专区（V2PreOrderZone，配置驱动）。
 * 2026-11-28 用户定（Drop 模式试点，仅 bedding；同日推广到全类目，逻辑抽 src/lib/drop-cards.ts）：
 * - 预售专区后新增心愿区（admin-wishlist 入池概念款，V2CarouselRow 横滑；原名 "Unlocking next"，
 *   2026-12-04 用户定改名 "Top Wished"）：
 *   2026-12-04 用户定：卡片改用 V2ProductCard overlayInfo 压图卡
 *   （与预售区同款：图上标题 + 心愿进度条 + CONCEPT 角标 + No.1-6 榜单序号，V2WishCard 在本组件停用，
 *   /next-drops、其他类目 Shop 组件仍在用，组件文件保留），展示全部 6 条入池款（wanted 倒序）；
 *   2026-12-08 用户定：心愿池候选扩为 45 家族后，心愿区固定展示 wanted 前 6（数值口径保持原 6 条最高）。
 * - 预售专区的发丝线 + 主网格小标题移到本组件（夹在推广区与主网格之间；原名 "All Bedding"，
 *   2026-12-04 改名 "Featured Products" 且网格收缩为 FEATURED_ASIN_PREFIXES 集合），
 *   无推广区时维持原状不渲染。
 * 2026-12-08 用户定：Featured 网格排序改「心愿数 wanted 倒序前 30 款」（候选池 45 家族，
 * 种子值补全见 scripts/feature-30-wishlist-seeds.js + admin-wishlist.json），
 * 取代 2026-11-01 洗牌序与 2026-11-28 三态排序在本组件的用法（sortDropCards 仍供其他类目）。
 * 旧分区版组件逻辑（含位次对调）已随本重写移除；如需回退看 git 历史。
 */

/**
 * Featured 区产品范围（2026-12-04 用户定）：12-03 隐藏批次全量恢复后，本页主网格
 * 改名 "Featured Products" 且只展示当前这批产品（Drop 01 四款 + SATEEN4 六组 +
 * 2026-12-03 G 盘 17 个新品组），恢复展示的老 bedding 产品不进本网格（去各自类型/面料 PLP）。
 * 预售区 4 款与心愿区 6 条全部在此集合内，过滤不影响两个推广区。
 * 2026-12-08 用户定：候选池扩为 45 家族（+布料图2 批次 18 组），网格展示改为
 * 心愿数 wanted 倒序前 30 款（种子值见 admin-wishlist.json，排序逻辑见下方 sortedCards）。
 */
const FEATURED_ASIN_PREFIXES = [
  'MK-SKROSE4-', 'MK-TOILE4-', 'MK-CHAMP4-', 'MK-CHERRY4-',
  'SATEEN4-',
  'MK-CMILK4-', 'MK-EUCAL4-', 'MK-LAVFG4-', 'MK-MISTG4-', 'MK-NUDEP4-', 'MK-SKYBL4-',
  'MK-CAMEL4-', 'MK-MOCHA4-', 'MK-FLAX4-',
  'MK-STOILE4-', 'MK-OTOILE4-',
  'MK-RSTRIPE4-', 'MK-TBLOOM4-', 'MK-SFLORAL4-', 'MK-USKETCH4-', 'MK-ISTRIPE4-', 'MK-SATFL4-',
  // 2026-12-06 布料图2 批次 18 组（2026-12-08 并入 Featured 候选池）
  'MK-MIDGY4-', 'MK-KHAKI4-', 'MK-LILAC4-', 'MK-LGREEN4-', 'MK-BLUSHP4-',
  'MK-PINGH4-', 'MK-CPLAID4-', 'MK-YNPLAID4-',
  'MK-JGREY4-', 'MK-JOLIV4-', 'MK-JGRN4-', 'MK-JYEL4-', 'MK-JVIO4-', 'MK-JROSE4-',
  'MK-JPINK4-', 'MK-JBLUG4-', 'MK-JAPRI4-', 'MK-JCAMEL4-',
];

export default function V2BeddingShop({
  products: allProducts,
}: {
  products: MakimooProduct[];
  // editorialTiles 保留在签名里仅作文档说明：2026-11-26 用户定 bedding 网格不再插
  // "Shop this look" 种草图卡（数据保留 editorial-tiles.ts，其他类目仍在用）
  editorialTiles?: EditorialTile[];
}) {
  // 2026-12-04 用户定：主网格（Featured Products）只展示 FEATURED_ASIN_PREFIXES 集合
  const products = useMemo(
    () => allProducts.filter((p) => FEATURED_ASIN_PREFIXES.some((pre) => p.asin.toUpperCase().startsWith(pre))),
    [allProducts]
  );
  // 家族聚合 + 未匹配家族规则的兜底产品（新增 bedding 产品若不符合 ASIN 前缀规律也不会消失）。
  // 注意：上游传入的是未去重全量列表（家族需要全尺寸 SKU 拼尺寸带），
  // 兜底区逐 SKU 出卡前必须先做同色去重，否则同款 3 个尺寸并排重复（2026-09 修复）
  const families = useMemo(() => buildSetFamilies(products), [products]);
  const unclassified = useMemo(
    () => dedupeFamilyColors(products.filter((p) => !classifySet(p.asin))),
    [products]
  );

  // 家族聚卡底序 = 面料位次 + 权重（原 2026-11-01 洗牌已于 2026-12-08 随 wanted 排序废除，
  // 底序只用于无种子值卡片的兜底次序）。卡面代表色保持 Featured 口径（不洗家族，
  // 避免两张相似卡面相邻被误认为变体拆卡）
  const cards = useMemo(() => {
    const rankOf = (f: SetFamily) => {
      const i = BEDDING_MATERIAL_ORDER.indexOf(f.materials[0] || '');
      return i === -1 ? 999 : i;
    };
    const reps = sortByWeight(families.map((f) => f.rep));
    const byRep = new Map(families.map((f) => [f.rep.id, f]));
    const ordered = reps.map((r) => byRep.get(r.id)!).filter(Boolean);
    ordered.sort((a, b) => rankOf(a) - rankOf(b));
    return buildGroupCards(clusterSetFamilies(ordered));
  }, [families]);

  // 2026-12-08 用户定：Featured 网格 = 心愿数 wanted 倒序前 30 款（取代 2026-11-28
  // 三态排序在本组件的用法；sortDropCards 仍供其他类目共用）。45 家族种子值全部在
  // admin-wishlist.json（scripts/feature-30-wishlist-seeds.js 补全），无条目兜底 -1 沉底
  // （如 SATEEN4-SAGE-SHEET 独立床笠，自然掉出前 30）
  const sortedCards = useMemo(() => {
    const wantedOf = (c: (typeof cards)[number]) => wishOfCard(c)?.wanted ?? -1;
    return [...cards].sort((a, b) => wantedOf(b) - wantedOf(a)).slice(0, 30);
  }, [cards]);

  // "Top Wished" 心愿区（2026-11-28 用户定，原名 "Unlocking next"，2026-12-04 改名）：选品/排序逻辑在 src/lib/drop-cards.ts；
  // name/fabric 沿用家族口径推导（色系名 Bedding Set + 布料展示名），由 resolveMeta 传入。
  // 2026-12-08 用户定：心愿池候选随 Featured 扩为 45 家族后，本区固定取 wanted 前 6
  // （既有 6 条种子 465-248 高于后续补的 245-169，位次与数值不变）
  const wishlistPicks = useMemo(() => {
    const famByRepHandle = new Map(families.map((f) => [f.rep.handle, f] as const));
    return buildWishlistPicks(products, (product) => {
      const fam = famByRepHandle.get(product.handle);
      return {
        name: fam?.color ? `${fam.color} Bedding Set` : product.title,
        fabric: fam?.materials[0] ? fabricDisplayName(fam.materials[0]) : '',
      };
    }).slice(0, 6);
  }, [products, families]);

  // 预售专区是否有卡（口径与 V2PreOrderZone 选品一致，见 src/lib/drop-cards.ts）——
  // 决定推广区与主网格之间是否渲染发丝线 + "All Bedding" 小标题（2026-11-28 由 V2PreOrderZone 移至此处）
  const hasPreorderZone = useMemo(() => hasDropPreorderZone(products), [products]);

  return (
    <div>
      {/* 预售专区（2026-11-26 用户定）：正常网格上方的推广条，配置驱动；与网格重复展示属预期（方案 A） */}
      <V2PreOrderZone products={products} />
      {/* "Top Wished" 心愿区（2026-11-28 用户定，Drop 模式试点；2026-12-04 改名，原 "Unlocking next"）：
          预售区之后、主网格之前；标题风格同 V2NextDrops；卡片规格与预售区一致
          （68vw 移动端 → lg:flex-1 lg:min-w-[440px]，同日用户定）。
          2026-12-04 用户定（方案 A）：标题改 "Top Wished."，wanted 倒序取前 6（2026-12-08 候选池扩为 45 家族后由"全部 6 条入池款"改为固定前 6，原 6 条数值/位次不变），
          卡片改用 V2ProductCard overlayInfo 压图卡（同预售卡属性：sizesLabel + 心愿进度条 scarcity，
          scarcity 带 rank（No.1-6 榜单序号）与 noun='wanted'；concept 款由 V2ProductCard 自动叠 CONCEPT 角标） */}
      {wishlistPicks.length > 0 && (
        // 2026-12-04 用户定：bedding 页三大区间距增大（mb-10 lg:mb-14 → mb-14 lg:mb-24）
        <div className="mb-14 lg:mb-24">
          {/* 2026-12-04 用户定：桌面端标题大两号（lg:text-2xl → lg:text-4xl），移动端与副标题不变 */}
          <h2 className="text-xl lg:text-4xl font-extrabold tracking-tight text-charcoal">
            Top Wished.{' '}
            <span className="block lg:inline mt-1 lg:mt-0 text-base lg:text-xl font-semibold text-brand">
              The most wanted designs right now — wishlist your favorite to unlock its batch.
            </span>
          </h2>
          {/* 2026-12-04 用户定：标题与卡片间距 mt-5 → mt-8，与首页 The Latest 区一致 */}
          <V2CarouselRow className="mt-8 flex gap-4 overflow-x-auto snap-x snap-mandatory pb-2 lg:gap-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {wishlistPicks.map(({ wish, product }, i) => (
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
      )}
      {/* 推广区（预售/心愿）与主网格之间的小标题（2026-11-28 由 V2PreOrderZone 移至此处；无推广区时不渲染）；
          2026-12-04 用户定：标题 "All Bedding" 改名 "Featured Products"，网格只展示 FEATURED_ASIN_PREFIXES 集合；
          同日用户定：去掉心愿区下方发丝线及其占位高度（h3 不再加上间距，区间隔由心愿区 mb-14 lg:mb-24 承担） */}
      {(hasPreorderZone || wishlistPicks.length > 0) && (
        <h3 className="mb-8 lg:mb-10 text-lg lg:text-4xl font-extrabold text-[#333]">Featured Products</h3>
      )}
      {/* 单一融合网格（2026-11-01 用户定，取代原类型分区）；
          卡片按色系家族聚合（buildGroupCards 一组一卡 + 色卡）；
          Duvet Covers（kind=duvet）卡图 1:1 折叠图不偏移，其余 3:4 图 cropBiasRight（沿用原分区版口径）。
          2026-11-26 用户定：网格内不再插 "Shop this look" 种草图卡（原 4/8/4/8 节奏废除）。
          2026-12-08 用户定：sortedCards = 心愿数 wanted 倒序前 30 款（取代 2026-11-28 三态排序在本组件的用法） */}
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
