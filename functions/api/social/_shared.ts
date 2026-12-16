/**
 * 社交元素共用工具（2026-11-30 第二期，设计书《构建方案-Drop预售社交元素-20261130》）。
 * 遵循 wishlist.ts 既有模式（functions/api/_cors.ts + KV 绑定）。
 *
 * **留空降级铁律**（lead 拍板）：SOCIAL_KV / RESEND_API_KEY / SOCIAL_JWT_SECRET 任一
 * env 未配置时，接口返回友好提示（{ ok:false, error:'功能配置中' }），**绝不 500**；
 * 凭证到位填 env 即通。本地测试：RESEND_API_KEY 留空时 OTP 不发信、直接在响应
 * devCode 字段返回（仅无密钥时，生产有密钥绝不回传）。
 *
 * 轻账号（方案 §2）：magic link（邮箱 OTP 10 分钟单次 + 同 IP 日 5 封）；
 * 会话 mk_session = HS256 JWT 30 天（httpOnly cookie）；uid = email sha256 前 16 位。
 */
import { corsJson } from '../_cors';

export interface SocialEnv {
  /** 领导在 CF 后台绑定（KV namespace SOCIAL_KV）；未绑定 = 社交功能整体降级 */
  SOCIAL_KV?: KVNamespace;
  /** 长期积分、权益与社交业务记录；未绑定时积分功能降级 */
  SOCIAL_D1?: D1Database;
  /** Resend API key；留空 = 发信降级（OTP 走日志/devCode） */
  RESEND_API_KEY?: string;
  /** JWT 签名密钥（≥32 字符随机串）；留空 = 会话不可签发（功能配置中） */
  SOCIAL_JWT_SECRET?: string;
  /** 发信 from（默认 Resend 沙箱 onboarding@resend.dev） */
  SOCIAL_MAIL_FROM?: string;
  /** 积分功能总开关；仅显式设为 1 时开放 */
  POINTS_ENABLED?: string;
  /** 注册奖励另需显式开启，防止旧 KV 配置自动生效 */
  SIGNUP_BONUS_ENABLED?: string;
  /** 显式本地管理测试开关；生产不得配置 */
  LOCAL_ADMIN_TEST_ENABLED?: string;
}

export const SESSION_COOKIE = 'mk_session';
const SESSION_TTL_SECONDS = 30 * 24 * 3600; // 30 天
const OTP_TTL_SECONDS = 10 * 60; // 10 分钟
const OTP_DAILY_IP_LIMIT = 5;

/** KV 未绑定 / 密钥未配置的统一降级响应（友好提示，非 5xx） */
export function configMissing(what: string): Response {
  return corsJson({ ok: false, error: 'Coming soon — this feature is being set up', missing: what }, { status: 200 });
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** uid = email sha256 前 16 位（方案 §2 口径） */
export async function emailToUid(email: string): Promise<string> {
  const data = new TextEncoder().encode(normalizeEmail(email));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function b64url(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

/** 签发 mk_session（HS256 JWT，30 天）。secret 未配置返回 null（调用方降级） */
export async function signSession(uid: string, email: string, secret: string): Promise<string | null> {
  if (!secret) return null;
  const header = b64url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = b64url(
    new TextEncoder().encode(
      JSON.stringify({ uid, email, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS })
    )
  );
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
}

/** 校验 mk_session；无效/过期/secret 缺失返回 null */
export async function verifySessionCookie(request: Request, secret?: string): Promise<{ uid: string; email: string } | null> {
  if (!secret) return null;
  const cookie = request.headers
    .get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!cookie || !cookie.includes('.')) return null;
  const [header, payload, sig] = cookie.split('.');
  try {
    const key = await hmacKey(secret);
    const expected = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${payload}`));
    if (b64url(new Uint8Array(expected)) !== sig) return null;
    const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(payload))) as { uid?: string; email?: string; exp?: number };
    if (!claims.uid || !claims.email || (claims.exp ?? 0) * 1000 < Date.now()) return null;
    return { uid: claims.uid, email: claims.email };
  } catch {
    return null;
  }
}

export function sessionCookieHeader(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}`;
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

/** 生成 6 位数字 OTP */
export function generateOtp(): string {
  const buf = new Uint8Array(3);
  crypto.getRandomValues(buf);
  const n = ((buf[0] << 16) | (buf[1] << 8) | buf[2]) % 1000000;
  return String(n).padStart(6, '0');
}

/**
 * 同 IP 日限频（方案 §2：日发 5 封）。KV rl:{ip}:{yyyymmdd} 计数，当日有效。
 * KV 未绑定由调用方先行降级，这里只在 KV 可用时计数。
 */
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

/** Resend 发信（RESEND_API_KEY 留空 = 跳过发送返回 false，由调用方降级） */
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
