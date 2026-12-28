/**
 * POST /api/admin/community/likes/recount —— like_count 全量重算（4C S-3，lead 裁决 4）。
 * 以 community_likes 表为准重算所有 community_posts 的 like_count 冗余列（一条 UPDATE 完成）。
 * adminAuthorized + public_api_audit。无参数。
 */
import { corsJson, corsPreflight } from '../../../_cors';
import { publicAuditStatement, publicError, adminAuthorized, type BuyerApiEnv } from '../../../_buyer';
import type { CommunityEnv } from '../../../community/_http';
import { recountAllLikesStatement } from '../../../community/_community-d1';

interface Env extends BuyerApiEnv, CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const results = await env.SOCIAL_D1.batch([
      recountAllLikesStatement(env.SOCIAL_D1),
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: 'community.likes_recount',
        entityType: 'community_post',
        entityId: null,
        outcome: 'accepted',
        metadata: { scope: 'all' },
      }),
    ]);
    return corsJson({ ok: true, recounted: true, changes: (results[0]?.meta as { changes?: number } | undefined)?.changes ?? 0 });
  } catch (error) {
    return publicError(error);
  }
};
