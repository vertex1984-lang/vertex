/**
 * 场景评价（社交三期 2026-12-08 需求2）。
 * KV key（SOCIAL_KV）：
 *   comment:{sceneSlug}:{uid} = { email, text, createdAt }  —— uid=邮箱hash（每人每场景 1 条，重复提交拒绝）
 *   comments:{sceneSlug}      = JSON uid 数组（新→旧倒序索引）
 *   commentcnt:{sceneSlug}    = 计数字符串（卡片角标批量读）
 *
 * GET ?scene={slug}&page={n}   → { ok, comments:[{id,email,text,createdAt}], page, total, hasMore }（倒序，每页10条）
 * GET ?scenes=a,b,c            → { ok, counts:{slug:n} }（角标批量口径）
 * POST { scene, text }         → 登录态校验同 like；纯文本 ≤500 字（双校验，服务端超长拒绝）；
 *                                每人每场景限 1 条（重复 → ok:false 'You have already reviewed this scene'）
 * SOCIAL_KV 缺失 → 友好降级（GET 空/degraded，POST 提示），绝不 500。本期不做删改。
 */
import { corsJson, corsPreflight } from '../_cors';
import { normalizeEmail, verifySessionCookie, type SocialEnv } from './_shared';

interface Env extends SocialEnv {}

const PAGE_SIZE = 10;
const MAX_LEN = 500;
const MAX_COMMENTS_PER_SCENE = 2000;

interface CommentRecord {
  email: string;
  text: string;
  createdAt: string;
}

/** 邮箱脱敏：本地部分保留前 3 字符（不足则保留实际长度）+ ***，域名保留 */
function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  const local = email.slice(0, at);
  return `${local.slice(0, 3)}***${email.slice(at)}`;
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const kv = env.SOCIAL_KV;
  const url = new URL(request.url);

  // 批量评论数（卡片角标）：?scenes=a,b,c
  const scenesParam = url.searchParams.get('scenes');
  if (scenesParam !== null) {
    const slugs = scenesParam
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 120);
    const counts: Record<string, number> = {};
    if (!kv) return corsJson({ ok: true, degraded: true, counts: {} });
    for (const slug of slugs) {
      counts[slug] = Number((await kv.get(`commentcnt:${slug}`)) || 0);
    }
    return corsJson({ ok: true, counts });
  }

  const scene = (url.searchParams.get('scene') || '').trim().toLowerCase().slice(0, 120);
  const page = Math.max(1, Number(url.searchParams.get('page') || '1') || 1);
  if (!scene) return corsJson({ ok: false, error: 'Missing scene' }, { status: 400 });
  if (!kv) return corsJson({ ok: true, degraded: true, comments: [], page, total: 0, hasMore: false });

  const indexRaw = await kv.get(`comments:${scene}`);
  const ids: string[] = indexRaw ? (JSON.parse(indexRaw) as string[]) : [];
  const start = (page - 1) * PAGE_SIZE;
  const pageIds = ids.slice(start, start + PAGE_SIZE);
  const comments: Array<{ id: string; email: string; text: string; createdAt: string }> = [];
  for (const id of pageIds) {
    const raw = await kv.get(`comment:${scene}:${id}`);
    if (!raw) continue;
    try {
      const rec = JSON.parse(raw) as CommentRecord;
      comments.push({ id, email: maskEmail(rec.email || ''), text: String(rec.text || ''), createdAt: rec.createdAt || '' });
    } catch {
      // 脏数据跳过，不让单条坏记录阻塞列表
    }
  }
  return corsJson({
    ok: true,
    comments,
    page,
    total: ids.length,
    hasMore: start + PAGE_SIZE < ids.length,
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => null)) as { scene?: unknown; text?: unknown } | null;
  const scene = String(body?.scene || '').trim().toLowerCase().slice(0, 120);
  // 双校验服务端侧：\r\n 归一为 \n 后 ≤500 字符，超长拒绝（前端 maxLength 已截断，正常到不了这）
  const text = String(body?.text || '').replace(/\r\n/g, '\n').trim().slice(0, MAX_LEN + 1);
  if (!scene) return corsJson({ ok: false, error: 'Missing scene' }, { status: 400 });
  if (!text) return corsJson({ ok: false, error: 'Please write something first' }, { status: 400 });
  if (text.length > MAX_LEN) return corsJson({ ok: false, error: 'Reviews are limited to 500 characters' }, { status: 400 });
  if (!env.SOCIAL_KV) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });

  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env);
  if (!session) {
    return corsJson({ ok: false, error: 'Sign in to post a review', needLogin: true }, { status: 401 });
  }

  const uid = session.uid;
  const key = `comment:${scene}:${uid}`;
  if (await env.SOCIAL_KV.get(key)) {
    return corsJson({ ok: false, error: 'You have already reviewed this scene' }, { status: 200 });
  }

  const rec: CommentRecord = {
    email: normalizeEmail(session.email),
    text,
    createdAt: new Date().toISOString(),
  };

  // 索引倒序 + 计数（读改写；千人级并发窗口可接受，与 like 同口径）
  const indexRaw = await env.SOCIAL_KV.get(`comments:${scene}`);
  const ids: string[] = indexRaw ? (JSON.parse(indexRaw) as string[]) : [];
  if (!ids.includes(uid)) {
    ids.unshift(uid);
    if (ids.length > MAX_COMMENTS_PER_SCENE) ids.length = MAX_COMMENTS_PER_SCENE;
  }
  await env.SOCIAL_KV.put(key, JSON.stringify(rec));
  await env.SOCIAL_KV.put(`comments:${scene}`, JSON.stringify(ids));
  await env.SOCIAL_KV.put(`commentcnt:${scene}`, String(ids.length));

  return corsJson({
    ok: true,
    comment: { id: uid, email: maskEmail(rec.email), text: rec.text, createdAt: rec.createdAt },
    total: ids.length,
  });
};
