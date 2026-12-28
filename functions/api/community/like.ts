/**
 * POST/DELETE /api/community/like —— 内容点赞（4C 步骤 b，方案 8.4）。
 *
 * - 目标白名单：community_post（approved 才可赞）/ drop_theme_suggestion（approved 才可赞）；
 * - 登录必发 + sameOriginGuard + KV 限频 30/10min；
 * - POST 幂等（UNIQUE 用户+目标，重复 → 200 liked:true 不重复计数）；
 * - like_count 冗余随每次操作重算（recountLikesStatement 同批语义；后台可重算——lead 裁决 4）；
 * - 与商品 wanted 完全分离：不触碰 wishlist/NotifyMe 任何数据。
 */
import { sameOriginGuard } from '../_cors';
import { resolveActorDetailed } from '../shopify-auth/_shopify-auth';
import { json, rateLimited, type CommunityEnv } from './_http';
import {
  addLikeStatement,
  getSuggestionById,
  getPostById,
  hasLiked,
  recountLikesStatement,
  removeLikeStatement,
  requireCommunityD1,
} from './_community-d1';

interface Env extends CommunityEnv {}

const TARGETS = ['community_post', 'drop_theme_suggestion'] as const;
type Target = (typeof TARGETS)[number];

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

async function resolveTarget(
  env: CommunityEnv,
  targetType: string,
  targetId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = env.SOCIAL_D1;
  if (!db) return { ok: false, error: 'unavailable' };
  if (targetType === 'community_post') {
    if (!/^post_[a-z0-9-]{1,80}$/.test(targetId)) return { ok: false, error: 'Invalid like target' };
    const post = await getPostById(db, targetId);
    if (!post || post.status !== 'approved') return { ok: false, error: 'Like target is not available' };
    return { ok: true };
  }
  if (targetType === 'drop_theme_suggestion') {
    if (!/^sug_[a-z0-9-]{1,80}$/.test(targetId)) return { ok: false, error: 'Invalid like target' };
    const sug = await getSuggestionById(db, targetId);
    if (!sug || sug.status !== 'approved') return { ok: false, error: 'Like target is not available' };
    return { ok: true };
  }
  return { ok: false, error: 'Invalid like target' };
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return json({ ok: false, error: 'Community is temporarily unavailable. Please try again later.', retryable: true }, 503);
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to like', needLogin: true }, 401);
  const body = (await request.json().catch(() => null)) as { targetType?: string; targetId?: string } | null;
  const targetType = body?.targetType ?? '';
  const targetId = (body?.targetId ?? '').trim();
  if (!(TARGETS as readonly string[]).includes(targetType) || !targetId) {
    return json({ ok: false, error: 'Invalid like target' }, 400);
  }
  try {
    const t = await resolveTarget(env, targetType, targetId);
    if (!t.ok) return json({ ok: false, error: t.error }, 400);
    if (await rateLimited(env, `clike:${actor.customerId}`, 10 * 60 * 1000, 30)) {
      return json({ ok: false, error: 'Too many likes right now. Please try again later.', retryable: true }, 429);
    }
    // S-3：插入与计数重算同一 D1 batch（recount 失败整体回滚，杜绝漂移）
    const insert = addLikeStatement(db, {
      id: `like_${crypto.randomUUID()}`,
      targetType,
      targetId,
      customerId: actor.customerId,
      now: Date.now(),
    });
    const statements: D1PreparedStatement[] = [insert];
    if (targetType === 'community_post') statements.push(recountLikesStatement(db, targetId));
    const results = await db.batch(statements);
    const inserted = ((results[0]?.meta as { changes?: number } | undefined)?.changes ?? 0) > 0;
    return json({ ok: true, liked: true, duplicate: !inserted });
  } catch (eLike) {
    if (process.env.COMMUNITY_DEBUG) console.log('  [debug] like batch err:', (eLike as Error).message);
    return json({ ok: false, error: 'Community is temporarily unavailable. Please try again later.', retryable: true }, 503);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return json({ ok: false, error: 'Community is temporarily unavailable. Please try again later.', retryable: true }, 503);
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to manage your likes', needLogin: true }, 401);
  const url = new URL(request.url);
  const targetType = url.searchParams.get('target_type') ?? '';
  const targetId = (url.searchParams.get('target_id') ?? '').trim();
  if (!(TARGETS as readonly string[]).includes(targetType) || !targetId) {
    return json({ ok: false, error: 'Invalid like target' }, 400);
  }
  try {
    // D-3（4C 验收）：DELETE 与 POST 同校验（目标存在且 approved）+ 同限频
    const t = await resolveTarget(env, targetType, targetId);
    if (!t.ok) return json({ ok: false, error: t.error }, 400);
    if (await rateLimited(env, `clike:${actor.customerId}`, 10 * 60 * 1000, 30)) {
      return json({ ok: false, error: 'Too many likes right now. Please try again later.', retryable: true }, 429);
    }
    // S-3：删除与计数重算同一 D1 batch
    const statements: D1PreparedStatement[] = [removeLikeStatement(db, targetType, targetId, actor.customerId)];
    if (targetType === 'community_post') statements.push(recountLikesStatement(db, targetId));
    const results = await db.batch(statements);
    const removed = ((results[0]?.meta as { changes?: number } | undefined)?.changes ?? 0) > 0;
    return json({ ok: true, liked: false, removed });
  } catch {
    return json({ ok: false, error: 'Community is temporarily unavailable. Please try again later.', retryable: true }, 503);
  }
};
