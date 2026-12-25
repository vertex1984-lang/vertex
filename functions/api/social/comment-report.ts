/**
 * POST /api/social/comment-report —— 评论举报（4A 任务6，方案 6.3）。
 * - 登录才能举报（游客可读不可举报）；同源守卫；KV 限频（同买家 10 分钟 3 条）；
 * - 记录进 comment_reports（open），处置（resolved/dismissed）走 VPS Admin（owner 范围）；
 * - 举报不改变评论可见性（下架由运营决定，走 moderate 路径 + 审计）。
 */
import { corsJson, corsPreflight, sameOriginGuard } from '../_cors';
import { resolveActorDetailed } from '../shopify-auth/_shopify-auth';
import type { SocialEnv } from './_shared';
import { d1Missing, getCommentById, insertCommentReport } from './_comments-d1';

const REASON_MAX = 300;
const REPORT_WINDOW_MS = 10 * 60 * 1000;
const REPORT_WINDOW_MAX = 3;

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

async function rateLimited(env: Env, key: string): Promise<boolean> {
  if (!env.SOCIAL_KV) return false;
  const now = Date.now();
  const windowStart = now - REPORT_WINDOW_MS;
  const raw = await env.SOCIAL_KV.get(`rl:${key}`).catch(() => null);
  const stamps: number[] = raw ? (JSON.parse(raw) as number[]).filter((t) => t > windowStart) : [];
  if (stamps.length >= REPORT_WINDOW_MAX) return true;
  stamps.push(now);
  await env.SOCIAL_KV.put(`rl:${key}`, JSON.stringify(stamps), { expirationTtl: Math.ceil(REPORT_WINDOW_MS / 1000) + 60 });
  return false;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  if (!env.SOCIAL_D1) return json({ ok: false, error: 'Reporting is temporarily unavailable. Please try again later.', retryable: true }, 503);
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to report a comment', needLogin: true }, 401);

  const body = (await request.json().catch(() => null)) as {
    commentId?: string;
    reason?: string;
  } | null;
  const commentId = (body?.commentId ?? '').trim();
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, REASON_MAX) : '';
  if (!commentId || reason.length < 1) return json({ ok: false, error: 'Missing comment id or reason' }, 400);

  const comment = await getCommentById(env.SOCIAL_D1, commentId);
  // 不泄露他人评论存在性：只允许举报自己可见的 approved 评论
  if (!comment || comment.status !== 'approved') return json({ ok: false, error: 'Comment not found' }, 404);

  if (await rateLimited(env, `crpt:${actor.customerId}`)) {
    return json({ ok: false, error: 'Too many reports right now. Please try again later.', retryable: true }, 429);
  }

  await insertCommentReport(env.SOCIAL_D1, {
    id: `report_${crypto.randomUUID()}`,
    commentId,
    reporterCustomerId: actor.customerId,
    reason,
    now: Date.now(),
  });
  return json({ ok: true, reported: true, message: 'Thanks — our team will review this comment.' });
};
