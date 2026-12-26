/**
 * GET /api/community/mine —— 我的内容列表（4B 步骤 f2，方案 7.4）。
 * 登录必发；只返回本人全部状态帖（draft/pending/approved/rejected/unpublished，
 * deleted 不列——软删即消失）；含驳回原因与商品关联，供"我的内容"页编辑/重投/删除。
 * 归属：customer_id = 会话账号（零跨账号）。
 */
import { sameOriginGuard } from '../_cors';
import { resolveActorDetailed } from '../shopify-auth/_shopify-auth';
import { d1Error, json, type CommunityEnv } from './_http';
import {
  STATUS_DISPLAY,
  listImagesForPost,
  listProductsForPost,
  requireCommunityD1,
  type CommunityPostRow,
} from './_community-d1';

interface Env extends CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return d1Error();
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to view your posts', needLogin: true }, 401);
  try {
    // 本人全状态帖（deleted 不列）；复用管理列表 SQL 的筛选口径但强制 customer 归属
    const rows = await db
      .prepare(
        `SELECT * FROM community_posts
         WHERE customer_id = ? AND status != 'deleted'
         ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 200`
      )
      .bind(actor.customerId)
      .all<CommunityPostRow>();
    const items = [];
    for (const row of (rows.results ?? []) as CommunityPostRow[]) {
      const images = await listImagesForPost(db, row.id);
      const products = await listProductsForPost(db, row.id);
      items.push({
        id: row.id,
        status: row.status,
        statusDisplay: STATUS_DISPLAY[row.status],
        body: row.body,
        roomType: row.room_type,
        dropId: row.drop_id,
        verifiedPurchase: row.verified_purchase === 1,
        commentCount: Number(row.comment_count ?? 0),
        rejectionNote: row.rejection_note ?? undefined,
        createdAt: row.created_at,
        images: images.map((i) => ({ id: i.id, r2Key: i.r2_key, position: i.position, status: i.status })),
        products: products.map((p) => ({ handle: p.handle, relation: p.relation, verified: p.order_verified === 1 })),
      });
    }
    return json({ ok: true, items });
  } catch {
    return d1Error();
  }
};
