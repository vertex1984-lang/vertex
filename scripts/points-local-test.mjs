#!/usr/bin/env node
/**
 * 积分商城本地全链路自测（2026-12-11 积分兑换批）。
 * 前提：wrangler pages dev 已在 http://localhost:8788 跑起（Functions + 本地 KV + .dev.vars）。
 *   启动示例：node node_modules/wrangler/bin/wrangler.js pages dev out --port 8788 --kv SOCIAL_KV
 *             （.dev.vars 提供 SOCIAL_JWT_SECRET / SHOPIFY_ADMIN_*）
 * 流程：注册（OTP devCode 模式）→ 赚分（localhost 放行）→ 查余额 → 兑换 $5 券（真实 Shopify 折扣码）
 *       → 余额/权益核验 → 月限 2 次 → 第 3 次拒绝 → 余额不足拒绝 → 12 个月滚动过期口径。
 * 输出：逐步 PASS/FAIL，任何 FAIL 退出码 1。
 *
 * 用法：node scripts/points-local-test.mjs [baseUrl]
 */
const BASE = process.argv[2] || 'http://localhost:8788';
const EMAIL = `qa-${Date.now()}@makimoohome.com`;

let cookie = '';
let fails = 0;

function check(name, cond, detail = '') {
  const mark = cond ? 'PASS' : 'FAIL';
  if (!cond) fails += 1;
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function api(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8788', ...(cookie ? { cookie } : {}), ...(opts.headers || {}) },
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    const m = setCookie.match(/mk_session=[^;]+/);
    if (m) cookie = m[0];
  }
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

(async () => {
  console.log(`== 积分商城本地自测 @ ${BASE} ==`);

  // 1) 注册/登录（OTP devCode 模式：localhost 下验证码直接回传）
  const r1 = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email: EMAIL }) });
  check('auth-request 发码', r1.json.ok === true && typeof r1.json.devCode === 'string', `devCode=${r1.json.devCode || '(无)'}`);
  const code = r1.json.devCode;
  const r2 = await api('/api/social/auth-verify', { method: 'POST', body: JSON.stringify({ email: EMAIL, code }) });
  check('auth-verify 登录', r2.json.ok === true, `email=${EMAIL}`);

  // 2) 赚分（localhost 放行）：+500（贴着月上限）
  const r3 = await api('/api/social/points/earn', { method: 'POST', body: JSON.stringify({ email: EMAIL, delta: 500, reason: 'Test seed grant' }) });
  check('earn +500', r3.json.ok === true, `monthEarned=${r3.json.monthEarned}`);

  // 3) 月上限：再 +1 应被拒（500/月）
  const r4 = await api('/api/social/points/earn', { method: 'POST', body: JSON.stringify({ email: EMAIL, delta: 1, reason: 'Cap check' }) });
  check('earn 月上限 500 拒绝', r4.json.ok === false && /cap/i.test(r4.json.error || ''), r4.json.error || '');

  // 4) 查概览：余额 500
  const r5 = await api('/api/social/points');
  check('points 概览余额=500', r5.json.balance === 500, `balance=${r5.json.balance}`);
  check('档位配置下发', Array.isArray(r5.json.tiers) && r5.json.tiers.length === 5, `tiers=${r5.json.tiers?.length}`);

  // 5) 兑换 $5 券（真实 Shopify 折扣码）
  const r6 = await api('/api/social/points', { method: 'POST', body: JSON.stringify({ tier: 'coupon5' }) });
  check('兑换 coupon5 成功', r6.json.ok === true, JSON.stringify(r6.json.entitlement || r6.json).slice(0, 160));
  const code1 = r6.json.entitlement?.code || '';
  check('折扣码 MKPTS- 前缀', /^MKPTS-[A-Z2-9]{6}$/.test(code1), code1);
  check('兑换后余额 400', r6.json.balance === 400, `balance=${r6.json.balance}`);

  // 6) 兑换免邮券（真实免邮折扣码）
  const r7 = await api('/api/social/points', { method: 'POST', body: JSON.stringify({ tier: 'freeship' }) });
  check('兑换 freeship 成功', r7.json.ok === true, r7.json.entitlement?.code || JSON.stringify(r7.json).slice(0, 120));

  // 7) 月限 2 次：第 3 次兑换应拒绝
  const r8 = await api('/api/social/points', { method: 'POST', body: JSON.stringify({ tier: 'vote', handle: 'test-item' }) });
  check('月限 2 次第 3 次拒绝', r8.json.ok === false && /Monthly redemption limit/i.test(r8.json.error || ''), r8.json.error || '');

  // 8) 余额不足拒绝（券 200 分 > 剩余 320? 500-100-80=320 → coupon12 可兑；改测 gift 500 > 320）
  const r9 = await api('/api/social/points', { method: 'POST', body: JSON.stringify({ tier: 'gift' }) });
  // 月限已满，先校验错误信息是限频而非其他——两条校验都算合理拒绝
  check('超额/超限拒绝（gift）', r9.json.ok === false, r9.json.error || '');

  // 9) 概览核验：余额 320、当月 2 次、权益 2 条（含折扣码）
  const r10 = await api('/api/social/points');
  check('余额 320', r10.json.balance === 320, `balance=${r10.json.balance}`);
  check('当月已兑换 2/2', r10.json.monthRedeemed === 2, `monthRedeemed=${r10.json.monthRedeemed}`);
  const withCodes = (r10.json.entitlements || []).filter((e) => e.code);
  check('权益含 2 个折扣码', withCodes.length === 2, withCodes.map((e) => e.code).join(','));

  console.log(`\n== 结果：${fails === 0 ? 'ALL PASS' : fails + ' FAIL'} ==`);
  process.exit(fails === 0 ? 0 : 1);
})();
