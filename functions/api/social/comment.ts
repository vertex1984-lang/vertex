/**
 * POST/GET /api/social/comment —— P2 评论绑定 verified customerId（2026-12-15）。
 *
 * - POST {sceneSlug, rating?, body}：登录买家 → comment:{sceneSlug}:{customerId}
 *   存 pending（**UGC 正式发布仍是 gate**：无发布端点，前端不出评论区，仅入库待审）。
 * - 游客：沿用 P0 匿名审核口径（ReviewFormModal → makimoo-admin），本端点对游客
 *   返回 200 loggedIn:false，不伪造身份。
 * - GET ?sceneSlug=：只返回当前 verified 买家自己的评论（不读他人）。
 * 全程 sameOriginGuard + verified 会话，无 caller-supplied customerId。
 */
import { corsJson, corsPreflight } from '../_cors';
import { commentKey, gateActor, readJson, writeJson, type SocialStoreEnv } from './_social-store';

interface Env extends SocialStoreEnv {}

interface CommentDoc {
  customerId: string;
  sceneSlug: string;
  rating: number | null;
  body: string;
  status: 'pending';
  createdAt: string;
}

const MAX_BODY = 2000;
const SLUG_RE = /^[A-Za-z0-9_-]{1,120}$/;

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const { actor, early } = await gateActor(request, env);
  if (early) return early;
  const slug = (new URL(request.url).searchParams.get('sceneSlug') || '').trim();
  if (!SLUG_RE.test(slug)) return corsJson({ ok: false, error: 'Invalid sceneSlug' }, { status: 400 });
  const doc = await readJson<CommentDoc>(env.SOCIAL_KV!, commentKey(slug, actor!.id));
  return corsJson({ ok: true, loggedIn: true, comment: doc && doc.status === 'pending' ? doc : null });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const { actor, early } = await gateActor(request, env);
  if (early) return early;
  const body = (await request.json().catch(() => null)) as { sceneSlug?: unknown; rating?: unknown; body?: unknown } | null;
  const slug = String(body?.sceneSlug || '').trim();
  const text = String(body?.body || '').trim().slice(0, MAX_BODY);
  if (!SLUG_RE.test(slug) || !text) return corsJson({ ok: false, error: 'Invalid sceneSlug or empty body' }, { status: 400 });
  const ratingRaw = Number(body?.rating);
  const rating = Number.isFinite(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5 ? Math.round(ratingRaw) : null;
  const doc: CommentDoc = {
    customerId: actor!.id,
    sceneSlug: slug,
    rating,
    body: text,
    status: 'pending', // UGC 发布 gate：绝不直接公开
    createdAt: new Date().toISOString(),
  };
  const saved = await writeJson(env.SOCIAL_KV!, commentKey(slug, actor!.id), doc);
  if (!saved) return corsJson({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, { status: 503 });
  return corsJson({ ok: true, loggedIn: true, comment: { sceneSlug: doc.sceneSlug, rating: doc.rating, status: doc.status } });
};

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();
