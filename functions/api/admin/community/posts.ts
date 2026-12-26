/**
 * GET /api/admin/community/posts —— Community 管理列表（4B 步骤 c，方案 7.5）。
 * 鉴权与 /api/admin/* 完全一致（_buyer.ts adminAuthorized：ADMIN_API_SECRET 常量时间比较，
 * 或 LOCAL_ADMIN_TEST_ENABLED + loopback 本地测试）。筛选：?status=...&drop_id=...
 *（deleted 不列出；pending 优先，其余按时间倒序）。每帖附图片（全状态）与商品关联，
 * 供待审队列大图预览 / 原创确认 / 订单核验结果 / 商品与 Drop 关联检查。
 * VPS Admin 界面另派（lead 裁决）；本端点供审核闭环与验收。
 */
import { corsJson, corsPreflight } from '../../_cors';
import { adminAuthorized, type BuyerApiEnv } from '../../_buyer';
import type { CommunityEnv } from '../../community/_http';
import {
  STATUS_DISPLAY,
  listImagesForPost,
  listPostsForAdmin,
  listProductsForPost,
} from '../../community/_community-d1';
import { publicAuthor } from '../../social/_comments-d1';

interface Env extends BuyerApiEnv, CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  try {
    const url = new URL(request.url);
    const status = url.searchParams.get('status') ?? undefined;
    const dropId = url.searchParams.get('drop_id') ?? undefined;
    const rows = await listPostsForAdmin(env.SOCIAL_D1, { status, dropId });
  const items = [];
  for (const row of rows) {
    const images = await listImagesForPost(env.SOCIAL_D1, row.id);
    const products = await listProductsForPost(env.SOCIAL_D1, row.id);
    items.push({
      id: row.id,
      postType: row.post_type,
      customerId: row.customer_id,
      authorLabel: publicAuthor(row.customer_id),
      body: row.body,
      roomType: row.room_type,
      styleTags: safeTags(row.style_tags),
      colorTags: safeTags(row.color_tags),
      dropId: row.drop_id,
      status: row.status,
      statusDisplay: STATUS_DISPLAY[row.status],
      consentOriginal: row.consent_original === 1,
      consentDisplay: row.consent_display === 1,
      verifiedPurchase: row.verified_purchase === 1,
      featured: row.featured === 1,
      featuredOrder: row.featured_order ?? undefined,
      commentCount: Number(row.comment_count ?? 0),
      rejectionNote: row.rejection_note ?? undefined,
      requestId: row.request_id,
      createdAt: row.created_at,
      moderatedAt: row.moderated_at ?? undefined,
      moderatedBy: row.moderated_by ?? undefined,
      images: images.map((i) => ({ id: i.id, r2Key: i.r2_key, position: i.position, width: i.width, height: i.height, status: i.status, alt: i.alt })),
      products: products.map((p) => ({ handle: p.handle, relation: p.relation, source: p.source, orderVerified: p.order_verified === 1 })),
    });
  }
  return corsJson({ ok: true, items, storage: 'd1' });
  } catch {
    return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  }
};

function safeTags(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}
