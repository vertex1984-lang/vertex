/**
 * Concept 心愿解锁数据（2026-11-28 用户定，Drop 模式 bedding 类目页试点，同日推广到全类目）。
 *
 * 数据来源：src/data/admin-wishlist.json（一期 = 运营后台发布时写入的静态 JSON，
 * 机制同预售 admin-preorder.json；二期接 CF 后端真实心愿计数 + Want it 邮箱收集）。
 * 兼容两种加载环境：Next/webpack（JSON 有 default 导出）与 build 脚本 CJS 直载（module.exports 即 JSON 本体）。
 *
 * 选品口径（2026-11-29 用户定，纯 Drop + 心愿池改版）：心愿池首发 30 款——
 * Bedding/Pillows/Cushions/Towels/Blankets 每类目各 6 款，只放自主设计/定制款
 * （原"无 Shopify 映射不可售款入池"口径放宽为在售定制款也可入池，心愿池语义 = 定制批次候选）；
 * Mats/Decor 类目砍掉，原入池款一并移除。wanted 为种子演示值（200-470 参差分布），
 * 攒满 goal（默认 defaultGoal，单项可覆盖）即开 made-to-order 批次。
 * 与 src/data/next-drops.ts（/drop-home、/next-drops 专区页的 10 款演示）同口径种子，
 * 两处各自独立维护；正式版统一由 admin 发布写入本 JSON。
 */

export interface WishEntry {
  /** 站内 handle（/products/{handle}/，PLP 组卡/心愿区匹配用） */
  handle: string;
  /** 已攒心愿数（演示种子值；二期为 CF 后端真实计数） */
  wanted: number;
  /** 解锁量产的目标心愿数（单项可覆盖 defaultGoal） */
  goal: number;
}

import * as adminWishlistNs from './admin-wishlist.json';

type AdminWishlistFile = {
  _note?: string;
  defaultGoal?: number;
  items?: { handle: string; wanted: number; goal?: number }[];
};

// Next/webpack 下 JSON 有 default 导出；build 脚本 CJS 直载时 namespace 即 JSON 本体
const adminWishlistFile: AdminWishlistFile =
  (adminWishlistNs as unknown as { default?: AdminWishlistFile }).default ??
  (adminWishlistNs as unknown as AdminWishlistFile);

const DEFAULT_GOAL = adminWishlistFile.defaultGoal ?? 500;

export const WISHLIST_ENTRIES: WishEntry[] = (adminWishlistFile.items ?? []).map((it) => ({
  handle: it.handle,
  wanted: it.wanted,
  goal: it.goal ?? DEFAULT_GOAL,
}));

const BY_HANDLE = new Map<string, WishEntry>();
for (const e of WISHLIST_ENTRIES) {
  BY_HANDLE.set(e.handle, e);
}

/** 按站内 handle 查心愿条目：入池款返回 {wanted, goal}，未入池返回 null */
export function wishlistOf(handle: string | undefined): WishEntry | null {
  return handle ? BY_HANDLE.get(handle) ?? null : null;
}

/** 全部心愿条目（wanted 倒序，心愿区横滑行 / Concept 卡排序用） */
export function wishlistEntries(): WishEntry[] {
  return [...WISHLIST_ENTRIES].sort((a, b) => b.wanted - a.wanted);
}
