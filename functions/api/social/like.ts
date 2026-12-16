/**
 * 点赞（2026-12-07 完整版定稿：**登录才计数**——匿名点击不再服务端计数，
 * 未登录由前端本地预点（localStorage）、登录后由前端补记（replay pending））。
 * KV key（SOCIAL_KV）：
 *   like:{imageId}:{uid} = 1        —— 防重，每账号每图 1 票
 *   likecnt:{imageId}    = 计数字符串 —— 读改写计数（千人级足够）
 *
 * GET  ?ids=a,b,c          → { ok, counts:{id:n}, liked:{id:true}, degraded? }（liked 仅登录会话返回）
 * GET  ?mine=1             → { ok, ids:[...] }（当前登录账号赞过的 imageId 列表，/account 展示用）
 * POST { imageId, mode? }  → 登录：重复点赞=取消（计数-1）；未登录 → 401 { error:'Sign in to like' }
 *                            （401 前顺带记游客匿名点击；SOCIAL_KV 缺失 → 友好降级，绝不 500）
 *                            mode='replay'：补记语义（跨设备幂等）——已赞=直接成功返回（不 toggle 取消），
 *                            修复 P2 盲点：A 设备补记后 B 设备残留队列 replay 会误取消
 */
import { corsJson, corsPreflight } from '../_cors';
import { verifySessionCookie, type SocialEnv } from './_shared';

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

async function readCount(kv: KVNamespace, imageId: string): Promise<number> {
  return Number((await kv.get(`likecnt:${imageId}`)) || 0);
}

async function writeCount(kv: KVNamespace, imageId: string, n: number): Promise<void> {
  await kv.put(`likecnt:${imageId}`, String(Math.max(0, n)));
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.SOCIAL_KV) return corsJson({ ok: true, degraded: true, counts: {}, liked: {}, ids: [] });
  const url = new URL(request.url);
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET);

  // mine=1：当前账号的点赞清单（/account 展示）
  if (url.searchParams.has('mine')) {
    if (!session) return corsJson({ ok: true, ids: [] });
    const ids: string[] = [];
    const prefix = `like:`;
    let cursor: string | undefined;
    do {
      const page = await env.SOCIAL_KV.list({ prefix, cursor, limit: 500 });
      for (const k of page.keys) {
        if (k.name.endsWith(`:${session.uid}`)) {
          ids.push(k.name.slice(prefix.length, k.name.length - session.uid.length - 1));
        }
      }
      cursor = page.list_complete ? undefined : (page as { cursor?: string }).cursor;
    } while (cursor);
    return corsJson({ ok: true, ids });
  }

  const ids = (url.searchParams.get('ids') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 60);
  const counts: Record<string, number> = {};
  for (const id of ids) counts[id] = await readCount(env.SOCIAL_KV, id);
  const liked: Record<string, boolean> = {};
  if (session) {
    for (const id of ids) {
      if (await env.SOCIAL_KV.get(`like:${id}:${session.uid}`)) liked[id] = true;
    }
  }
  return corsJson({ ok: true, counts, liked });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => null)) as { imageId?: unknown; mode?: unknown } | null;
  const imageId = String(body?.imageId || '').trim().slice(0, 200);
  const replay = body?.mode === 'replay';
  if (!imageId) return corsJson({ ok: false, error: 'Missing imageId' }, { status: 400 });
  if (!env.SOCIAL_KV) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });

  // 完整版定稿：登录才计数。未登录 → 401（前端本地预点 + 登录后补记）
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
    // replay 语义：已赞 = 幂等成功（不 toggle 取消，修跨设备残留队列误取消盲点）
    if (replay) return corsJson({ ok: true, liked: true, count: await readCount(env.SOCIAL_KV, imageId), replayed: true });
    await env.SOCIAL_KV.delete(likeKey);
    await writeCount(env.SOCIAL_KV, imageId, (await readCount(env.SOCIAL_KV, imageId)) - 1);
    return corsJson({ ok: true, liked: false, count: await readCount(env.SOCIAL_KV, imageId) });
  }
  await env.SOCIAL_KV.put(likeKey, '1');
  await writeCount(env.SOCIAL_KV, imageId, (await readCount(env.SOCIAL_KV, imageId)) + 1);
  return corsJson({ ok: true, liked: true, count: await readCount(env.SOCIAL_KV, imageId) });
};
