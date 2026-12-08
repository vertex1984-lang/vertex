/**
 * 点赞（2026-11-30 第二期，方案 §3.1）。
 * KV key（lead 拍板口径）：
 *   like:{imageId}:{uid} = 1        —— 防重，每账号每图 1 票
 *   likecnt:{imageId}    = 计数字符串 —— 读改写计数（千人级足够）
 *   anonlike:{imageId}   = 游客匿名点击计数（复用收藏漏斗模式，只记数量供转化分析）
 *
 * GET  ?ids=a,b,c          → { ok, counts:{id:n}, liked:{id:true}, degraded? }（liked 仅登录会话返回）
 * POST { imageId }         → 登录：重复点赞=取消（计数-1）；未登录 → 401 { error:'Sign in to like' }
 *                            （401 前顺带记游客匿名点击；SOCIAL_KV 缺失 → 友好降级，绝不 500）
 */
import { corsJson, corsPreflight } from '../_cors';
import { requestIp, verifySessionCookie, type SocialEnv } from './_shared';

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

async function readCount(kv: KVNamespace, imageId: string): Promise<number> {
  return Number((await kv.get(`likecnt:${imageId}`)) || 0);
}

async function writeCount(kv: KVNamespace, imageId: string, n: number): Promise<void> {
  await kv.put(`likecnt:${imageId}`, String(Math.max(0, n)));
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.SOCIAL_KV) return corsJson({ ok: true, degraded: true, counts: {}, liked: {} });
  const ids = (new URL(request.url).searchParams.get('ids') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 60);
  const counts: Record<string, number> = {};
  for (const id of ids) counts[id] = await readCount(env.SOCIAL_KV, id);
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET);
  const liked: Record<string, boolean> = {};
  if (session) {
    for (const id of ids) {
      if (await env.SOCIAL_KV.get(`like:${id}:${session.uid}`)) liked[id] = true;
    }
  }
  return corsJson({ ok: true, counts, liked });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => null)) as { imageId?: unknown } | null;
  const imageId = String(body?.imageId || '').trim().slice(0, 200);
  if (!imageId) return corsJson({ ok: false, error: 'Missing imageId' }, { status: 400 });
  if (!env.SOCIAL_KV) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });

  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET);
  if (!session) {
    // 游客：记匿名点击（漏斗口径，静默）后返回 401 + 登录引导文案
    try {
      const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const key = `anonlike:${imageId}:${day}`;
      await env.SOCIAL_KV.put(key, String(Number((await env.SOCIAL_KV.get(key)) || 0) + 1), { expirationTtl: 30 * 86400 });
    } catch {
      // 计数失败不影响主流程
    }
    return corsJson({ ok: false, error: 'Sign in to like', needLogin: true }, { status: 401 });
  }

  const likeKey = `like:${imageId}:${session.uid}`;
  const existing = await env.SOCIAL_KV.get(likeKey);
  if (existing) {
    await env.SOCIAL_KV.delete(likeKey);
    await writeCount(env.SOCIAL_KV, imageId, (await readCount(env.SOCIAL_KV, imageId)) - 1);
    return corsJson({ ok: true, liked: false, count: await readCount(env.SOCIAL_KV, imageId) });
  }
  await env.SOCIAL_KV.put(likeKey, '1');
  await writeCount(env.SOCIAL_KV, imageId, (await readCount(env.SOCIAL_KV, imageId)) + 1);
  return corsJson({ ok: true, liked: true, count: await readCount(env.SOCIAL_KV, imageId) });
};
