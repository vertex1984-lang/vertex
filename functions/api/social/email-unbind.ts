/**
 * 邮箱解绑（2026-12-13 收口批 R4）：POST { email, code } —— 该邮箱再收一次 OTP 验证（防恶意解绑）后移除。
 */
import { corsJson, corsPreflight } from '../_cors';
import { emailToUid, verifySessionCookie, type SocialEnv } from './_shared';

interface Env extends SocialEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });
  const uid = await (async () => {
    const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env);
    return session?.uid ?? null;
  })();
  if (!uid) return corsJson({ ok: false, error: 'Sign in required', needLogin: true }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const email = String(body?.email || '').trim().toLowerCase();
  const code = String(body?.code || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return corsJson({ ok: false, error: 'Please enter a valid email address' }, { status: 400 });

  const listRaw = await kv.get(`emailbind:${uid}`);
  const list: string[] = listRaw ? (JSON.parse(listRaw) as string[]) : [];
  if (!list.includes(email)) return corsJson({ ok: false, error: 'This email is not linked to your account' }, { status: 200 });

  const targetUid = await emailToUid(email);
  const raw = await kv.get<{ code: string; exp: number; used: boolean }>(`otp:${targetUid}`, 'json');
  if (!raw || raw.used) return corsJson({ ok: false, error: 'Code is invalid or already used — request a new one' }, { status: 200 });
  if (Date.now() > raw.exp) return corsJson({ ok: false, error: 'Code expired (valid for 10 minutes) — request a new one' }, { status: 200 });
  if (raw.code !== code) return corsJson({ ok: false, error: 'Incorrect code' }, { status: 200 });

  const next = list.filter((e) => e !== email);
  await kv.put(`emailbind:${uid}`, JSON.stringify(next));
  await kv.delete(`emailbind-idx:${email}`);
  await kv.delete(`otp:${targetUid}`);
  return corsJson({ ok: true, bound: next });
};
