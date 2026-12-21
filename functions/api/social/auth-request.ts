/**
 * POST /api/social/auth-request —— 已退役（2026-12-15 P0）。
 * 邮箱 OTP 轻账号登录整体下线：唯一登录入口 = Shopify Customer Accounts
 * （GET /api/shopify-auth/start）。不再生成/发送验证码，不再签发任何旧会话。
 * 保留端点仅为给旧客户端友好提示，避免 404/500。
 */
import { corsJson, corsPreflight } from '../_cors';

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
    { status: 410 }
  );
