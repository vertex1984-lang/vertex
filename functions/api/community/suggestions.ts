/**
 * GET/POST/PATCH /api/community/suggestions —— 主题选品建议（4C e1，方案 8.5C）。
 *
 * - GET  ?drop=next-01 → approved 建议公开列表（游客可读；pending 不公开——7.9 同口径）；
 * - POST { requestId, dropId, body, tags?, inspireR2Key?, wishlistHandle? } → 登录、
 *   每账号每主题一条（UNIQUE 幂等）、截止时间服务端判断（过期 410，不信任客户端）；
 * - PATCH { body, tags } → 本人截止前可改（pending/approved/rejected 均可——lead 裁决，
 *   改完回 pending 审核计时重来；deleted 不可改）。
 * 回复不在本端点：复用 comment-thread target_type='drop_theme'，target_id=建议 id。
 */
import { sameOriginGuard } from '../_cors';
import { resolveActorDetailed } from '../shopify-auth/_shopify-auth';
import { BODY_MAX, cleanText, d1Error, json, rateLimited, validateHandle, validateSuggestionTags, type CommunityEnv } from './_http';
import { getUploadSession, deleteUploadSession } from './_http';
import {
  discardSuggestionOldContentStatements,
  findOwnSuggestion,
  getSuggestionById,
  insertPendingSuggestion,
  insertSuggestionImageStatement,
  listApprovedSuggestions,
  listFeaturedSuggestions,
  requireCommunityD1,
  themeCounts,
  updateOwnSuggestion,
  type SuggestionTagSet,
} from './_community-d1';
import { isSubmissionOpen, NEXT_DROP_THEME } from '../../../src/data/next-drop-theme';

interface Env extends CommunityEnv {}

const REQUEST_WINDOW_MS = 24 * 60 * 60 * 1000;

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

function safeTags(raw: string): SuggestionTagSet {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

// D-5：替换为 _http.ts 的 validateSuggestionTags（键名白名单）

function publicShape(row: { id: string; customer_id: string; body: string; tags: string; inspire_r2_key: string | null; wishlist_handle: string | null; created_at: number }) {
  let tags: SuggestionTagSet = {};
  try {
    const parsed = JSON.parse(row.tags);
    if (parsed && typeof parsed === 'object') tags = parsed;
  } catch {
    /* 容错：坏 JSON → 空 */
  }
  const digits = row.customer_id.replace(/\D/g, '');
  return {
    id: row.id,
    body: row.body,
    tags,
    inspireImageUrl: row.inspire_r2_key ? `/api/community/images/${encodeURIComponent(row.inspire_r2_key)}` : null,
    wishlistHandle: row.wishlist_handle,
    author: `Member ${(digits.slice(-4) || '0000').padStart(4, '0')}`,
    createdAt: row.created_at,
  };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return d1Error();
  const url = new URL(request.url);
  const drop = url.searchParams.get('drop') ?? NEXT_DROP_THEME.id;
  if (!/^[a-z0-9-]{1,40}$/.test(drop)) return json({ ok: false, error: 'Invalid drop id' }, 400);
  // 4C e2：featured=1 → 精选建议（ops_status=selected 且 approved，最多 2 条，8.5B）
  const featured = url.searchParams.get('featured') === '1';
  const page = Math.max(1, Math.min(100, Number(url.searchParams.get('page') ?? '1') || 1));
  const limit = Math.max(1, Math.min(20, Number(url.searchParams.get('limit') ?? '10') || 10));
  try {
    const counts = await themeCounts(db, drop);
    const theme = { id: NEXT_DROP_THEME.id, title: NEXT_DROP_THEME.title, description: NEXT_DROP_THEME.description, themeTags: NEXT_DROP_THEME.themeTags, open: isSubmissionOpen(), placeholder: !NEXT_DROP_THEME.description && NEXT_DROP_THEME.themeTags.length === 0 };
    // S-2：?mine=1 → 本人建议（任意非 deleted 状态；供编辑入口预填）
    if (url.searchParams.get('mine') === '1') {
      const { actor, degraded } = await resolveActorDetailed(request, env);
      if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
      if (!actor) return json({ ok: false, error: 'Sign in required', needLogin: true }, 401);
      const own = await findOwnSuggestion(db, drop, actor.customerId);
      return json({ ok: true, drop, theme, counts, mine: own && own.status !== 'deleted' ? { id: own.id, body: own.body, tags: safeTags(own.tags), status: own.status, updatedAt: own.updated_at } : null });
    }
    if (featured) {
      const rows = await listFeaturedSuggestions(db, drop, Math.min(2, limit));
      return json({ ok: true, drop, featured: true, theme, counts, suggestions: rows.map(publicShape) });
    }
    const { suggestions, total, hasMore } = await listApprovedSuggestions(db, drop, limit, (page - 1) * limit);
    return json({ ok: true, drop, theme, counts, page, limit, total, hasMore, suggestions: suggestions.map(publicShape) });
  } catch {
    return d1Error();
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return d1Error();
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to submit a suggestion', needLogin: true }, 401);

  const body = (await request.json().catch(() => null)) as {
    requestId?: string;
    dropId?: string;
    body?: string;
    tags?: SuggestionTagSet;
    inspireR2Key?: string;
    wishlistHandle?: string;
  } | null;
  const requestId = typeof body?.requestId === 'string' ? body.requestId.slice(0, 80) : '';
  const text = typeof body?.body === 'string' ? cleanText(body.body.trim()) : '';
  // D-4：dropId 必须等于注册表里当前开放的主题 id，否则 400
  const dropId = typeof body?.dropId === 'string' && body.dropId === NEXT_DROP_THEME.id ? body.dropId : NEXT_DROP_THEME.id;
  if (body?.dropId && body.dropId !== NEXT_DROP_THEME.id) {
    return json({ ok: false, error: 'Unknown theme — suggestions can only be submitted for the current open theme' }, 400);
  }
  if (!requestId) return json({ ok: false, error: 'Missing request id' }, 400);
  if (text.length < 1 || text.length > BODY_MAX) {
    return json({ ok: false, error: `Suggestion must be 1-${BODY_MAX} characters of plain text` }, 400);
  }
  const tags = validateSuggestionTags(body?.tags) ? (body!.tags as SuggestionTagSet) : {};
  // S-4：inspire 图必须来自本人的上传会话（归属校验，防引用他人对象）
  const rawInspire = typeof body?.inspireR2Key === 'string' && body.inspireR2Key.startsWith('community/') && body.inspireR2Key.length <= 200 ? body.inspireR2Key : null;
  let inspireR2Key: string | null = null;
  let inspireMeta: { width: number | null; height: number | null; mime: string } | null = null;
  if (rawInspire) {
    const session = await getUploadSession(env, rawInspire);
    if (!session || session.customerId !== actor.customerId || session.consumed) {
      return json({ ok: false, error: 'The inspiration image is not available. Please re-upload it.' }, 400);
    }
    inspireR2Key = rawInspire;
    inspireMeta = { width: session.width, height: session.height, mime: session.mime };
  }
  const wishlistHandle = typeof body?.wishlistHandle === 'string' && validateHandle(body.wishlistHandle) ? body.wishlistHandle : null;
  if (body?.wishlistHandle && !wishlistHandle) return json({ ok: false, error: 'Invalid wishlist handle' }, 400);
  // 截止时间：服务端回读注册表配置（裁决 9），不信任客户端
  if (!isSubmissionOpen(Date.now())) {
    return json({ ok: false, error: 'The suggestion window is closed for this theme.' }, 410);
  }

  try {
    // 每账号每主题一条：已有（非 deleted）→ 返回既有记录（编辑用 PATCH）
    const existing = await findOwnSuggestion(db, dropId, actor.customerId);
    if (existing) {
      return json({ ok: true, id: existing.id, status: existing.status, duplicate: true, message: 'You already submitted a suggestion for this theme — edit it instead.' });
    }
    // N-6 修复：管理员删除后允许重投——复用旧行 reset 为 pending；旧回复/旧图作废不复用。
    // 走提交限频。同一批里：reset 帖 + 删旧回复 + 删旧图行 + 写审计 + 新图行。
    const deletedRow = await db
      .prepare(`SELECT id FROM drop_theme_suggestions WHERE drop_id = ? AND customer_id = ? AND status = 'deleted'`)
      .bind(dropId, actor.customerId)
      .first<{ id: string }>();
    if (deletedRow) {
      if (await rateLimited(env, `csug:${actor.customerId}`, REQUEST_WINDOW_MS, 5)) {
        return json({ ok: false, error: 'Too many submissions right now. Please try again later.', retryable: true }, 429);
      }
      // 先查旧回复数/旧图数（审计 note 用）
      const oldReplies = await db
        .prepare(`SELECT COUNT(*) AS n FROM comments WHERE target_type = 'drop_theme' AND target_id = ?`)
        .bind(deletedRow.id)
        .first<{ n: number }>();
      const oldImages = await db
        .prepare(`SELECT COUNT(*) AS n FROM community_post_images WHERE post_id = ?`)
        .bind(deletedRow.id)
        .first<{ n: number }>();
      const resubNow = Date.now();
      const discard = discardSuggestionOldContentStatements(db, deletedRow.id);
      const stmts: D1PreparedStatement[] = [
        // 重投：复用旧行 reset 为 pending + 清 ops 字段 + 更新 inspire/wishlist
        db
          .prepare(
            `UPDATE drop_theme_suggestions
             SET body = ?, tags = ?, inspire_r2_key = ?, wishlist_handle = ?, status = 'pending',
                 request_id = ?, updated_at = ?, moderated_at = NULL, moderated_by = NULL, ops_status = NULL, ops_note = NULL
             WHERE id = ? AND customer_id = ?`
          )
          .bind(text, JSON.stringify(tags ?? {}), inspireR2Key, wishlistHandle, requestId, resubNow, resubNow, deletedRow.id, actor.customerId),
        // 作废旧回复
        ...discard.statements,
        // 审计：resubmit_discards_old
        db
          .prepare(
            `INSERT INTO community_moderation_audit (id, entity_type, entity_id, action, actor, note, created_at)
             VALUES (?, 'drop_theme_suggestion', ?, 'resubmit_discards_old', 'author', ?, ?)`
          )
          .bind(
            `cma_${crypto.randomUUID()}`,
            deletedRow.id,
            `discarded ${oldReplies?.n ?? 0} replies and ${oldImages?.n ?? 0} images from previous submission`,
            resubNow
          ),
      ];
      // 新灵感图落 images 行（pending 等审核）
      if (inspireR2Key && inspireMeta) {
        stmts.push(
          insertSuggestionImageStatement(db, {
            id: `img_${crypto.randomUUID()}`,
            suggestionId: deletedRow.id,
            r2Key: inspireR2Key,
            width: inspireMeta.width,
            height: inspireMeta.height,
            mime: inspireMeta.mime,
            now: resubNow,
          })
        );
      }
      await db.batch(stmts);
      // 消费上传会话
      if (inspireR2Key) await deleteUploadSession(env, inspireR2Key).catch(() => undefined);
      return json({ ok: true, id: deletedRow.id, status: 'pending', message: 'Your suggestion was re-submitted and will appear after review.' });
    }
    if (await rateLimited(env, `csug:${actor.customerId}`, REQUEST_WINDOW_MS, 5)) {
      return json({ ok: false, error: 'Too many submissions right now. Please try again later.', retryable: true }, 429);
    }
    const now = Date.now();
    const id = `sug_${crypto.randomUUID()}`;
    await insertPendingSuggestion(db, {
      id,
      dropId,
      customerId: actor.customerId,
      body: text,
      tags,
      inspireR2Key,
      wishlistHandle,
      requestId,
      now,
    });
    // S-4：灵感图落 community_post_images（post_id = 建议 id）——作者可见、approve 后公开；
    // 消费上传会话（防重复引用他人/自己的 key）
    if (inspireR2Key && inspireMeta) {
      try {
        await insertSuggestionImageStatement(db, {
          id: `img_${crypto.randomUUID()}`,
          suggestionId: id,
          r2Key: inspireR2Key,
          width: inspireMeta.width,
          height: inspireMeta.height,
          mime: inspireMeta.mime,
          now,
        }).run();
      } catch {
        /* 图行失败不阻塞建议提交（inspire_r2_key 仍保留在建议行上） */
      }
      await deleteUploadSession(env, inspireR2Key).catch(() => undefined);
    }
    return json({ ok: true, id, status: 'pending', message: 'Your suggestion was submitted and will appear after review.' });
  } catch (e) {
    const msg = (e as Error).message || '';
    if (/unique/i.test(msg)) {
      const own = await findOwnSuggestion(db, dropId, actor.customerId);
      return json({ ok: true, id: own?.id, status: own?.status, duplicate: true });
    }
    return d1Error();
  }
};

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
