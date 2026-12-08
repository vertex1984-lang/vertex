/**
 * POST /api/social/auth/request —— magic link 第一步：请求 OTP（第二期轻账号）。
 * body: { email }
 * 流程：SOCIAL_KV/JWT_SECRET 缺失 → 降级"功能配置中"；同 IP 日 5 封限频；
 * OTP 落 KV（10 分钟 TTL）+ Resend 发信；RESEND_API_KEY 留空 = 不发信，
 * localhost 回 devCode 供本地测试，线上返回 503（绝不回传验证码）。
 */
import { corsJson, corsPreflight } from '../_cors';
import {
  checkIpRateLimit,
  configMissing,
  emailToUid,
  generateOtp,
  OTP_EMAIL_TPL,
  normalizeEmail,
  requestIp,
  sendEmail,
  type SocialEnv,
} from './_shared';

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = normalizeEmail(String(body?.email || ''));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return corsJson({ ok: false, error: 'Please enter a valid email address' }, { status: 400 });
  }
  if (!env.SOCIAL_KV) return configMissing('SOCIAL_KV');
  if (!env.SOCIAL_JWT_SECRET) return configMissing('SOCIAL_JWT_SECRET');

  const ip = requestIp(request);
  const limit = await checkIpRateLimit(env.SOCIAL_KV, ip);
  if (!limit.allowed) {
    return corsJson({ ok: false, error: 'Too many emails requested — please try again tomorrow (max 5 per day)' }, { status: 429 });
  }

  const uid = await emailToUid(email);
  const code = generateOtp();
  // otp:{uid}：10 分钟 TTL，verify 时消费置 used（单次）
  await env.SOCIAL_KV.put(`otp:${uid}`, JSON.stringify({ code, exp: Date.now() + 10 * 60 * 1000, used: false }), {
    expirationTtl: 600,
  });

  const mail = await sendEmail(env, email, 'Your Makimoo sign-in code', OTP_EMAIL_TPL(code));
  if (!mail.sent) {
    // 留空降级口径（2026-12-08 收紧）：OTP 打日志；devCode 仅 localhost 回传（本地测试），
    // 生产/线上预览 RESEND_API_KEY 未配置时绝不回传验证码——否则任意邮箱可被冒登
    console.log(`[social] OTP（未发信）email=${email} code=${code}`);
    const host = new URL(request.url).hostname;
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(host)) {
      return corsJson({ ok: true, sent: false, devCode: code, note: 'Email service not configured — code returned for local testing only' });
    }
    return corsJson({ ok: false, error: 'Email service is temporarily unavailable — please try again later' }, { status: 503 });
  }
  return corsJson({ ok: true, sent: true });
};
