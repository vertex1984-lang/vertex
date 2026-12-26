/**
 * POST /api/admin/community/feature —— 主页 Featured 设置（4B 步骤 c，方案 7.5）。
 * 鉴权与审计口径与现有 /api/admin/* 一致。body: { id, featured: boolean, order?, moderator }
 * 仅 approved（Published）帖可设 Featured；order 为排序位（可空）。操作与审计同批。
 */
import { corsJson, corsPreflight } from '../../_cors';
import { publicAuditStatement, publicError, readJsonBody, adminAuthorized, type BuyerApiEnv } from '../../_buyer';
import type { CommunityEnv } from '../../community/_http';
import { moderationAuditStatement, setFeaturedStatement } from '../../community/_community-d1';

interface Env extends BuyerApiEnv, CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const body = await readJsonBody(request);
    const id = typeof body.id === 'string' ? body.id : '';
    const featured = body.featured === true;
    const order = Number.isFinite(body.order) ? Math.max(1, Math.min(100, Number(body.order))) : null;
    const moderator = typeof body.moderator === 'string' && body.moderator.trim() ? body.moderator.trim().slice(0, 64) : 'admin';
    if (!id) return corsJson({ ok: false, error: 'id is required' }, { status: 400 });
    const now = Date.now();
    // 验收复测 4 同口径：不存在 / 非 approved（pending/deleted 等）→ 404 且不写 accepted 审计
    const { getPostById } = await import('../../community/_community-d1');
    const target = await getPostById(env.SOCIAL_D1, id);
    if (!target || target.status !== 'approved') {
      return corsJson({ ok: false, error: 'Post not found (only approved/Published posts can be featured)' }, { status: 404 });
    }
    const statements = [
      setFeaturedStatement(env.SOCIAL_D1, id, featured, featured ? order : null, now),
      moderationAuditStatement(env.SOCIAL_D1, id, featured ? 'feature' : 'unfeature', moderator, null, now),
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: featured ? 'community.feature' : 'community.unfeature',
        entityType: 'community_post',
        entityId: id,
        outcome: 'accepted',
        metadata: { moderator, order },
      }),
    ];
    const results = await env.SOCIAL_D1.batch(statements);
    const changed = (results[0]?.meta as { changes?: number } | undefined)?.changes ?? 0;
    if (changed === 0) return corsJson({ ok: false, error: 'Post not found (only approved/Published posts can be featured)' }, { status: 404 });
    return corsJson({ ok: true, id, featured, order, moderatedBy: moderator, audited: true });
  } catch (error) {
    return publicError(error);
  }
};
