/**
 * 多邮箱绑定/解绑（2026-12-13 收口批 R3/R4）。
 *
 * POST /api/social/email-bind    { email, code }   —— 先 POST /api/social/auth-request {email} 收码
 *     校验 OTP（该邮箱自己的 otp:{hash}）→ 落 emailbind:{uid}（上限 3 辅助邮箱）+ emailbind-idx:{email}=uid 全局唯一
 * POST /api/social/email-unbind  { email, code }   —— 同邮箱再收一次码验证后解绑
 * 登录态必须；OTP 错误统一文案；绑定上限/全局唯一拒绝均友好。
 */
import { corsJson, corsPreflight } from '../_cors';
import { emailToUid, verifySessionCookie, type SocialEnv } from './_shared';

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

function validEmail(e: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
}

async function sessionUid(request: Request, env: Env): Promise<string | null> {
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env);
  return session?.uid ?? null;
}

async function boundList(kv: KVNamespace, uid: string): Promise<string[]> {
  const raw = await kv.get(`emailbind:${uid}`);
  if (!raw) return [];
  try {
    return Array.isArray(JSON.parse(raw)) ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

async function checkOtp(kv: KVNamespace, email: string, code: string): Promise<string | null> {
  const targetUid = await emailToUid(email);
  const raw = await kv.get<{ code: string; exp: number; used: boolean }>(`otp:${targetUid}`, 'json');
  if (!raw || raw.used) return 'Code is invalid or already used — request a new one';
  if (Date.now() > raw.exp) return 'Code expired (valid for 10 minutes) — request a new one';
  if (raw.code !== code) return 'Incorrect code';
  return null;
}

/** GET /api/social/email-bind —— 当前登录账号的绑定邮箱列表（前端 EmailBindCard 用） */
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: true, bound: [] });
  const uid = await sessionUid(request, env);
  if (!uid) return corsJson({ ok: false, error: 'Sign in required', needLogin: true }, { status: 401 });
  const list = await boundList(kv, uid);
  return corsJson({ ok: true, bound: list });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });
  const uid = await sessionUid(request, env);
  if (!uid) return corsJson({ ok: false, error: 'Sign in required', needLogin: true }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const email = String(body?.email || '').trim().toLowerCase();
  const code = String(body?.code || '').trim();
  if (!validEmail(email)) return corsJson({ ok: false, error: 'Please enter a valid email address' }, { status: 400 });

  const list = await boundList(kv, uid);
  if (list.includes(email)) return corsJson({ ok: false, error: 'This email is already linked to your account' }, { status: 200 });
  if (list.length >= 3) return corsJson({ ok: false, error: 'Up to 3 extra emails per account' }, { status: 200 });

  const otpErr = await checkOtp(kv, email, code);
  if (otpErr) return corsJson({ ok: false, error: otpErr }, { status: 200 });

  // 全局唯一：同一邮箱不得绑到多账号（绑定索引/主账号邮箱均拒绝）
  const idx = await kv.get(`emailbind-idx:${email}`);
  if (idx === uid) return corsJson({ ok: false, error: 'This email is already linked to your account' }, { status: 200 });
  if (idx) return corsJson({ ok: false, error: 'This email is linked to another account' }, { status: 200 });
  const emailUid = await emailToUid(email);
  if (await kv.get(`acct:${emailUid}`)) return corsJson({ ok: false, error: 'This email is another account\u0027s primary sign-in email' }, { status: 200 });

  list.push(email);
  await kv.put(`emailbind:${uid}`, JSON.stringify(list));
  await kv.put(`emailbind-idx:${email}`, uid);
  await kv.delete(`otp:${emailUid}`); // 消费验证码
  return corsJson({ ok: true, bound: list });
};
