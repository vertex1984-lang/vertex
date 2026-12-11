/**
 * 积分发放端点（赚分端统一入口）。
 *
 * POST /api/social/points/earn  { uid?, email?, delta, reason }
 *   - 本地开发/自测：请求来自 localhost（Origin/Referer/Host 任一命中）→ 放行（devCode 同款口径）
 *   - 生产：需 header x-points-admin-secret === env.POINTS_ADMIN_SECRET（运营后台/系统内部调用）
 *   - 校验：delta>0、reason 必填、单次 ≤500（EARN_MONTHLY_CAP 单次上限兜底）
 *   - 赚分月上限 500/账号：写入前检查当月正项累计，超额拒绝
 * 未配 SOCIAL_KV → 友好降级绝不 500。
 */
import { corsJson, corsPreflight } from '../_cors';
import { normalizeEmail, verifySessionCookie, emailToUid, type SocialEnv } from './_shared';
import { EARN_MONTHLY_CAP, monthKey, listEntries, type PointEntry } from './_points';

interface Env extends SocialEnv {
  POINTS_ADMIN_SECRET?: string;
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

function isLocal(request: Request): boolean {
  const h = request.headers;
  const origin = h.get('origin') || '';
  const referer = h.get('referer') || '';
  const host = h.get('host') || '';
  const local = /^(https?:)?\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/i;
  return local.test(origin) || local.test(referer) || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: true, degraded: true });

  const adminOk = Boolean(env.POINTS_ADMIN_SECRET) && (request.headers.get('x-points-admin-secret') || '') === env.POINTS_ADMIN_SECRET;
  if (!adminOk && !isLocal(request)) {
    return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { uid?: unknown; email?: unknown; delta?: unknown; reason?: unknown } | null;
  let uid = String(body?.uid || '');
  const email = String(body?.email || '').trim().toLowerCase();
  if (!uid && email) uid = await emailToUid(email);
  if (!uid) {
    // 允许仅传会话（登录用户自打点场景，本地测试用）
    const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET);
    if (session) uid = session.uid;
  }
  const delta = Math.floor(Number(body?.delta || 0));
  const reason = String(body?.reason || '').trim().slice(0, 120) || 'Points earned';
  if (!uid) return corsJson({ ok: false, error: 'uid or email required' }, { status: 400 });
  if (!(delta > 0)) return corsJson({ ok: false, error: 'delta must be positive' }, { status: 400 });
  if (delta > EARN_MONTHLY_CAP) return corsJson({ ok: false, error: `Single grant exceeds monthly cap (${EARN_MONTHLY_CAP})` }, { status: 400 });

  const now = Date.now();
  const mkey = monthKey(new Date(now));

  // 赚分月上限（当月正项累计 + 本次 ≤ 500）
  const entries = await listEntries(kv, uid);
  const monthEarned = entries.filter((e) => e.delta > 0 && new Date(e.ts).toISOString().slice(0, 7) === new Date(now).toISOString().slice(0, 7)).reduce((s, e) => s + e.delta, 0);
  if (monthEarned + delta > EARN_MONTHLY_CAP) {
    return corsJson({ ok: false, error: `Monthly earn cap reached (${monthEarned}/${EARN_MONTHLY_CAP})` }, { status: 200 });
  }

  const entId = `${now}-${Math.floor(Math.random() * 1e6)}`;
  const entry: PointEntry = { delta, reason, ts: now };
  await kv.put(`pointslog:${uid}:${entId}`, JSON.stringify(entry));
  await kv.put(`earnrate:${uid}:${mkey}`, String(monthEarned + delta));

  return corsJson({ ok: true, uid, delta, reason, monthEarned: monthEarned + delta });
};
