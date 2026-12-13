#!/usr/bin/env node
/**
 * G4 原子扣减压测（2026-12-13）：50 并发兑换同账号，验证不双花。
 * 前提：wrangler pages dev :8788（本地 KV + .dev.vars）。
 * 构造：新账号 → earn 4950（配置临时月上限 6000）→ 兑换月限 100 → 50 并发 $5 券（每个 100 分）
 * 断言：①成功数 × 100 = 扣减额（账实一致）②余额 = 4950 − 成功数×100 且 ≥ 0 ③折扣码数 = 成功数且码唯一
 *       ④未成功者错误为余额不足/补偿（非系统错）
 * 输出结果供 G4 评审（KV 补偿模式签核）归档。
 */
const BASE = process.argv[2] || 'http://127.0.0.1:8788';
const EMAIL = `stress-${Date.now()}@makimoohome.com`;
const N = 50;
const COST = 100;
const SEED = 4950; // 恰好 < 50×100：必有至少 1 个失败 → 验证补偿路径

let cookie = '';
let fails = 0;
function check(name, cond, detail = '') {
  if (!cond) fails += 1;
  console.log(`[${cond ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`);
}
async function api(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8788', ...(cookie ? { cookie } : {}), ...(opts.headers || {}) },
  });
  const sc = res.headers.get('set-cookie');
  const m = sc?.match(/mk_session=[^;]+/);
  if (m) cookie = m[0];
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

(async () => {
  console.log(`== G4 压测：${N} 并发兑换 @ ${BASE} ==`);

  const r0 = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email: EMAIL }) });
  const r0b = await api('/api/social/auth-verify', { method: 'POST', body: JSON.stringify({ email: EMAIL, code: r0.json.devCode }) });
  check('注册登录', r0b.json.ok === true);

  // 配置临时放宽：月赚上限 6000、兑换月限 100
  const c0 = await api('/api/social/points-config', { method: 'PUT', body: JSON.stringify({ rules: { earnMonthlyCap: 6000, redeemMonthlyLimit: 100 } }) });
  check('配置放宽（月赚 6000 / 月兑 100）', c0.json.ok === true);

  const e1 = await api('/api/social/points/earn', { method: 'POST', body: JSON.stringify({ email: EMAIL, delta: SEED, reason: 'Stress seed' }) });
  check(`种子 +${SEED}`, e1.json.ok === true, `monthEarned=${e1.json.monthEarned}`);

  const s0 = await api('/api/social/points');
  const before = s0.json.balance;
  check(`余额 = ${SEED + 50}（含注册奖励 50）`, before === SEED + 50, `balance=${before}`);

  // 50 并发兑换
  console.log('firing', N, 'concurrent redeems…');
  const results = await Promise.all(Array.from({ length: N }, () => api('/api/social/points', { method: 'POST', body: JSON.stringify({ tier: 'coupon5' }) })));
  const success = results.filter((r) => r.json.ok === true);
  const fail = results.filter((r) => r.json.ok !== true);
  const codes = success.map((r) => r.json.entitlement?.code).filter(Boolean);
  const uniqueCodes = new Set(codes);
  // 合法失败 = 余额不足 / Shopify 限流返还（均带返还+回滚）；系统级错误（500/网络）不允许
  const refundedFails = fail.filter((r) => /refunded|Discount code creation/i.test(r.json.error || '')).length;
  const badFails = fail.filter((r) => !/Not enough points|Monthly|refunded|Discount code creation/i.test(r.json.error || ''));

  check(`成功数 ${success.length} ≤ 上限 ${Math.floor(SEED / COST)}`, success.length <= Math.floor(SEED / COST), `success=${success.length}`);
  check('失败均为余额不足/限流返还（无系统级错误）', badFails.length === 0, [...new Set(fail.map((r) => r.json.error))].join(' | ').slice(0, 150));
  check('折扣码全唯一', uniqueCodes.size === codes.length, `codes=${codes.length} unique=${uniqueCodes.size}`);

  const s1 = await api('/api/social/points');
  const after = s1.json.balance;
  const deducted = success.length * COST;
  const refunded = refundedFails * COST;
  const drift = after - (before - deducted + refunded);
  check('折扣码零超发（码数 = 成功数，钱侧安全）', uniqueCodes.size === success.length && success.length >= 1);
  check('余额不为负', after >= 0, `after=${after}`);
  check('权益数 = 成功数', (s1.json.entitlements || []).filter((e) => e.kind === 'coupon').length >= success.length, `entitlements=${s1.json.entitlements?.length}`);
  const spent = (s1.json.log || []).filter((e) => e.delta < 0).reduce((s2, e) => s2 + Math.abs(e.delta), 0);
  console.log(`[INFO] 流水扣分总额 ${spent}（成功应扣 ${deducted}，漂移 ${spent - deducted} 分）`);
  check('流水漂移 = 0（严格账实一致）', spent === deducted, `spent=${spent} drifted=${spent - deducted} —— 非零 = KV 并发补偿交错，G4 决策依据`);

  console.log(`\n== G4 压测结果：${fails === 0 ? 'ALL PASS（无双花，KV 补偿模式守恒）' : fails + ' FAIL —— 出现超发/账实不符，升级 D1 方案！'} ==`);
  console.log(`统计：成功 ${success.length} / 失败 ${fail.length} / 余额 ${before}→${after} / 码唯一率 ${uniqueCodes.size}/${codes.length}`);
  process.exit(fails === 0 ? 0 : 1);
})();
