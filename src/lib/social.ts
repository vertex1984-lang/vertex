/* ============================================================================
 * 社交前端封装（P0 2026-12-15 重写）。
 * 旧邮箱 OTP 轻账号（mk_session JWT）已退役：auth-request/auth-verify 服务端返回 410，
 * mk_session 永不再签发。唯一买家身份 = verified Shopify Customer Accounts。
 * 本文件仅保留兼容封装；新代码请直接用 @/lib/shopify-auth。
 * ========================================================================== */

import { getShopifyStatus, shopifyLogout } from '@/lib/shopify-auth';

export interface SocialMe {
  loggedIn: boolean;
  /** = verified Shopify customerId（不再有独立 uid） */
  uid?: string;
  email?: string;
  unavailable?: boolean;
}

/** 当前账号（未登录 loggedIn:false；临时故障 unavailable:true，由 UI 给重试） */
export async function socialMe(): Promise<SocialMe> {
  const s = await getShopifyStatus();
  return {
    loggedIn: s.loggedIn === true,
    uid: s.customerId,
    email: s.email,
    unavailable: s.unavailable,
  };
}

const RETIRED = { ok: false as const, error: 'Email code sign-in has been retired. Please use Sign in with Shopify.' };

/** @deprecated P0：OTP 已退役（服务端 410） */
export async function requestOtp(_email: string): Promise<{ ok: true; devMode?: boolean; devCode?: string } | { ok: false; error: string }> {
  void _email;
  return RETIRED;
}

/** @deprecated P0：OTP 已退役（服务端 410） */
export async function verifyOtp(
  _email: string,
  _code: string
): Promise<{ ok: true; email?: string; isNew?: boolean } | { ok: false; error: string }> {
  void _email;
  void _code;
  return RETIRED;
}

/** 退出 = Shopify 统一登出（POST 同源校验；降级时本地登出） */
export async function socialLogout(): Promise<void> {
  const r = await shopifyLogout();
  if (r.ok && typeof window !== 'undefined') {
    window.location.href = r.logoutUrl || '/account/?logout=local';
  }
}
