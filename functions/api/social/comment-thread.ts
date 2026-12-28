/**
 * GET/POST/DELETE /api/social/comment-thread —— 统一评论服务（4A 任务6，方案 6.3）。
 *
 * 与旧两套的关系：收敛目标实现（SceneComments 替换前先核旧提交路径——见任务单）。
 * - GET  ?target_type=scene&target_id={slug}&page=1 → approved 公开列表（游客可读）；
 * - POST {targetType,targetId,body,parentId?,requestId} → 登录写入 pending（审核后公开）；
 *   UNIQUE(customer_id, request_id) 幂等：重复提交返回既有记录；
 * - DELETE ?id → 作者软删除（跨账号零权限）。
 * 铁律：同源守卫 + verified Shopify cookie 会话（token 不出服务端）；公开只返回 approved；
 * 纯文本 1..500 字符；单层回复；限频 KV；游客可读、登录才能写。
 */
import { corsJson, corsPreflight, sameOriginGuard } from '../_cors';
import { resolveActorDetailed } from '../shopify-auth/_shopify-auth';
import type { SocialEnv } from './_shared';
import {
  d1Missing,
  findOwnByRequestId,
  getCommentById,
  insertCommentReport,
  insertPendingComment,
  isCommentTargetType,
  listApprovedComments,
  listOwnModerableComments,
  publicAuthor,
  softDeleteOwnComment,
} from './_comments-d1';
// 4B 步骤 d：评论目标放开 community_post——帖子状态联查与评论计数冗余字段在 community D1 层
import { getPostById, getSuggestionById, recountCommentsStatement } from '../community/_community-d1';

const PAGE_LIMIT = 10;
const BODY_MAX = 500;
const TARGET_ID_MAX = 200;
/** 发表限频：同一买家 5 分钟窗口最多 5 条（KV 计数，窗口外自动过期） */
const POST_WINDOW_MS = 5 * 60 * 1000;
const POST_WINDOW_MAX = 5;

/**
 * 目标校验（4A 验收 A2 收紧；4B 步骤 d 放开 community_post）：
 * - scene：slug 必须真实存在（页面只挂载真实场景 + 构建期热区校验兜底，数据层不引产品库）；
 * - community_post：targetId 必须是 post_{rand} 形帖子 id，且帖子必须存在——
 *   GET 联查帖子状态（非 approved 帖返回诚实空列表，帖下架/删除后评论即刻不可见）；
 *   POST 要求帖子 approved 才可评论；
 * - drop_theme/product_question 为预留类型——尚无落点，一律 400，绝不落库。
 */
function validateTarget(targetType: string, targetId: string): { ok: true } | { ok: false; error: string } {
  if (!isCommentTargetType(targetType)) return { ok: false, error: 'Invalid comment target' };
  if (!targetId || targetId.length > TARGET_ID_MAX) return { ok: false, error: 'Invalid comment target' };
  if (targetType === 'community_post') {
    if (!/^post_[a-z0-9-]{1,80}$/.test(targetId)) return { ok: false, error: 'Invalid comment target' };
    return { ok: true };
  }
  // 4C e1：drop_theme = 建议回复（target_id = sug_{rand} 建议 id；建议必须 approved 才可回复）
  if (targetType === 'drop_theme') {
    if (!/^sug_[a-z0-9-]{1,80}$/.test(targetId)) return { ok: false, error: 'Invalid comment target' };
    return { ok: true };
  }
  if (targetType !== 'scene') return { ok: false, error: 'Comments for this target are not available yet' };
  if (!/^[a-z0-9-]{1,120}$/.test(targetId)) return { ok: false, error: 'Invalid comment target' };
  return { ok: true };
}

/** community_post 帖子状态联查（4B 步骤 d）：非 approved 帖 → false（调用方降级） */
async function communityPostReadable(db: D1Database, postId: string): Promise<boolean> {
  const post = await getPostById(db, postId);
  return Boolean(post && post.status === 'approved');
}

/** drop_theme 建议联查（4C e1）：建议 approved 才可读讨论/回复 */
async function suggestionReadable(db: D1Database, suggestionId: string): Promise<boolean> {
  const sug = await getSuggestionById(db, suggestionId);
  return Boolean(sug && sug.status === 'approved');
}

/** D1 抛错的统一 503（验收 A2：原直接兜底 500 HTML——已修） */
function d1Error(): Response {
  return json({ ok: false, error: 'Comments are temporarily unavailable. Please try again later.', retryable: true }, 503);
}

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

/** KV 限频（滑动窗口计数；SOCIAL_KV 未绑定时跳过——降级口径与站内一致） */
async function rateLimited(env: Env, key: string, windowMs: number, max: number): Promise<boolean> {
  if (!env.SOCIAL_KV) return false;
  const now = Date.now();
  const windowStart = now - windowMs;
  const raw = await env.SOCIAL_KV.get(`rl:${key}`).catch(() => null);
  const stamps: number[] = raw ? (JSON.parse(raw) as number[]).filter((t) => t > windowStart) : [];
  if (stamps.length >= max) return true;
  stamps.push(now);
  await env.SOCIAL_KV.put(`rl:${key}`, JSON.stringify(stamps), { expirationTtl: Math.ceil(windowMs / 1000) + 60 });
  return false;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  if (!env.SOCIAL_D1) return json({ ok: false, error: 'Comments are temporarily unavailable. Please try again later.', retryable: true }, 503);
  const url = new URL(request.url);
  const targetType = url.searchParams.get('target_type') ?? '';
  const targetId = (url.searchParams.get('target_id') ?? '').trim();
  const page = Math.max(1, Math.min(100, Number(url.searchParams.get('page') ?? '1') || 1));
  const targetCheck = validateTarget(targetType, targetId);
  if (!targetCheck.ok) return json({ ok: false, error: targetCheck.error }, 400);
  try {
    // community_post / drop_theme：目标非 approved → 诚实空列表
    let postHidden = false;
    if (targetType === 'community_post' && !(await communityPostReadable(env.SOCIAL_D1, targetId))) postHidden = true;
    if (targetType === 'drop_theme' && !(await suggestionReadable(env.SOCIAL_D1, targetId))) postHidden = true;
    const result = postHidden
      ? { comments: [], total: 0, hasMore: false }
      : await listApprovedComments(env.SOCIAL_D1, targetType, targetId, page, PAGE_LIMIT);
    // 4B f1（方案 7.9）：登录时额外返回自己在该目标下的 pending/rejected 评论——
    // 公开列表语义不变（游客/他人看不到任何未审核内容），`mine` 只含本人
    let mine: Array<{ id: string; body: string; status: string; createdAt: number; author: string }> | undefined;
    if (!postHidden) {
      const { actor } = await resolveActorDetailed(request, env);
      if (actor) {
        const rows = await listOwnModerableComments(env.SOCIAL_D1, targetType, targetId, actor.customerId);
        mine = rows.map((row) => ({
          id: row.id,
          body: row.body,
          status: row.status,
          createdAt: row.created_at,
          author: publicAuthor(row.customer_id),
        }));
      }
    }
    return json({ ok: true, targetType, targetId, page, limit: PAGE_LIMIT, ...(mine ? { mine } : {}), ...result });
  } catch {
    return d1Error();
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  if (!env.SOCIAL_D1) return json({ ok: false, error: 'Comments are temporarily unavailable. Please try again later.', retryable: true }, 503);
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to comment', needLogin: true }, 401);

  const body = (await request.json().catch(() => null)) as {
    targetType?: string;
    targetId?: string;
    body?: string;
    parentId?: string;
    requestId?: string;
  } | null;
  const targetType = body?.targetType ?? '';
  const targetId = (body?.targetId ?? '').trim();
  const text = typeof body?.body === 'string' ? body.body.trim() : '';
  const requestId = typeof body?.requestId === 'string' ? body.requestId.slice(0, 80) : '';
  const targetCheck = validateTarget(targetType, targetId);
  if (!targetCheck.ok) return json({ ok: false, error: targetCheck.error }, 400);
  if (!requestId) return json({ ok: false, error: 'Missing request id' }, 400);
  if (text.length < 1 || text.length > BODY_MAX) {
    return json({ ok: false, error: `Comment must be 1-${BODY_MAX} characters of plain text` }, 400);
  }
  // 控制字符剔除（纯文本口径）
  const clean = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  if (clean.length === 0) return json({ ok: false, error: 'Comment must be plain text' }, 400);

  try {
    // community_post：只有 approved（Published）帖可评论；drop_theme：建议 approved 才可回复（4C e1）
    if (targetType === 'community_post' && !(await communityPostReadable(env.SOCIAL_D1, targetId))) {
      return json({ ok: false, error: 'Comments for this post are not available' }, 400);
    }
    if (targetType === 'drop_theme' && !(await suggestionReadable(env.SOCIAL_D1, targetId))) {
      return json({ ok: false, error: 'Comments for this suggestion are not available' }, 400);
    }
    // 幂等：同买家同 requestId 直接返回既有记录（UNIQUE(customer_id, request_id)）
    const existing = await findOwnByRequestId(env.SOCIAL_D1, actor.customerId, requestId);
    if (existing) {
      return json({
        ok: true,
        status: existing.status,
        id: existing.id,
        duplicate: true,
      });
    }

    // 单层回复：父评论必须存在、approved、同 target，且自身不是回复（不允许楼中楼）
    let parentId: string | null = null;
    if (body?.parentId) {
      const parent = await getCommentById(env.SOCIAL_D1, body.parentId);
      if (!parent || parent.target_type !== targetType || parent.target_id !== targetId || parent.status !== 'approved') {
        return json({ ok: false, error: 'Parent comment is not available' }, 400);
      }
      if (parent.parent_id) return json({ ok: false, error: 'Replies to replies are not supported' }, 400);
      parentId = parent.id;
    }

    if (await rateLimited(env, `cmt:${actor.customerId}`, POST_WINDOW_MS, POST_WINDOW_MAX)) {
      return json({ ok: false, error: 'Too many comments right now. Please try again later.', retryable: true }, 429);
    }

    const now = Date.now();
    const id = `comment_${crypto.randomUUID()}`;
    await insertPendingComment(env.SOCIAL_D1, {
      id,
      // validateTarget 已通过 isCommentTargetType 收窄（运行时守卫）；此处类型断言仅为 TS 层
      targetType: targetType as Parameters<typeof insertPendingComment>[1]['targetType'],
      targetId,
      customerId: actor.customerId,
      parentId,
      body: clean,
      requestId,
      now,
    });
    // pending 审核后公开——响应如实告知，绝不冒充已公开
    // community_post：冗余计数不因 pending 变化，跳过重算（approve/删除路径在管理端同步）
    return json({ ok: true, status: 'pending', id, message: 'Your comment was submitted and will appear after review.' });
  } catch {
    return d1Error();
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  if (!env.SOCIAL_D1) return json({ ok: false, error: 'Comments are temporarily unavailable. Please try again later.', retryable: true }, 503);
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to manage your comments', needLogin: true }, 401);
  const id = (new URL(request.url).searchParams.get('id') ?? '').trim();
  if (!id) return json({ ok: false, error: 'Missing comment id' }, 400);
  try {
    const row = await getCommentById(env.SOCIAL_D1, id);
    // 跨账号零权限：不存在的 id 与他人的 id 返回完全相同响应（不泄露存在性）
    if (!row || row.customer_id !== actor.customerId) {
      return json({ ok: false, error: 'Comment not found' }, 404);
    }
    const deleted = await softDeleteOwnComment(env.SOCIAL_D1, id, actor.customerId, Date.now());
    // A-5：重复删除（已 deleted）→ changes=0 → 404（与帖子口径一致）
    if (!deleted) return json({ ok: false, error: 'Comment not found' }, 404);
    // community_post：作者删已公开评论 → 同步冗余计数（approved 未删数）
    if (row.target_type === 'community_post') {
      try { await recountCommentsStatement(env.SOCIAL_D1, row.target_id).run(); } catch { /* 计数冗余失败不阻塞删除 */ }
    }
    return json({ ok: true, deleted: true });
  } catch {
    return d1Error();
  }
};
