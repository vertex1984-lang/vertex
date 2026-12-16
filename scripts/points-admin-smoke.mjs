#!/usr/bin/env node
/**
 * G2/G3 冒烟自测：注册 → admin 加/减分（流水 [admin:] 标记）→ 负债监控。
 * 前提：wrangler pages dev :8788（allowlist 已配）。用法：node scripts/points-admin-smoke.mjs
 */
const BASE = process.argv[2] || 'http://127.0.0.1:8788';
const EMAIL = `qa-admin-${Date.now()}@makimoohome.com`;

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
  console.log(`== G2/G3 admin 冒烟 @ ${BASE} ==`);
  const r0 = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email: EMAIL }) });
  const r0b = await api('/api/social/auth-verify', { method: 'POST', body: JSON.stringify({ email: EMAIL, code: r0.json.devCode }) });
  check('注册登录', r0b.json.ok === true, `uid=${r0b.json.uid?.slice(0, 8)}`);
  const uid = r0b.json.uid;

  // 负向调整（减分到底数以下 → 允许负余额可见）
  const a1 = await api('/api/social/points-admin', { method: 'POST', body: JSON.stringify({ uid, delta: -10, reason: '客服补偿测试（扣回误发）', by: 'collab-tester' }) });
  check('admin 减分 -10（signup 默认 0，允许负余额）', a1.json.ok === true && a1.json.balance === -10, `balance=${a1.json.balance}`);
  const a2 = await api('/api/social/points-admin', { method: 'POST', body: JSON.stringify({ uid, delta: 150, reason: '客诉补偿：物流延误', by: 'collab-tester' }) });
  check('admin 加分 +150', a2.json.ok === true && a2.json.balance === 140, `balance=${a2.json.balance}`);
  const a3 = await api('/api/social/points-admin', { method: 'POST', body: JSON.stringify({ uid, delta: 5, reason: '' }) });
  check('缺 reason 拒绝', a3.json.ok === false && /reason/i.test(a3.json.error || ''), a3.json.error || '');
  const l1 = await api('/api/social/points-admin', { method: 'POST', body: JSON.stringify({ op: 'log', uid }) });
  const adminEntries = (l1.json.entries || []).filter((e) => e.reason.startsWith('[admin:collab-tester]'));
  check('流水含 2 条 [admin:collab-tester] 标记', adminEntries.length === 2, `count=${adminEntries.length}`);

  // 负债监控
  const d1 = await api('/api/social/points-admin?revenueBase=50');
  check('负债扫描成功', d1.json.ok === true, `accounts=${d1.json.accountCount} total=${d1.json.totalPoints}`);
  check('含本测试账号（uid 前缀）', (d1.json.accounts || []).some((a) => a.uidPrefix === uid.slice(0, 8)), JSON.stringify((d1.json.accounts || []).slice(0, 3)));
  check('2% 红线告警触发（基数 50 → $7 > $1）', d1.json.over === true, `ratio=${d1.json.ratio}% usd=$${d1.json.usd}`);
  const d2 = await api('/api/social/points-admin?revenueBase=100000');
  check('基数 10 万 → 不告警', d2.json.over === false, `ratio=${d2.json.ratio}%`);

  console.log(`\n== 结果：${fails === 0 ? 'ALL PASS' : fails + ' FAIL'} ==`);
  process.exit(fails === 0 ? 0 : 1);
})();
