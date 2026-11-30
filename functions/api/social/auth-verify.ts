/**
 * POST /api/social/auth/verify —— magic link 第二步：OTP 换会话（第二期轻账号）。
 * body: { email, code }
 * 校验：OTP 存在/未过期/未消费 → 消费（单次）→ upsert acct:{uid} → 签发 mk_session（JWT 30 天）。
 */
import { corsJson, corsPreflight } from '../_cors';
import {
  configMissing,
  emailToUid,
  normalizeEmail,
  sessionCookieHeader,
  signSession,
  type SocialEnv,
} from './_shared';

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const email = normalizeEmail(String(body?.email || ''));
  const code = String(body?.code || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return corsJson({ ok: false, error: '请输入有效邮箱与 6 位验证码' }, { status: 400 });
  }
  if (!env.SOCIAL_KV) return configMissing('SOCIAL_KV');
  if (!env.SOCIAL_JWT_SECRET) return configMissing('SOCIAL_JWT_SECRET');

  const uid = await emailToUid(email);
  const raw = await env.SOCIAL_KV.get<{ code: string; exp: number; used: boolean }>(`otp:${uid}`, 'json');
  if (!raw || raw.used) {
    return corsJson({ ok: false, error: '验证码无效或已使用，请重新获取' }, { status: 400 });
  }
  if (Date.now() > raw.exp) {
    return corsJson({ ok: false, error: '验证码已过期（10 分钟有效），请重新获取' }, { status: 400 });
  }
  if (raw.code !== code) {
    return corsJson({ ok: false, error: '验证码不正确' }, { status: 400 });
  }
  // 单次消费
  await env.SOCIAL_KV.put(`otp:${uid}`, JSON.stringify({ ...raw, used: true }), { expirationTtl: 600 });

  // 账号 upsert（首次登录即注册；provider=magic）
  const existing = await env.SOCIAL_KV.get<{ email: string; createdAt: string; provider: string }>(`acct:${uid}`, 'json');
  if (!existing) {
    await env.SOCIAL_KV.put(`acct:${uid}`, JSON.stringify({ email, createdAt: new Date().toISOString(), provider: 'magic' }));
  }

  const token = await signSession(uid, email, env.SOCIAL_JWT_SECRET);
  if (!token) return configMissing('SOCIAL_JWT_SECRET');
  return corsJson(
    { ok: true, uid, email, isNew: !existing },
    { headers: { 'Set-Cookie': sessionCookieHeader(token) } }
  );
};
