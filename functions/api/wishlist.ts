/**
 * 心愿单云（P0 2026-12-15 整体退役 → 410 Gone）。
 * 旧契约以「调用方传 customerId + 共享 x-wishlist-token（随 JS 下发）」授权读写
 * wl:{customerId}：任何访客可伪造 customerId 读取/覆盖他人心愿单，违反 P0
 * 「买家身份只能来自 verified Shopify customerId」底线。保留 wl:* 旧数据不删；
 * buyer-scoped 云端心愿单在 P2 用 Shopify 会话身份重建后再评审迁移。
 * 本地收藏（localStorage makimoo-favorites）不受影响。
 */
import { corsJson, corsPreflight } from './_cors';

const RETIRED = {
  ok: false,
  error: 'Cloud wishlist has been retired. Favorites are stored on this device only.',
  code: 'RETIRED',
} as const;

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction = async () => corsJson(RETIRED, { status: 410 });

export const onRequestPost: PagesFunction = async () => corsJson(RETIRED, { status: 410 });
