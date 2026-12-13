/**
 * 积分管理接口（2026-12-13 收口批 G2/G3，仅限运营）。
 *
 * POST /api/social/points-admin/adjust   { uid|email, delta(+/-), reason, by }
 *   → 手动加减分：必填 reason；负向调整允许扣到负（负债可见）；流水标 source=admin:{by}；
 *     adminOk = x-points-admin-secret（生产）/ localhost（本地闭环）
 *
 * GET  /api/social/points-admin/debt?revenueBase=<月营收基数>
 *   → G3 负债监控：扫描 acct:* 全账号 → 逐账号算 12 个月滚动余额 → 未兑换积分总额
 *     （=Σ正余额）/100*$5 折美元，占月营收比 >2% 标红 over=true；账号数/明细脱敏（只出 uid 前缀+余额）。
 * 凭证缺失 → 友好降级绝不 500。
 */
import { corsJson, corsPreflight } from '../_cors';
import { emailToUid, verifySessionCookie } from './_shared';
import { computeBalance, getRulesConfig, listEntries, type PointEntry } from './_points';

interface Env extends SocialEnv {
  POINTS_ADMIN_SECRET?: string;
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

function authorized(request: Request, env: Env): boolean {
  if (env.POINTS_ADMIN_SECRET && (request.headers.get('x-points-admin-secret') || '') === env.POINTS_ADMIN_SECRET) return true;
  const origin = request.headers.get('origin') || '';
  const referer = request.headers.get('referer') || '';
  const host = request.headers.get('host') || '';
  const local = /^(https?:)?\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/i;
  return local.test(origin) || local.test(referer) || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!authorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });

  const body = (await request.json().catch(() => null)) as {
    op?: unknown;
    uid?: unknown; email?: unknown; delta?: unknown; reason?: unknown; by?: unknown; uidOrEmail?: unknown;
  } | null;

  // G2 流水查询：{ op:'log', uidOrEmail } → 该账号全部流水（含来源标记）
  if (String(body?.op || '') === 'log') {
    const uidOrEmail = String(body?.uidOrEmail || body?.uid || '').trim().toLowerCase();
    let uid = /^[0-9a-f]{16}$/.test(uidOrEmail) ? uidOrEmail : '';
    if (!uid && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(uidOrEmail)) uid = await emailToUid(uidOrEmail);
    if (!uid) return corsJson({ ok: false, error: '请输入合法 uid 或邮箱' }, { status: 400 });
    const entries = await listEntries(kv, uid);
    return corsJson({
      ok: true,
      uid,
      entries: entries.map((e, i) => ({ key: `${uid}:${i}`, uidPrefix: uid.slice(0, 8), delta: e.delta, reason: e.reason, ts: e.ts })),
    });
  }

  // G2 手动加减分
  const uidOrEmail = String(body?.uidOrEmail || '').trim().toLowerCase();
  let uid = String(body?.uid || '');
  if (!uid && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(uidOrEmail)) uid = await emailToUid(uidOrEmail);
  if (!uid) {
    const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET);
    if (session) uid = session.uid;
  }
  const delta = Math.floor(Number(body?.delta || 0));
  const reason = String(body?.reason || '').trim().slice(0, 160);
  const by = String(body?.by || '').trim().slice(0, 60) || 'admin';
  if (!uid) return corsJson({ ok: false, error: 'uid or email required' }, { status: 400 });
  if (!(delta !== 0)) return corsJson({ ok: false, error: 'delta must be non-zero (use earn for positive grants)' }, { status: 400 });
  if (!reason) return corsJson({ ok: false, error: 'reason is required' }, { status: 400 });
  if (delta > 0 && delta > 10000) return corsJson({ ok: false, error: 'Manual grant too large (max 10000)' }, { status: 400 });

  const now = Date.now();
  const entId = `${now}-${Math.floor(Math.random() * 1e6)}`;
  const entry: PointEntry & { source: string } = {
    delta,
    reason: `[admin:${by}] ${reason}`,
    ts: now,
    source: `admin:${by}`,
  };
  await kv.put(`pointslog:${uid}:${entId}`, JSON.stringify(entry));
  const entries = await listEntries(kv, uid);
  const rules = await getRulesConfig(kv);
  const balance = computeBalance(entries, now, rules.expiryMonths);
  return corsJson({ ok: true, uid, delta, balance, source: entry.source });
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!authorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: true, degraded: true, totalPoints: 0, usd: '0.00', ratio: 0, over: false, accounts: [] });
  const url = new URL(request.url);
  const revenueBase = Number(url.searchParams.get('revenueBase') || 0); // 月营收基数（美元，手填或未来接 Shopify）

  // 扫全部账号（acct:* → uid），逐账号 12 个月滚动余额
  const rules = await getRulesConfig(kv);
  const accounts: Array<{ uidPrefix: string; balance: number }> = [];
  let cursor: string | undefined;
  do {
    const page = await kv.list({ prefix: 'acct:', cursor, limit: 500 });
    for (const k of page.keys) {
      const uid = k.name.slice('acct:'.length);
      const entries = await listEntries(kv, uid);
      const balance = computeBalance(entries, Date.now(), rules.expiryMonths);
      if (balance !== 0) accounts.push({ uidPrefix: uid.slice(0, 8), balance });
    }
    cursor = page.list_complete ? undefined : (page as { cursor?: string }).cursor;
  } while (cursor);

  const totalPoints = accounts.reduce((s, a) => s + Math.max(0, a.balance), 0);
  const usd = (totalPoints / 100) * 5; // 100 分 = $5
  const ratio = revenueBase > 0 ? usd / revenueBase : 0;
  const over = revenueBase > 0 && ratio > 0.02; // 成本红线 2%
  accounts.sort((a, b) => b.balance - a.balance);

  return corsJson({
    ok: true,
    totalPoints,
    usd: usd.toFixed(2),
    revenueBase,
    ratio: Math.round(ratio * 10000) / 100,
    over,
    threshold: 2,
    accounts: accounts.slice(0, 100),
    accountCount: accounts.length,
  });
};
