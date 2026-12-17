/**
 * POST /api/social/auth-verify —— 已退役（2026-12-15 P0）。
 * 不再校验 OTP、不再 upsert acct:{uid}、不再签发 mk_session（旧 HS256 JWT 已失效，
 * 且旧会话一律不得作为买家身份）。唯一登录 = Shopify Customer Accounts。
 * 返回时顺带清除旧 cookie，帮助老浏览器完成清理。
 */
import { corsJson, corsPreflight } from '../_cors';
import { clearSessionCookieHeader } from './_shared';

interface Env {}

export const onRequestOptions: PagesFunction<Env> = () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = () =>
  corsJson(
    {
      ok: false,
      retired: true,
      needShopify: true,
      error: 'Email-code sign-in has been retired. Please use "Sign in with your Makimoo account".',
    },
    { status: 410, headers: { 'Set-Cookie': clearSessionCookieHeader() } }
  );
