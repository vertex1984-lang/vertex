/**
 * GET /api/social/me —— 当前轻账号会话（第二期轻账号）。
 * 返回 { loggedIn, uid?, email? }；未登录也返回 200（前端静默判断，避免控制台噪音）。
 * SOCIAL_JWT_SECRET 留空 = 会话体系降级，恒 loggedIn:false。
 */
import { corsJson, corsPreflight } from '../_cors';
import { verifySessionCookie, type SocialEnv } from './_shared';

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET);
  if (!session) return corsJson({ ok: true, loggedIn: false });
  return corsJson({ ok: true, loggedIn: true, uid: session.uid, email: session.email });
};
