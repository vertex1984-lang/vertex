/**
 * PATCH /api/community/suggestions/[id] —— 编辑本人主题建议（4C，方案 8.5C）。
 *
 * Pages Functions 必须放在 `[id].ts` 才有 params.id（2026-12-30 预览 405 实测：
 * 挂在 suggestions.ts 时 PATCH /api/community/suggestions/<id> 被 Pages 当静态
 * 资源路径返回 405 空体，前端 "Edit my suggestion" 保存直接报错）。
 *
 * - PATCH { body, tags } → 本人截止前可改（pending/approved/rejected 均可——lead 裁决，
 *   改完回 pending 审核计时重来；deleted 不可改）。
 */
import { sameOriginGuard } from '../../_cors';
import { resolveActorDetailed } from '../../shopify-auth/_shopify-auth';
import { BODY_MAX, cleanText, d1Error, json, rateLimited, validateSuggestionTags, type CommunityEnv } from '../_http';
import { getSuggestionById, requireCommunityD1, updateOwnSuggestion, type SuggestionTagSet } from '../_community-d1';
import { isSubmissionOpen } from '../../../../src/data/next-drop-theme';

interface Env extends CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

export const onRequestPatch: PagesFunction<Env> = async ({ request, env, params }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return d1Error();
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to edit your suggestion', needLogin: true }, 401);
  const id = String(params?.id ?? '');
  if (!id || id.length > 80) return json({ ok: false, error: 'Suggestion not found' }, 404);
  const body = (await request.json().catch(() => null)) as { body?: string; tags?: SuggestionTagSet } | null;
  const text = typeof body?.body === 'string' ? cleanText(body.body.trim()) : '';
  if (text.length < 1 || text.length > BODY_MAX) {
    return json({ ok: false, error: `Suggestion must be 1-${BODY_MAX} characters of plain text` }, 400);
  }
  // N-1：tags 未传时保留原值（undefined 传递给 updateOwnSuggestion 触发保留逻辑）
  const tags = body?.tags !== undefined && validateSuggestionTags(body.tags) ? (body.tags as SuggestionTagSet) : undefined;
  try {
    if (!isSubmissionOpen(Date.now())) {
      return json({ ok: false, error: 'The suggestion window is closed for this theme.' }, 410);
    }
    const row = await getSuggestionById(db, id);
    // 跨账号/不存在 → 与不存在相同 404（不泄露存在性）
    if (!row || row.customer_id !== actor.customerId) return json({ ok: false, error: 'Suggestion not found' }, 404);
    // S-2：编辑限频 10/10min（防刷审核队列）
    if (await rateLimited(env, `csugp:${actor.customerId}`, 10 * 60 * 1000, 10)) {
      return json({ ok: false, error: 'Too many edits right now. Please try again later.', retryable: true }, 429);
    }
    const changed = await updateOwnSuggestion(db, { id, customerId: actor.customerId, body: text, tags, now: Date.now() });
    if (!changed) return json({ ok: false, error: 'Suggestion not found' }, 404);
    return json({ ok: true, id, status: 'pending', message: 'Your suggestion was updated and will be re-reviewed.' });
  } catch {
    return d1Error();
  }
};
