/**
 * GET /api/admin/comments —— 统一评论管理列表（4A 任务6 补审核端点，方案 6.3）。
 * 鉴权/审计口径与现有 /api/admin/* 完全一致（_buyer.ts adminAuthorized：ADMIN_API_SECRET
 * 常量时间比较，或 LOCAL_ADMIN_TEST_ENABLED + loopback 本地测试）。
 * 筛选：?status=pending|approved|rejected|removed&target_type=scene&target_id={slug}
 *（deleted 不列出——软删除对管理端同样隐藏；pending 优先，其余按时间倒序）。
 * 后台界面归 4B 的 VPS Admin；本端点供审核闭环与验收。
 */
import { corsJson, corsPreflight } from '../_cors';
import { adminAuthorized, type BuyerApiEnv } from '../_buyer';
import { listCommentsForAdmin, publicAuthor, type CommentRow } from '../social/_comments-d1';

interface Env extends BuyerApiEnv {}

function present(row: CommentRow) {
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    customerId: row.customer_id,
    authorLabel: publicAuthor(row.customer_id),
    parentId: row.parent_id || undefined,
    body: row.body,
    status: row.status,
    requestId: row.request_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    moderatedAt: row.moderated_at || undefined,
    moderatedBy: row.moderated_by || undefined,
  };
}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  const url = new URL(request.url);
  const status = url.searchParams.get('status') ?? undefined;
  const targetType = url.searchParams.get('target_type') ?? undefined;
  const targetId = url.searchParams.get('target_id') ?? undefined;
  const items = await listCommentsForAdmin(env.SOCIAL_D1, { status, targetType, targetId });
  return corsJson({ ok: true, items: items.map(present), storage: 'd1' });
};
