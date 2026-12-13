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
import { corsJson, corsPreflight } from '../../_cors';
import { verifySessionCookie, emailToUid } from '../_shared';
import { computeBalance, getRulesConfig, listEntries, awardAction, monthKey, type PointEntry } from '../_points';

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

  const body = (await request.json().catch(() => null)) as {
    uid?: unknown; email?: unknown; delta?: unknown; reason?: unknown;
    action?: unknown; sourceId?: unknown; scopeId?: unknown; verifiedPurchase?: unknown;
  } | null;
  let uid = String(body?.uid || '');
  const email = String(body?.email || '').trim().toLowerCase();
  if (!uid && email) uid = await emailToUid(email);
  if (!uid) {
    // 允许仅传会话（登录用户自打点场景，本地测试用）
    const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET);
    if (session) uid = session.uid;
  }
  if (!uid) return corsJson({ ok: false, error: 'uid or email required' }, { status: 400 });

  // ── 行为发放路径（2026-12-11 补充需求：幂等 + 封顶 + verified purchase 校验）──
  const action = String(body?.action || '').trim();
  if (action) {
    // verified purchase 校验：商品文字 review（及 scene_review）仅限已购该商品账号。
    // 订单归属校验依赖 Order data 审批后的订单查询（P0 接入）；当前由调用方传 verifiedPurchase，
    // 未传/为 false → 拒绝发放（防刷口径，宁可不发不可错发）。
    if ((action === 'review' || action === 'scene_review') && body?.verifiedPurchase !== true) {
      return corsJson({ ok: false, error: 'Verified purchase required for this action' }, { status: 200 });
    }
    const r = await awardAction(kv, uid, action, {
      sourceId: body?.sourceId !== undefined ? String(body?.sourceId).slice(0, 120) : undefined,
      scopeId: body?.scopeId !== undefined ? String(body?.scopeId).slice(0, 120) : undefined,
    });
    if (!r.ok && !r.idempotent) return corsJson({ ok: false, error: r.error || 'Award failed', idempotent: r.idempotent === true }, { status: 200 });
    const entries = await listEntries(kv, uid);
    const balance = computeBalance(entries, Date.now());
    return corsJson({ ok: true, idempotent: r.idempotent === true, awarded: r.awarded ?? 0, balance });
  }

  // ── 原始 delta 路径（测试种子/运营手动补分，沿用上月口径）──
  const delta = Math.floor(Number(body?.delta || 0));
  const reason = String(body?.reason || '').trim().slice(0, 120) || 'Points earned';
  if (!(delta > 0)) return corsJson({ ok: false, error: 'delta must be positive' }, { status: 400 });
  const rules = await getRulesConfig(kv);
  if (delta > rules.earnMonthlyCap) return corsJson({ ok: false, error: `Single grant exceeds monthly cap (${rules.earnMonthlyCap})` }, { status: 400 });

  const now = Date.now();
  const mkey = monthKey(new Date(now));

  // 赚分月上限（当月正项累计 + 本次 ≤ 上限，上限后台可调）
  const entries = await listEntries(kv, uid);
  const monthEarned = entries.filter((e) => e.delta > 0 && new Date(e.ts).toISOString().slice(0, 7) === new Date(now).toISOString().slice(0, 7)).reduce((s, e) => s + e.delta, 0);
  if (monthEarned + delta > rules.earnMonthlyCap) {
    return corsJson({ ok: false, error: `Monthly earn cap reached (${monthEarned}/${rules.earnMonthlyCap})` }, { status: 200 });
  }

  const entId = `${now}-${Math.floor(Math.random() * 1e6)}`;
  // 回填 ts 仅限本地（isLocal）：用于过期/滚动窗口测试
  const backTs = Number(body?.ts || 0);
  const ts = isLocal(request) && backTs > 0 && backTs < now ? backTs : now;
  const entry: PointEntry = { delta, reason, ts };
  await kv.put(`pointslog:${uid}:${entId}`, JSON.stringify(entry));
  if (ts === now) {
    await kv.put(`earnrate:${uid}:${mkey}`, String(monthEarned + delta));
  }

  return corsJson({ ok: true, uid, delta, reason, monthEarned: monthEarned + (ts === now ? delta : 0) });
};
