/**
 * GET /api/shopify-auth/start —— 发起 Shopify Customer Accounts 登录。
 * query: returnTo（仅站内路径，白名单 sanitize）
 * 流程：PKCE(S256) + state（KV 10 分钟单次 + HttpOnly cookie 双绑定，防 login CSRF/
 * session swapping）+ nonce → 302 Shopify authorization_endpoint（locale=en）。
 * 降级：env/discovery 缺失 → 302 /account/?auth=unconfigured|unavailable（不 500）。
 */
import {
  authJson,
  clearOauthStateCookieHeader,
  oauthStateCookieHeader,
  pkcePair,
  randomId,
  redirect,
  sanitizeReturnTo,
  saveOauthState,
  shopifyDiscovery,
  type ShopifyAuthEnv,
} from './_shopify-auth';

interface Env extends ShopifyAuthEnv {}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const origin = new URL(request.url).origin;
  if (!env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID || !env.SOCIAL_KV) {
    return redirect(`${origin}/account/?auth=unconfigured`);
  }
  const returnTo = sanitizeReturnTo(new URL(request.url).searchParams.get('returnTo'));
  let disc;
  try {
    disc = await shopifyDiscovery(env);
  } catch {
    return redirect(`${origin}/account/?auth=unavailable`);
  }
  const { verifier, challenge } = await pkcePair();
  const state = randomId(32);
  const nonce = randomId(32);
  // KV 写入失败 → unavailable 降级（fail-closed：无 state 落盘绝不发 302 授权）
  try {
    await saveOauthState(env, state, { verifier, nonce, returnTo, createdAt: Date.now(), origin });
  } catch {
    return redirect(`${origin}/account/?auth=unavailable`);
  }

  const url = new URL(disc.authorization_endpoint);
  url.searchParams.set('client_id', env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', `${origin}/api/shopify-auth/callback`);
  url.searchParams.set('scope', 'openid email customer-account-api:full');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('locale', 'en');
  return redirect(url.toString(), [oauthStateCookieHeader(state)]);
};

// 非 GET 一律 405（导航端点）
export const onRequestPost: PagesFunction = async () => authJson({ ok: false, error: 'Method not allowed' }, { status: 405 });
