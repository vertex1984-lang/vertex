/**
 * Drop 模式卡片共用逻辑（2026-11-28 用户定，bedding 试点同款，同日推广到全类目）：
 * 从 V2BeddingShop 抽出的三态排序 / 心愿判定 / 心愿区选品，各类目 Shop 组件共用，
 * 避免 6 份复制。行为与 bedding 定版完全一致（重构性质，bedding 改为引用本模块）。
 *
 * - sortDropCards：可售卡（现货/预售）保持入参顺序在前；Concept 卡沉底，
 *   其中 admin-wishlist 入池款按 wanted 倒序排 Concept 区最前，未入池款保持原序垫底。
 *   分区型类目在每个分区内部各自套用（不拆散分区结构）。
 * - buildWishlistPicks："Unlocking next" 心愿区选品 = admin-wishlist 入池款 ∩ 本类目产品，
 *   wanted 倒序（wishlistEntries 已排好）；name/fabric 默认取 next-drops 演示文案 / 产品标题，
 *   类目有家族口径时（bedding）由 resolveMeta 覆盖。
 * - hasDropPreorderZone：预售专区是否有卡，口径与 V2PreOrderZone 选品严格一致
 *   （DROP_REPRESENTATIVES ∩ 本类目产品 ∩ 预售配置），决定是否渲染发丝线 + "All {Category}" 小标题。
 */

import { preorderOf, mergedPreorderGroups } from '@/data/preorder';
import { wishlistEntries, wishlistOf, type WishEntry } from '@/data/wishlist';
import { NEXT_DROPS_WISHLIST, type WishItem } from '@/data/next-drops';
import { DROP_REPRESENTATIVES } from '@/components/v2/V2DropLatest';
import type { GroupCard } from '@/lib/group-cards';
import type { MakimooProduct } from '@/data/products';

/** 组卡的心愿条目（与 GroupProductCard 同口径：卡面 handle 优先，其次任一色成员 handle） */
export function wishOfCard(c: GroupCard): WishEntry | null {
  return wishlistOf(c.handle) ?? c.variants.map((sv) => wishlistOf(sv.handle)).find(Boolean) ?? null;
}

/** Concept 卡判定（与 GroupProductCard 一致：非预售且组内无一色 inStock） */
export function isConceptCard(c: GroupCard): boolean {
  return (
    !(preorderOf(c.handle) ?? c.variants.map((sv) => preorderOf(sv.handle)).find(Boolean)) &&
    !c.variants.some((sv) => sv.inStock)
  );
}

/** 三态排序（2026-11-28 用户定）：可售卡保持原序在前；Concept 卡沉底，
 *  入池款按 wanted 倒序排 Concept 区最前，未入池款保持原序垫底 */
export function sortDropCards(cards: GroupCard[]): GroupCard[] {
  const sellable = cards.filter((c) => !isConceptCard(c));
  const concepts = cards.filter(isConceptCard);
  const pooled = concepts
    .filter((c) => wishOfCard(c))
    .sort((a, b) => wishOfCard(b)!.wanted - wishOfCard(a)!.wanted);
  const pooledSet = new Set(pooled.map((c) => c.key));
  return [...sellable, ...pooled, ...concepts.filter((c) => !pooledSet.has(c.key))];
}

/** 心愿区一卡：心愿条目 + 命中产品 */
export interface WishlistPick {
  wish: WishItem;
  product: MakimooProduct;
}

/** "Unlocking next" 心愿区选品（2026-11-28 用户定）：admin-wishlist 入池款 ∩ 本类目产品，
 *  wanted 倒序（wishlistEntries 已排好）；name/fabric 优先沿用 next-drops 演示文案，
 *  其次 resolveMeta（类目家族口径，如 bedding 的色系名 + 布料展示名），兜底产品标题 */
export function buildWishlistPicks(
  products: MakimooProduct[],
  resolveMeta?: (product: MakimooProduct) => { name?: string; fabric?: string }
): WishlistPick[] {
  const byHandle = new Map(products.map((p) => [p.handle, p] as const));
  const ndByHandle = new Map(NEXT_DROPS_WISHLIST.map((w) => [w.handle, w] as const));
  return wishlistEntries()
    .map((entry) => {
      const product = byHandle.get(entry.handle);
      if (!product) return null;
      const nd = ndByHandle.get(entry.handle);
      const meta = resolveMeta?.(product) ?? {};
      const wish: WishItem = {
        handle: entry.handle,
        wanted: entry.wanted,
        goal: entry.goal,
        name: nd?.name ?? meta.name ?? product.title,
        fabric: nd?.fabric ?? meta.fabric ?? '',
      };
      return { wish, product };
    })
    .filter((x): x is WishlistPick => Boolean(x));
}

/** 预售专区是否有卡（与 V2PreOrderZone 选品口径严格一致：首页 Drop 01 同款 4 款代表
 *  ∩ 本类目产品 ∩ 预售配置）——决定推广区与主网格之间是否渲染发丝线 + "All {Category}" 小标题 */
export function hasDropPreorderZone(products: MakimooProduct[]): boolean {
  const handles = new Set(products.map((p) => p.handle));
  const groups = mergedPreorderGroups();
  return DROP_REPRESENTATIVES.some(
    (h) => handles.has(h) && groups.some((g) => g.repHandle === h)
  );
}
