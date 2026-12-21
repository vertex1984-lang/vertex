/**
 * POST /api/social/auth-logout —— 旧轻账号登出（已退役，410 口径统一）。
 * 旧 mk_session 为无状态 JWT，服务端无可删记录；统一登出请用
 * /api/shopify-auth/logout（删 KV 会话 + 清 cookie + Shopify end-session）。
 * 本端点仅保留旧 cookie 清理语义，POST 过同源校验，状态码 410（与 OTP/云心愿单退役一致）。
 */
import { corsJson, corsPreflight, sameOriginGuard } from '../_cors';
import { clearSessionCookieHeader } from './_shared';

interface Env {}

export const onRequestOptions: PagesFunction<Env> = () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = ({ request }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  return corsJson(
    { ok: false, error: 'This sign-in method has been retired. Use Shopify Account sign-in.', code: 'RETIRED' },
    { status: 410, headers: { 'Set-Cookie': clearSessionCookieHeader() } }
  );
};
