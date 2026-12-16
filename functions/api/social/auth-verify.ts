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
import { getRulesConfig, pointsEnabled } from './_points';
import { grantPoints } from './_d1';

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const email = normalizeEmail(String(body?.email || ''));
  const code = String(body?.code || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return corsJson({ ok: false, error: 'Please enter a valid email and 6-digit code' }, { status: 400 });
  }
  if (!env.SOCIAL_KV) return configMissing('SOCIAL_KV');
  if (!env.SOCIAL_JWT_SECRET) return configMissing('SOCIAL_JWT_SECRET');

  const uid = await emailToUid(email);
  const raw = await env.SOCIAL_KV.get<{ code: string; exp: number; used: boolean }>(`otp:${uid}`, 'json');
  if (!raw || raw.used) {
    return corsJson({ ok: false, error: 'Code is invalid or already used — request a new one' }, { status: 400 });
  }
  if (Date.now() > raw.exp) {
    return corsJson({ ok: false, error: 'Code expired (valid for 10 minutes) — request a new one' }, { status: 400 });
  }
  if (raw.code !== code) {
    return corsJson({ ok: false, error: 'Incorrect code' }, { status: 400 });
  }
  // 单次消费
  await env.SOCIAL_KV.put(`otp:${uid}`, JSON.stringify({ ...raw, used: true }), { expirationTtl: 600 });

  // 账号 upsert（首次登录即注册；provider=magic）
  const existing = await env.SOCIAL_KV.get<{ email: string; createdAt: string; provider: string }>(`acct:${uid}`, 'json');
  const isNew = !existing;
  if (isNew) {
    await env.SOCIAL_KV.put(`acct:${uid}`, JSON.stringify({ email, createdAt: new Date().toISOString(), provider: 'magic' }));
  }

  // 注册奖励（2026-12-11 积分批：isNew 幂等键 earn:{uid}:signup:once，值/开关后台可调；失败静默不阻塞登录）
  if (isNew && env.SOCIAL_D1 && pointsEnabled(env) && env.SIGNUP_BONUS_ENABLED === '1') {
    try {
      const rules = await getRulesConfig(env.SOCIAL_KV);
      if (rules.signupBonusEnabled && (rules.earn.signup ?? 0) > 0) {
        await grantPoints(env.SOCIAL_D1, {
          customerId: uid,
          action: 'signup',
          amount: rules.earn.signup,
          reason: 'Earned: signup',
          rules,
        });
      }
    } catch {
      // 奖励失败不影响登录
    }
  }

  const token = await signSession(uid, email, env.SOCIAL_JWT_SECRET);
  if (!token) return configMissing('SOCIAL_JWT_SECRET');
  return corsJson(
    { ok: true, uid, email, isNew },
    { headers: { 'Set-Cookie': sessionCookieHeader(token) } }
  );
};
