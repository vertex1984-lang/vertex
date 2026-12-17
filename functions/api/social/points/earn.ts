import { corsJson, corsPreflight } from '../../_cors';
import { verifySessionCookie, emailToUid, type SocialEnv } from '../_shared';
import {
  getRulesConfig,
  pointsAdminAuthorized,
  pointsEnabled,
  localAdminTest,
  monthKey,
  type PointsRuntimeEnv,
} from '../_points';
import { getMonthlyUsage, grantPoints } from '../_d1';

interface Env extends SocialEnv, PointsRuntimeEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!pointsEnabled(env)) return corsJson({ ok: false, disabled: true, error: 'Points are currently unavailable' });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, degraded: true, error: 'Points are temporarily unavailable' });
  if (!pointsAdminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    uid?: unknown;
    email?: unknown;
    delta?: unknown;
    reason?: unknown;
    ts?: unknown;
    action?: unknown;
    sourceId?: unknown;
    scopeId?: unknown;
    requestId?: unknown;
  } | null;
  let uid = String(body?.uid || '');
  const email = String(body?.email || '').trim().toLowerCase();
  if (!uid && email) uid = await emailToUid(email);
  if (!uid) {
    const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env);
    if (session) uid = session.uid;
  }
  if (!uid) return corsJson({ ok: false, error: 'uid or email required' }, { status: 400 });

  const rules = await getRulesConfig(env.SOCIAL_KV);
  const action = String(body?.action || '').trim();
  if (action === 'review' || action === 'scene_review') {
    return corsJson({ ok: false, error: 'Purchase verification is not available for this action yet' });
  }
  const amount = Math.floor(Number(action ? rules.earn[action] : body?.delta));
  if (!(amount > 0)) {
    return corsJson({ ok: false, error: action ? `Unknown action or zero award: ${action}` : 'delta must be positive' }, { status: 400 });
  }
  if (!action && amount > rules.earnMonthlyCap) {
    return corsJson({ ok: false, error: `Single grant exceeds monthly cap (${rules.earnMonthlyCap})` }, { status: 400 });
  }

  const now = Date.now();
  const backTs = Number(body?.ts || 0);
  const ts = localAdminTest(request, env) && backTs > 0 && backTs < now ? backTs : now;
  const requestId = String(body?.requestId || '').trim() || (action ? '' : `manual:${crypto.randomUUID()}`);
  const result = await grantPoints(env.SOCIAL_D1, {
    customerId: uid,
    action: action || 'manual',
    sourceId: String(body?.sourceId || requestId || 'once').slice(0, 120),
    scopeId: String(body?.scopeId || 'once').slice(0, 120),
    amount,
    reason: String(body?.reason || '').trim().slice(0, 120) || (action ? `Earned: ${action}` : 'Points earned'),
    rules,
    now: ts,
    requestId: requestId || undefined,
  });
  if (!result.ok) return corsJson({ ok: false, error: result.error || 'Award failed' });
  const usage = await getMonthlyUsage(env.SOCIAL_D1, uid, monthKey(new Date(ts)));
  return corsJson({
    ok: true,
    uid,
    delta: amount,
    awarded: result.awarded ?? 0,
    idempotent: result.idempotent === true,
    balance: result.balance,
    monthEarned: usage.earned,
    requestId: requestId || undefined,
    storage: 'd1',
  });
};
