/**
 * GET/PATCH/DELETE /api/community/posts/[id] —— 单帖接口（4B 步骤 b，方案 7.4/7.8）。
 *
 * - GET：approved 公开可读；非 approved 仅作者本人（会话比对，返回自己的状态含驳回原因）
 *   可读；他人/游客对非公开帖 → 与不存在完全相同的 404（不泄露存在性）。
 * - PATCH：作者本人；仅 draft/rejected/unpublished 可编辑（approved/pending/deleted 不可），
 *   编辑后重投回 pending（全量必审）；verified 字段不接收。
 * - DELETE：作者本人软删除（status=deleted）；跨账号/不存在 → 相同 404。
 */
import { sameOriginGuard } from '../../_cors';
import { resolveActorDetailed } from '../../shopify-auth/_shopify-auth';
import {
  BODY_MAX,
  cleanText,
  d1Error,
  json,
  rateLimited,
  validateRoom,
  validateTags,
  type CommunityEnv,
} from '../_http';
import {
  STATUS_DISPLAY,
  getApprovedPostPublic,
  getPostById,
  hasLiked,
  listImagesForPost,
  listProductsForPost,
  moderationAuditStatement,
  requireCommunityD1,
  setImageStatusForPostStatement,
  softDeleteOwnPost,
  updateOwnPost,
} from '../_community-d1';

interface Env extends CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

function notFound(): Response {
  return json({ ok: false, error: 'Post not found' }, 404);
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return d1Error();
  const id = String(params?.id ?? '');
  if (!id || id.length > 80) return notFound();
  try {
    const pub = await getApprovedPostPublic(db, id);
    if (pub) {
      // D-13：SHARED 关闭时 shared 帖对游客/他人一律 404
      if (pub.postType === 'shared_inspiration' && env.SHARED_INSPIRATION_ENABLED !== '1') {
        return notFound();
      }
      // 4C b：登录用户附带自己是否已赞（Like 按钮初始态）
      const { actor: viewer } = await resolveActorDetailed(request, env);
      const viewerLiked = viewer ? await hasLiked(db, 'community_post', id, viewer.customerId) : false;
      return json({ ok: true, post: { ...pub, viewerLiked }, viewerIsAuthor: false });
    }
    // 非公开帖：仅作者本人可读自己的状态（含驳回原因——方案 7.4）
    const { actor, degraded } = await resolveActorDetailed(request, env);
    if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
    const row = await getPostById(db, id);
    if (!row || !actor || row.customer_id !== actor.customerId) return notFound();
    const images = await listImagesForPost(db, id);
    const products = await listProductsForPost(db, id);
    return json({
      ok: true,
      post: {
        id: row.id,
        status: row.status,
        statusDisplay: STATUS_DISPLAY[row.status],
        body: row.body,
        roomType: row.room_type,
        styleTags: safeTags(row.style_tags),
        colorTags: safeTags(row.color_tags),
        dropId: row.drop_id,
        verifiedPurchase: row.verified_purchase === 1,
        rejectionNote: row.rejection_note,
        commentCount: Number(row.comment_count ?? 0),
        createdAt: row.created_at,
        images: images.map((i) => ({ id: i.id, r2Key: i.r2_key, position: i.position, status: i.status, alt: i.alt })),
        products: products.map((p) => ({ handle: p.handle, relation: p.relation, source: p.source, verified: p.order_verified === 1 })),
      },
      viewerIsAuthor: true,
    });
  } catch {
    return d1Error();
  }
};

function safeTags(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export const onRequestPatch: PagesFunction<Env> = async ({ request, env, params }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return d1Error();
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to manage your posts', needLogin: true }, 401);
  const id = String(params?.id ?? '');
  if (!id || id.length > 80) return notFound();

  const body = (await request.json().catch(() => null)) as {
    body?: string;
    roomType?: string;
    styleTags?: string[];
    colorTags?: string[];
  } | null;
  const text = typeof body?.body === 'string' ? cleanText(body.body.trim()) : undefined;
  if (text !== undefined && (text.length < 1 || text.length > BODY_MAX)) {
    return json({ ok: false, error: `Post must be 1-${BODY_MAX} characters of plain text` }, 400);
  }
  if (body?.roomType !== undefined && !validateRoom(body.roomType)) return json({ ok: false, error: 'Invalid room type' }, 400);
  if (body?.styleTags !== undefined && !validateTags(body.styleTags)) return json({ ok: false, error: 'Invalid style tags' }, 400);
  if (body?.colorTags !== undefined && !validateTags(body.colorTags)) return json({ ok: false, error: 'Invalid color tags' }, 400);

  try {
    if (await rateLimited(env, `cpatch:${actor.customerId}`, 24 * 60 * 60 * 1000, 10)) {
      return json({ ok: false, error: 'Too many updates right now. Please try again later.', retryable: true }, 429);
    }
    const changed = await updateOwnPost(db, {
      id,
      customerId: actor.customerId,
      body: text,
      roomType: body?.roomType,
      styleTags: body?.styleTags,
      colorTags: body?.colorTags,
      now: Date.now(),
    });
    // 归属/状态不可编辑 → 与不存在相同的 404（不泄露）
    if (!changed) return notFound();
    return json({ ok: true, id, status: 'pending', message: 'Your space was re-submitted for review.' });
  } catch {
    return d1Error();
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return d1Error();
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to manage your posts', needLogin: true }, 401);
  const id = String(params?.id ?? '');
  if (!id || id.length > 80) return notFound();
  try {
    const images = await listImagesForPost(db, id);
    const deleted = await softDeleteOwnPost(db, id, actor.customerId, Date.now());
    // 跨账号/不存在 → 相同 404（不泄露存在性，同 4A 口径）
    if (!deleted) return notFound();
    // F4：作者删除同步——图片随批 removed + 审核流水（actor=author）+ R2 对象删除（失败不阻塞主操作）
    await db.batch([
      setImageStatusForPostStatement(db, id, 'removed'),
      moderationAuditStatement(db, id, 'delete', 'author', null, Date.now()),
    ]);
    if (env.COMMUNITY_BUCKET && images.length > 0) {
      try {
        await env.COMMUNITY_BUCKET.delete(images.map((i) => i.r2_key));
      } catch {
        // 读路由已 404；R2 删除失败由孤儿清理脚本兜底（docs 延后清单）
      }
    }
    return json({ ok: true, deleted: true });
  } catch {
    return d1Error();
  }
};
