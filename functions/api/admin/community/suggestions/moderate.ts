/**
 * POST /api/admin/community/suggestions/moderate —— 主题建议审核（4C 验收 B-1，方案 8.5C/D）。
 * body: { id, action: 'approve' | 'reject' | 'delete', moderator, note? }
 * 沿用 comments 的写法：adminAuthorized + note + community_moderation_audit/public_api_audit
 * 同批 + deleted 不可再审（WHERE 守卫）。approve 时建议的灵感图随批 approved（公开可读）。
 */
import { corsJson, corsPreflight } from '../../../_cors';
import { publicAuditStatement, publicError, readJsonBody, adminAuthorized, type BuyerApiEnv } from '../../../_buyer';
import type { CommunityEnv } from '../../../community/_http';
import {
  getSuggestionById,
  moderateSuggestionStatement,
  setSuggestionInspireImageStatusStatement,
  moderationAuditStatement,
  type SuggestionStatus,
} from '../../../community/_community-d1';

interface Env extends BuyerApiEnv, CommunityEnv {}

const ACTIONS = {
  approve: 'approved',
  reject: 'rejected',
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
    const moderator = typeof body.moderator === 'string' && body.moderator.trim() ? body.moderator.trim().slice(0, 64) : 'admin';
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 500) : null;
    if (!id || !Object.hasOwn(ACTIONS, action)) {
      return corsJson({ ok: false, error: 'id and action (approve|reject|delete) are required' }, { status: 400 });
    }
    // 先查状态：不存在 / 已 deleted 整批不执行（无副作用、不写审计）
    const target = await getSuggestionById(env.SOCIAL_D1, id);
    if (!target || target.status === 'deleted') {
      return corsJson({ ok: false, error: 'Suggestion not found (deleted suggestions cannot be moderated)' }, { status: 404 });
    }
    const now = Date.now();
    const status: Extract<SuggestionStatus, 'approved' | 'rejected' | 'deleted'> = ACTIONS[action];
    // 4C 复测修正：灵感图联动只改 inspire_r2_key 对应行，不按 post_id 整批
    const statements = [
      moderateSuggestionStatement(env.SOCIAL_D1, id, status, moderator, now),
      setSuggestionInspireImageStatusStatement(env.SOCIAL_D1, id, target.inspire_r2_key, status === 'approved' ? 'approved' : 'removed'),
      moderationAuditStatement(env.SOCIAL_D1, id, action === 'approve' ? 'approve' : action === 'reject' ? 'reject' : 'delete', moderator, note, now, 'drop_theme_suggestion'),
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: `community.suggestion_${action}`,
        entityType: 'drop_theme_suggestion',
        entityId: id,
        outcome: 'accepted',
        metadata: { moderator, note },
      }),
    ];
    const results = await env.SOCIAL_D1.batch(statements);
    const changed = (results[0]?.meta as { changes?: number } | undefined)?.changes ?? 0;
    if (changed === 0) return corsJson({ ok: false, error: 'Suggestion not found' }, { status: 404 });
    return corsJson({ ok: true, id, action, status, moderatedBy: moderator, audited: true });
  } catch (error) {
    return publicError(error);
  }
};
