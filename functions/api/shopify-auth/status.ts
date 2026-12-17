/**
 * GET /api/shopify-auth/status —— 统一登录态（只认 Shopify Customer Accounts）。
 * 恒 200：未配置/未登录/会话失效均 loggedIn:false；临期 access token 服务端自动刷新。
 * 旧 mk_session cookie 存在即清除（旧 JWT 不再鉴权，顺带清理）。
 * 响应只含 customerId/email/displayName，绝不下发 access/refresh token。
 */
import { clearSessionCookieHeader, hasLegacySessionCookie } from '../social/_shared';
import {
  authJson,
  clearShopifySessionCookieHeader,
  readCookie,
  readShopifySessionDetailed,
  SHOPIFY_SESSION_COOKIE,
  type ShopifyAuthEnv,
} from './_shopify-auth';

interface Env extends ShopifyAuthEnv {}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const configured = !!(env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID && env.SOCIAL_KV);
  if (!configured) return authJson({ ok: true, loggedIn: false, configured: false });

  const result = await readShopifySessionDetailed(request, env);
  if (result.status === 'degraded') {
    // 临时故障（refresh 网络/5xx、KV 异常）：会话与 cookie 全部保留，明确 unavailable 可重试
    return authJson({ ok: true, loggedIn: false, configured: true, unavailable: true });
  }
  if (result.status !== 'ok') {
    const setCookies: string[] = [];
    if (readCookie(request, SHOPIFY_SESSION_COOKIE)) setCookies.push(clearShopifySessionCookieHeader());
    if (hasLegacySessionCookie(request)) setCookies.push(clearSessionCookieHeader());
    return authJson({ ok: true, loggedIn: false, configured: true }, { setCookies });
  }
  const { sess } = result;
  return authJson({
    ok: true,
    loggedIn: true,
    configured: true,
    provider: 'shopify',
    customerId: sess.customerId,
    email: sess.email,
    displayName: sess.displayName,
    expiresAt: sess.expiresAt,
  });
};
