/**
 * Next Drops 心愿解锁数据（2026-11-27，/drop-home 试验页 + /next-drops 专区页共用）。
 * 演示版：wanted 本地写死；正式版第一期由 admin 发布时写入（与预售 claimed 同机制），
 * 第二期接 CF 后端真实计数 + Want it 邮箱收集。
 * 选品口径：未上架（无 Shopify 映射）的 in-house 设计，按 wanted 倒序。
 */

export interface WishItem {
  handle: string;
  name: string;
  fabric: string;
  wanted: number;
  goal: number;
}

// 2026-12-03 用户指令：bedding 除 Drop 01 四款外全隐藏，心愿池 10 条记录全部是非保留款——
// 只隐藏不删除：整体迁入下方 HIDDEN_NEXT_DROPS_WISHLIST（原样保留）。
// 2026-12-04 重填：admin-wishlist 心愿池（30 条可见）中 wanted 第 7-16 名——
// 前 6 名已由首页/drop-home 的 Top Wished 区展示（V2TopWished），本区承接其后 10 条，
// wanted/goal 与 admin-wishlist.json 同步（改数字两处都要改）。
export const NEXT_DROPS_WISHLIST: WishItem[] = [
  { handle: 'makimoo-queen-bedding-set-4-piece-linen-feel-sepia-toile-queen-mk-stoile4-sepia-queen', name: 'Sepia Toile Bedding Set', fabric: 'Linen Feel', wanted: 418, goal: 500 },
  { handle: 'long-staple-cotton-towel-oatmeal-40x70-mk-towel-lsc-oatmeal-40x70', name: 'Oatmeal Bath Towel', fabric: 'Long-Staple Cotton', wanted: 409, goal: 500 },
  { handle: 'makimoo-down-feather-bed-pillows-set-of-2-queen', name: 'Down Feather Pillows, Queen', fabric: 'Set of 2', wanted: 402, goal: 500 },
  { handle: 'makimoo-outdoor-chair-cushions-set-of-4-water-resistant-b0bcjrtf3x', name: 'Outdoor Chair Cushions, Set of 4', fabric: 'Water Resistant', wanted: 391, goal: 500 },
  { handle: 'makimoo-chunky-knit-throw-blanket-with-tassels-50-x-68-in-cream', name: 'Chunky Knit Throw, Cream', fabric: 'Knit', wanted: 377, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-cotton-seersucker-flax-queen-mk-flax4-flax-queen', name: 'Flax Bedding Set', fabric: 'Cotton Seersucker', wanted: 372, goal: 500 },
  { handle: 'long-staple-cotton-towel-sage-40x70-mk-towel-lsc-sage-40x70', name: 'Sage Bath Towel', fabric: 'Long-Staple Cotton', wanted: 361, goal: 500 },
  { handle: 'makimoo-microfiber-bed-pillows-set-of-2-queen', name: 'Microfiber Pillows, Queen', fabric: 'Set of 2', wanted: 355, goal: 500 },
  { handle: 'makimoo-outdoor-chair-cushions-set-of-2-tropical-palm-leaf-b0bcjv24jr', name: 'Palm Leaf Outdoor Cushions', fabric: 'Set of 2', wanted: 344, goal: 500 },
  { handle: 'makimoo-faux-rabbit-fur-throw-blanket-white-130x160', name: 'Faux Rabbit Fur Throw, White', fabric: 'Faux Fur', wanted: 332, goal: 500 },
];

/** 隐藏的心愿池记录（2026-12-03 下架批次原样留存，恢复时搬回 NEXT_DROPS_WISHLIST） */
export const HIDDEN_NEXT_DROPS_WISHLIST: WishItem[] = [
{ handle: 'makimoo-queen-bedding-set-4-piece-linen-feel-heart-tan-queen-mk-heart4-tan-queen', name: 'Tan Heart Bedding Set', fabric: 'Linen Feel', wanted: 327, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-haze-queen', name: 'Dusty Blue Jacquard Bedding Set', fabric: 'Cotton Percale', wanted: 289, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-linen-feel-butterfly-mocha-queen-mk-btfly4-mocha-queen', name: 'Mocha Butterfly Bedding Set', fabric: 'Linen Feel', wanted: 214, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-washed-cotton-jacquard-cream-queen', name: 'Cream Jacquard Bedding Set', fabric: 'Washed Cotton', wanted: 203, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-rose-queen', name: 'Dusty Pink Jacquard Bedding Set', fabric: 'Cotton Percale', wanted: 176, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-linen-feel-floral-grey-queen-mk-floral4-grey-queen', name: 'Grey Floral Bedding Set', fabric: 'Linen Feel', wanted: 158, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-stripe-petal-queen', name: 'Blush Pink Stripe Bedding Set', fabric: 'Cotton Percale', wanted: 141, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-linen-feel-print-blue-queen-mk-print4-blue-queen', name: 'Blue Print Bedding Set', fabric: 'Linen Feel', wanted: 96, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-cotton-percale-jacquard-patchwork-stone-queen', name: 'Stone Grey Patchwork Bedding Set', fabric: 'Cotton Percale', wanted: 88, goal: 500 },
  { handle: 'makimoo-queen-bedding-set-4-piece-washed-cotton-stripe-sage-queen', name: 'Sage Stripe Bedding Set', fabric: 'Washed Cotton', wanted: 67, goal: 500 },
];
