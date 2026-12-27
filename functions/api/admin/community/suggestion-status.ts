/**
 * POST /api/admin/community/suggestion-status —— 策划状态（4C 步骤 f，方案 8.5D）。
 * body: { id, opsStatus: 'under_consideration' | 'selected' | 'none', note?, moderator }
 * 仅 approved 建议可标；'none' 清除。操作 + community_moderation_audit + public_api_audit 同批。
 * 鉴权与 /api/admin/* 完全一致。
 */
import { corsJson, corsPreflight } from '../../_cors';
import { publicAuditStatement, publicError, readJsonBody, adminAuthorized, type BuyerApiEnv } from '../../_buyer';
import type { CommunityEnv } from '../../community/_http';
import {
  getSuggestionById,
  moderationAuditStatement,
  setSuggestionOpsStatusStatement,
} from '../../community/_community-d1';

interface Env extends BuyerApiEnv, CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const body = await readJsonBody(request);
    const id = typeof body.id === 'string' ? body.id : '';
    const raw = typeof body.opsStatus === 'string' ? body.opsStatus : '';
    const opsStatus = raw === 'under_consideration' || raw === 'selected' ? raw : raw === 'none' ? null : undefined;
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 500) : null;
    const moderator = typeof body.moderator === 'string' && body.moderator.trim() ? body.moderator.trim().slice(0, 64) : 'admin';
    if (!id || opsStatus === undefined) {
      return corsJson({ ok: false, error: 'id and opsStatus (under_consideration|selected|none) are required' }, { status: 400 });
    }
    // 仅 approved（Published）建议可标策划状态（复测 4 同口径：先查，无副作用 404）
    const target = await getSuggestionById(env.SOCIAL_D1, id);
    if (!target || target.status !== 'approved') {
      return corsJson({ ok: false, error: 'Suggestion not found (only approved suggestions can be marked)' }, { status: 404 });
    }
    const now = Date.now();
    const statements = [
      setSuggestionOpsStatusStatement(env.SOCIAL_D1, id, opsStatus, note, now),
      moderationAuditStatement(env.SOCIAL_D1, id, opsStatus === 'selected' ? 'feature' : 'unfeature', moderator, note, now),
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: `community.suggestion_status`,
        entityType: 'drop_theme_suggestion',
        entityId: id,
        outcome: 'accepted',
        metadata: { moderator, opsStatus, note },
      }),
    ];
    const results = await env.SOCIAL_D1.batch(statements);
    const changed = (results[0]?.meta as { changes?: number } | undefined)?.changes ?? 0;
    if (changed === 0) return corsJson({ ok: false, error: 'Suggestion not found' }, { status: 404 });
    return corsJson({ ok: true, id, opsStatus, moderatedBy: moderator, audited: true });
  } catch (error) {
    return publicError(error);
  }
};
