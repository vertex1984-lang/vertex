/**
 * GET /api/social/me —— 社交身份（P0：仅 verified Shopify customerId）。
 * 未登录：loggedIn:false；发现旧 mk_session cookie 即清除（旧 JWT 不再鉴权）。
 * 登录：返回 customerId/email/provider=shopify（token 永不下发）。
 */
import { corsJson, corsPreflight } from '../_cors';
import { clearSessionCookieHeader, hasLegacySessionCookie, type SocialEnv } from './_shared';
import { resolveActor, type ShopifyAuthEnv } from '../shopify-auth/_shopify-auth';

interface Env extends SocialEnv, ShopifyAuthEnv {}

export const onRequestOptions: PagesFunction<Env> = () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const actor = await resolveActor(request, env);
  if (actor) {
    return corsJson({ loggedIn: true, provider: 'shopify', customerId: actor.customerId, email: actor.email });
  }
  return corsJson(
    { loggedIn: false },
    hasLegacySessionCookie(request) ? { headers: { 'Set-Cookie': clearSessionCookieHeader() } } : undefined
  );
};
