/**
 * POST /api/admin/comments/moderate —— 评论审核操作（4A 任务6 补审核端点，方案 6.3）。
 * 鉴权与审计口径与现有 /api/admin/* 一致（adminAuthorized + public_api_audit）。
 * body: { id, action: 'approve' | 'reject' | 'remove' | 'delete', moderator }
 *   approve → approved（公开）；reject → rejected；remove → removed（运营下架）；
 *   delete → deleted（运营删除）。操作与审计写入同一 D1 batch。
 */
import { corsJson, corsPreflight } from '../../_cors';
import { publicAuditStatement, publicError, readJsonBody, adminAuthorized, type BuyerApiEnv } from '../../_buyer';
import { moderateCommentStatement } from '../../social/_comments-d1';

interface Env extends BuyerApiEnv {}

const ACTIONS = {
  approve: 'approved',
  reject: 'rejected',
  remove: 'removed',
  delete: 'deleted',
} as const;

type Action = keyof typeof ACTIONS;

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const body = await readJsonBody(request);
    const id = typeof body.id === 'string' ? body.id : '';
    const action = typeof body.action === 'string' ? (body.action as Action) : ('' as Action);
    const moderator = typeof body.moderator === 'string' && body.moderator.trim() ? body.moderator.trim() : 'admin';
    if (!id || !(action in ACTIONS)) {
      return corsJson({ ok: false, error: 'id and action (approve|reject|remove|delete) are required' }, { status: 400 });
    }
    const now = Date.now();
    const status = ACTIONS[action];
    const statements = [
      moderateCommentStatement(env.SOCIAL_D1, id, status, moderator, now),
      // 审计与操作同批：public_api_audit 记录操作人、动作、对象与结果
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: `comment.${action}`,
        entityType: 'comment',
        entityId: id,
        outcome: 'accepted',
        metadata: { moderator, status },
      }),
    ];
    const results = await env.SOCIAL_D1.batch(statements);
    const changed = (results[0]?.meta as { changes?: number } | undefined)?.changes ?? 0;
    if (changed === 0) return corsJson({ ok: false, error: 'Comment not found' }, { status: 404 });
    return corsJson({ ok: true, id, action, status, moderatedBy: moderator, audited: true });
  } catch (error) {
    return publicError(error);
  }
};
