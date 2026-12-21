/**
 * GET /api/shopify-auth/callback —— OAuth 回调。
 * 安全：state = query + HttpOnly cookie + KV 三方一致（绑定发起浏览器，防 login CSRF/
 * session swapping），KV 单次消费（重放/过期/伪造 → 400）；PKCE code_verifier 换 token；
 * id_token 走 JWKS 验签（iss/aud/exp/nonce）；customerId 经 Customer Account API 获取。
 * 成功：建 opaque 会话（token 只存 KV）、写 authmap 审计、清 OAuth/legacy cookie、
 * 302 到 KV 中白名单 returnTo。token/API 失败 → 友好回 /account/?auth=failed。
 */
import { clearSessionCookieHeader } from '../social/_shared';
import {
  authJson,
  clearOauthStateCookieHeader,
  consumeOauthState,
  createShopifySession,
  fetchShopifyCustomer,
  recordAuthMap,
  redirect,
  sanitizeReturnTo,
  shopifyDiscovery,
  shopifySessionCookieHeader,
  shopifyTokenRequest,
  verifyIdToken,
  type ShopifyAuthEnv,
} from './_shopify-auth';

interface Env extends ShopifyAuthEnv {}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const origin = new URL(request.url).origin;
  const url = new URL(request.url);
  const fail = (reason: string) =>
    redirect(`${origin}/account/?auth=${reason}`, [clearOauthStateCookieHeader()]);

  if (!env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID || !env.SOCIAL_KV) return fail('unconfigured');
  if (url.searchParams.get('error')) return fail('denied');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !state) {
    return authJson({ ok: false, error: 'Invalid callback: missing code or state.' }, { status: 400 });
  }
  // KV 故障 → unavailable 降级而非 500（fail-closed：读不到 state 一律拒绝授权）
  let rec: Awaited<ReturnType<typeof consumeOauthState>>;
  try {
    rec = await consumeOauthState(request, env, state);
  } catch {
    return redirect(`${origin}/account/?auth=unavailable`, [clearOauthStateCookieHeader()]);
  }
  if (!rec || rec.origin !== origin) {
    // state 无效/重放/过期，或回调 origin 与发起事务 origin 不一致（防跨 origin 混用）
    return authJson(
      { ok: false, error: 'Sign-in session is invalid, expired or already used. Please start again.' },
      { status: 400, setCookies: [clearOauthStateCookieHeader()] }
    );
  }

  let stage: 'discovery' | 'token' | 'id-token' | 'customer' | 'session' = 'discovery';
  try {
    const disc = await shopifyDiscovery(env);
    // mix-up 防护：授权响应 iss 参数必须与 discovery issuer 完全一致；
    // discovery 声明 authorization_response_iss_parameter_supported=true 时 iss 缺失同样拒绝。
    const issParam = url.searchParams.get('iss');
    if (issParam !== null && issParam !== disc.issuer) {
      return authJson(
        { ok: false, error: 'Sign-in issuer mismatch. Please start again.' },
        { status: 400, setCookies: [clearOauthStateCookieHeader()] }
      );
    }
    if (disc.authorization_response_iss_parameter_supported && issParam === null) {
      return authJson(
        { ok: false, error: 'Sign-in response is missing the issuer parameter. Please start again.' },
        { status: 400, setCookies: [clearOauthStateCookieHeader()] }
      );
    }
    stage = 'token';
    const tok = await shopifyTokenRequest(env, disc.token_endpoint, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${rec.origin}/api/shopify-auth/callback`,
      code_verifier: rec.verifier,
    });
    stage = 'id-token';
    await verifyIdToken(env, disc, tok.id_token, rec.nonce);
    stage = 'customer';
    const customer = await fetchShopifyCustomer(disc.graphql_api, tok.access_token!);
    const now = Date.now();
    stage = 'session';
    const sid = await createShopifySession(env, {
      customerId: customer.id,
      email: customer.email,
      displayName: customer.displayName,
      accessToken: tok.access_token!,
      refreshToken: tok.refresh_token,
      idToken: tok.id_token, // 仅 KV；logout id_token_hint 用
      expiresAt: now + (tok.expires_in || 7200) * 1000,
      createdAt: new Date(now).toISOString(),
    });
    // 登录审计（P3 迁移依据）；写失败不阻断登录，但必须留痕
    try {
      await recordAuthMap(env, customer.id, customer.email);
    } catch (e) {
      console.warn('authmap write failed for customer', customer.id, (e as Error).message);
    }
    return redirect(`${rec.origin}${sanitizeReturnTo(rec.returnTo)}`, [
      shopifySessionCookieHeader(sid),
      clearOauthStateCookieHeader(),
      clearSessionCookieHeader(), // 旧 JWT 会话 cookie 一并清除
    ]);
  } catch (e) {
    console.error(`shopify-auth callback failed at ${stage}:`, (e as Error).message); // 不记录 code/token
    return redirect(`${origin}/account/?auth=failed&reason=${stage}`, [clearOauthStateCookieHeader()]);
  }
};
