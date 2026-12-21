/**
 * 社交元素共用工具。
 *
 * ⚠️ 2026-12-15 P0 安全口径（lead 最终拍板）：
 * - 唯一买家身份 = verified Shopify customerId（见 ../shopify-auth/_shopify-auth.ts）。
 * - 旧轻账号（邮箱 OTP + mk_session HS256 JWT + email-hash uid）**整体退役**：
 *   signSession / verifySessionCookie 已删除，任何 mk_session 值（含旧 JWT）都不再
 *   通过任何鉴权；me/status 发现旧 cookie 即清除。旧数据只在 P3 经审核迁移。
 * - 本文件保留：cookie 清理、email 规范化与 emailToUid（P3 迁移重算用）、
 *   OTP/限频/发信 helper（历史参考；OTP 端点已退役，勿再用于签发会话）。
 *
 * **留空降级铁律**：SOCIAL_KV 未配置时接口友好提示（{ ok:false }），绝不 500。
 */
import { corsJson } from '../_cors';
import { resolveActor } from '../shopify-auth/_shopify-auth';

export interface SocialEnv {
  /** 领导在 CF 后台绑定（KV namespace SOCIAL_KV）；未绑定 = 社交功能整体降级 */
  SOCIAL_KV?: KVNamespace;
  /** 长期积分、权益与社交业务记录（店主 D1 绑定；未绑定时积分功能降级）。
   *  P0 口径：D1 是业务记录唯一来源，KV 只存会话/OAuth state/OTP/限频/缓存。 */
  SOCIAL_D1?: D1Database;
  /** 积分功能总开关；仅显式设为 1 时开放（权益开关不因账号上线自动开启） */
  POINTS_ENABLED?: string;
  /** 注册奖励另需显式开启，防止旧 KV 配置自动生效 */
  SIGNUP_BONUS_ENABLED?: string;
  /** 显式本地管理测试开关；生产不得配置 */
  LOCAL_ADMIN_TEST_ENABLED?: string;
  /** Resend API key（OTP 已退役；保留供后续通知类邮件复用） */
  RESEND_API_KEY?: string;
  /** @deprecated 旧 HS256 JWT 密钥。P0 起无任何代码读取；旧 JWT 一律失效。 */
  SOCIAL_JWT_SECRET?: string;
  /** 发信 from（默认 Resend 沙箱 onboarding@resend.dev） */
  SOCIAL_MAIL_FROM?: string;
}

/**
 * 兼容垫片（2026-12-17 D1 合并）：店主分支的 comments / email-bind / email-unbind /
 * order-claim / orders / points / points-admin / points/earn 仍按旧签名调用
 * `verifySessionCookie(request, jwtSecret)` 取 `{ uid, email }`。这些端点归属店主 D1 范围
 * 我们不改，故保留同名导出，**内部只走 verified Shopify 会话**（resolveActor）：
 * - 旧 mk_session HS256 JWT 一律返回 null（旧 OTP 已退役，不再鉴权）；
 * - `uid` 字段 = Shopify customerId（统一身份），不再是邮箱 hash；
 * - `_jwtSecret` 参数仅为签名兼容，不读取、不使用。
 * ⚠️ 旧端点若把 uid 当 16 位邮箱 hash 做校验/前缀展示，接统一会话后语义已变，
 *    需店主在接入 verifyBuyer() 时一并复核（见交付报告"需 owner 确认"）。
 * 第三参 `env`：调用点改为 `verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env)`
 * 传入绑定（SOCIAL_KV）。未传时无法读会话 → 返回 null（fail-closed，绝不放行）。
 */
export async function verifySessionCookie(
  request: Request,
  _jwtSecret: string | undefined,
  env?: { SOCIAL_KV?: KVNamespace }
): Promise<{ uid: string; email: string } | null> {
  if (!env?.SOCIAL_KV) return null;
  const actor = await resolveActor(request, env as Parameters<typeof resolveActor>[1]);
  return actor ? { uid: actor.id, email: actor.email } : null;
}

export const SESSION_COOKIE = 'mk_session';

/** KV 未绑定 / 配置缺失的统一降级响应（友好提示，非 5xx） */
export function configMissing(what: string): Response {
  return corsJson({ ok: false, error: 'Coming soon — this feature is being set up', missing: what }, { status: 200 });
}

/** 旧 mk_session cookie 是否存在（仅用于清理，绝不用于鉴权） */
export function hasLegacySessionCookie(request: Request): boolean {
  return (request.headers.get('Cookie') || '')
    .split(';')
    .some((s) => s.trim().startsWith(`${SESSION_COOKIE}=`) && s.trim().length > SESSION_COOKIE.length + 1);
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** uid = email sha256 前 16 位（仅供 P3 审核后迁移重算；不是买家身份） */
export async function emailToUid(email: string): Promise<string> {
  const data = new TextEncoder().encode(normalizeEmail(email));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** 生成 6 位数字 OTP（历史 helper，OTP 登录已退役） */
export function generateOtp(): string {
  const buf = new Uint8Array(3);
  crypto.getRandomValues(buf);
  const n = ((buf[0] << 16) | (buf[1] << 8) | buf[2]) % 1000000;
  return String(n).padStart(6, '0');
}

const OTP_DAILY_IP_LIMIT = 5;

/** 同 IP 日限频（历史 helper，OTP 登录已退役；保留供后续邮件类功能复用） */
export async function checkIpRateLimit(kv: KVNamespace, ip: string): Promise<{ allowed: boolean; remaining: number }> {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const key = `rl:${ip}:${day}`;
  const current = Number((await kv.get(key)) || 0);
  if (current >= OTP_DAILY_IP_LIMIT) return { allowed: false, remaining: 0 };
  await kv.put(key, String(current + 1), { expirationTtl: 86400 });
  return { allowed: true, remaining: OTP_DAILY_IP_LIMIT - current - 1 };
}

/** 请求方 IP（CF-Connecting-Ip，本地/代理兜底 x-forwarded-for 首段） */
export function requestIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown'
  );
}

/** Resend 发信（RESEND_API_KEY 留空 = 跳过发送返回 false） */
export async function sendEmail(
  env: SocialEnv,
  to: string,
  subject: string,
  html: string
): Promise<{ sent: boolean; reason?: string }> {
  if (!env.RESEND_API_KEY) return { sent: false, reason: 'RESEND_API_KEY 未配置' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.SOCIAL_MAIL_FROM || 'Makimoo <onboarding@resend.dev>', to: [to], subject, html }),
    });
    if (!res.ok) {
      console.error('[social] Resend 发信失败', res.status, (await res.text().catch(() => '')).slice(0, 300));
      return { sent: false, reason: `resend ${res.status}` };
    }
    return { sent: true };
  } catch (e) {
    console.error('[social] Resend 请求异常', (e as Error).message);
    return { sent: false, reason: 'resend error' };
  }
}

export const OTP_EMAIL_TPL = (code: string): string => `
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px">
  <h2 style="color:#4A3428">Your Makimoo sign-in code</h2>
  <p style="font-size:14px;color:#555">Use this one-time code to sign in. It expires in 10 minutes.</p>
  <div style="font-size:32px;font-weight:700;letter-spacing:8px;color:#4A3428;background:#F8F5F0;padding:16px;text-align:center;border-radius:8px">${code}</div>
  <p style="font-size:12px;color:#999;margin-top:16px">If you didn't request this, you can safely ignore this email.</p>
</div>`;
