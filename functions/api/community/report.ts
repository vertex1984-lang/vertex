/**
 * POST /api/community/report —— 内容举报（4C 步骤 g，方案 8.4）。
 * 目标：community_post / drop_theme_suggestion（approved 才可举报）。
 * 登录必发、sameOrigin、限频 3/10min、reason 纯文本 1..300；处置走管理端（步骤 g）。
 * 评论举报仍走 4A /api/social/comment-report（comment_reports 表）。
 */
import { sameOriginGuard } from '../_cors';
import { resolveActorDetailed } from '../shopify-auth/_shopify-auth';
import { json, rateLimited, type CommunityEnv } from './_http';
import {
  getPostById,
  getSuggestionById,
  insertCommunityReport,
  requireCommunityD1,
} from './_community-d1';

interface Env extends CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return json({ ok: false, error: 'Community is temporarily unavailable. Please try again later.', retryable: true }, 503);
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to report content', needLogin: true }, 401);

  const body = (await request.json().catch(() => null)) as { targetType?: string; targetId?: string; reason?: string } | null;
  const targetType = body?.targetType ?? '';
  const targetId = (body?.targetId ?? '').trim();
  const reason = typeof body?.reason === 'string' ? body.reason.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim() : '';
  if (targetType !== 'community_post' && targetType !== 'drop_theme_suggestion') {
    return json({ ok: false, error: 'Invalid report target' }, 400);
  }
  if (!targetId || targetId.length > 80) return json({ ok: false, error: 'Invalid report target' }, 400);
  if (reason.length < 1 || reason.length > 300) {
    return json({ ok: false, error: 'Reason must be 1-300 characters of plain text' }, 400);
  }
  try {
    // 只可举报 approved 内容（下架/待审内容已经不可公开访问，无需举报入口）
    let approved = false;
    if (targetType === 'community_post') {
      if (!/^post_[a-z0-9-]{1,80}$/.test(targetId)) return json({ ok: false, error: 'Invalid report target' }, 400);
      const post = await getPostById(db, targetId);
      approved = Boolean(post && post.status === 'approved');
    } else {
      if (!/^sug_[a-z0-9-]{1,80}$/.test(targetId)) return json({ ok: false, error: 'Invalid report target' }, 400);
      const sug = await getSuggestionById(db, targetId);
      approved = Boolean(sug && sug.status === 'approved');
    }
    if (!approved) return json({ ok: false, error: 'Report target is not available' }, 400);
    // D-6 修复：先查是否已举报（同人同目标）→ 409 不消耗限频，放在限频检查之前
    const dup = await db
      .prepare(`SELECT id FROM community_reports WHERE reporter_customer_id = ? AND target_type = ? AND target_id = ?`)
      .bind(actor.customerId, targetType, targetId)
      .first();
    if (dup) return json({ ok: false, error: 'You have already reported this content.' }, 409);
    if (await rateLimited(env, `crep:${actor.customerId}`, 10 * 60 * 1000, 3)) {
      return json({ ok: false, error: 'Too many reports right now. Please try again later.', retryable: true }, 429);
    }
    await insertCommunityReport(db, {
      id: `crep_${crypto.randomUUID()}`,
      targetType,
      targetId,
      reporterCustomerId: actor.customerId,
      reason,
      now: Date.now(),
    });
    return json({ ok: true, reported: true, message: 'Thank you — our team will review this content.' });
  } catch {
    return json({ ok: false, error: 'Community is temporarily unavailable. Please try again later.', retryable: true }, 503);
  }
};
