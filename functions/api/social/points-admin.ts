import { corsJson, corsPreflight } from '../_cors';
import { emailToUid, verifySessionCookie, type SocialEnv } from './_shared';
import { getRulesConfig, pointsAdminAuthorized, pointsEnabled, type PointsRuntimeEnv } from './_points';
import { adjustPoints, getDebtReport, listLedger } from './_d1';

interface Env extends SocialEnv, PointsRuntimeEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!pointsAdminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, degraded: true, error: 'Points database is unavailable' }, { status: 503 });

  const body = (await request.json().catch(() => null)) as {
    op?: unknown;
    uid?: unknown;
    email?: unknown;
    delta?: unknown;
    reason?: unknown;
    by?: unknown;
    uidOrEmail?: unknown;
    requestId?: unknown;
  } | null;

  if (String(body?.op || '') === 'log') {
    const uidOrEmail = String(body?.uidOrEmail || body?.uid || '').trim();
    let uid = /^gid:\/\/shopify\/Customer\/\d+$/.test(uidOrEmail) || /^\d+$/.test(uidOrEmail) ? uidOrEmail : '';
    if (!uid && /^[0-9a-f]{16}$/i.test(uidOrEmail)) uid = uidOrEmail.toLowerCase();
    if (!uid && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(uidOrEmail)) uid = await emailToUid(uidOrEmail);
    if (!uid) return corsJson({ ok: false, error: 'Enter a valid customerId, uid or email address' }, { status: 400 });
    const entries = await listLedger(env.SOCIAL_D1, uid, 10000);
    return corsJson({
      ok: true,
      uid,
      entries: entries.map((entry, index) => ({ key: `${uid}:${index}`, uidPrefix: uid.startsWith('gid://') ? uid.split('/').pop() : uid.slice(0, 8), delta: entry.delta, reason: entry.reason, ts: entry.ts })),
      storage: 'd1',
    });
  }

  if (!pointsEnabled(env)) return corsJson({ ok: false, disabled: true, error: 'Points are currently unavailable' });
  const uidOrEmail = String(body?.uidOrEmail || '').trim();
  let uid = String(body?.uid || '').trim();
  if (!uid && (/^gid:\/\/shopify\/Customer\/\d+$/.test(uidOrEmail) || /^\d+$/.test(uidOrEmail))) uid = uidOrEmail;
  if (!uid && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(uidOrEmail)) uid = await emailToUid(uidOrEmail);
  if (!uid) {
    const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env);
    if (session) uid = session.uid;
  }
  const delta = Math.floor(Number(body?.delta || 0));
  const reason = String(body?.reason || '').trim().slice(0, 160);
  const by = String(body?.by || '').trim().slice(0, 60) || 'admin';
  if (!uid) return corsJson({ ok: false, error: 'uid or email required' }, { status: 400 });
  if (!(delta !== 0)) return corsJson({ ok: false, error: 'delta must be non-zero' }, { status: 400 });
  if (!reason) return corsJson({ ok: false, error: 'reason is required' }, { status: 400 });
  if (delta > 10000 || delta < -1000000) return corsJson({ ok: false, error: 'Manual adjustment is outside the allowed range' }, { status: 400 });

  const requestId = String(body?.requestId || '').trim() || crypto.randomUUID();
  const result = await adjustPoints(env.SOCIAL_D1, {
    customerId: uid,
    action: 'admin_adjust',
    sourceId: `admin:${by}`,
    amount: delta,
    reason: `[admin:${by}] ${reason}`,
    rules: await getRulesConfig(env.SOCIAL_KV),
    requestId,
  });
  return corsJson({
    ok: true,
    uid,
    delta,
    balance: result.balance,
    source: `admin:${by}`,
    requestId,
    idempotent: result.idempotent === true,
    storage: 'd1',
  });
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!pointsAdminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, degraded: true, error: 'Points database is unavailable' }, { status: 503 });
  const revenueBase = Number(new URL(request.url).searchParams.get('revenueBase') || 0);
  const accounts = await getDebtReport(env.SOCIAL_D1);
  const totalPoints = accounts.reduce((sum, account) => sum + Math.max(0, account.balance), 0);
  const usd = (totalPoints / 100) * 5;
  const ratio = revenueBase > 0 ? usd / revenueBase : 0;
  return corsJson({
    ok: true,
    totalPoints,
    usd: usd.toFixed(2),
    revenueBase,
    ratio: Math.round(ratio * 10000) / 100,
    over: revenueBase > 0 && ratio > 0.02,
    threshold: 2,
    accounts: accounts.slice(0, 100),
    accountCount: accounts.length,
    storage: 'd1',
  });
};
