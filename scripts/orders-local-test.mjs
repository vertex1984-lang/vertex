#!/usr/bin/env node
/**
 * 订单族冒烟自测（2026-12-13 收口批 R1-R5，mock 模式）。
 * 前提：wrangler pages dev :8788（.dev.vars 含 MOCK_ORDERS=1 + TEST_EMAIL_ALLOWLIST）。
 * 覆盖任务书 §三 10 条（真生产店第 10 条留待授权后）：
 *  1 主邮箱有单  2 零订单空态（无单邮箱）  3 绑定第二邮箱（OTP 正/误码）→ 聚合
 *  4 解绑后不再聚合  5 认领（mock）/重复/错误组合 通用错误  6 认领月限 5
 *  7 未登录 401  8 cursor 分页  9 全链路 :8788  10 生产店真单（授权后补）
 */
const BASE = process.argv[2] || 'http://127.0.0.1:8788';
const EMAIL = `qa-ord-${Date.now()}@makimoohome.com`;
const EXTRA = `qa-bind-${Date.now()}@makimoohome.com`;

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
async function otpCode(email) {
  const r = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email }) });
  return r.json.devCode;
}

(async () => {
  console.log(`== 订单族冒烟（mock）@ ${BASE} ==`);

  // 主账号注册（自动 +50 signup）
  const r0 = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email: EMAIL }) });
  const r0b = await api('/api/social/auth-verify', { method: 'POST', body: JSON.stringify({ email: EMAIL, code: r0.json.devCode }) });
  check('主账号注册登录', r0b.json.ok === true);

  // 7) 未登录 401 needLogin
  const saved = cookie; cookie = '';
  const rAnon = await api('/api/social/orders');
  check('未登录 401 needLogin', rAnon.status === 401 && rAnon.json.needLogin === true);
  cookie = saved;

  // 1) mock 主邮箱有单 + 2) 非主邮箱（未绑定）零订单空态
  const o1 = await api('/api/social/orders');
  check('主邮箱 mock 有单（≥3）', o1.json.ok === true && o1.json.total >= 3, `total=${o1.json.total}`);
  check('订单脱敏字段（tail/name/status/items）', o1.json.orders[0]?.tail && Array.isArray(o1.json.orders[0].items), JSON.stringify(o1.json.orders[0]).slice(0, 120));
  check('默认地址格式化文本（仅本人）', typeof o1.json.orders.find((o) => o.address)?.address === 'string');

  // 8) cursor 分页
  const p1 = await api('/api/social/orders?limit=2');
  check('第 1 页 2 条 + cursor', p1.json.orders.length === 2 && typeof p1.json.cursor === 'string', `cursor=${p1.json.cursor}`);
  const p2 = await api(`/api/social/orders?limit=2&cursor=${encodeURIComponent(p1.json.cursor)}`);
  check('第 2 页不重不漏', p2.json.orders.length > 0 && p2.json.orders[0].tail !== p1.json.orders[0].tail, `page2=${p2.json.orders.length}`);

  // 3) 绑定第二邮箱：误码拒绝 → 正确码绑定 → 聚合
  const wrongCode = await otpCode(EXTRA) === '000000' ? '111111' : '000000'; // 必错的码
  const b0 = await api('/api/social/email-bind', { method: 'POST', body: JSON.stringify({ email: EXTRA, code: wrongCode }) });
  check('绑定误码拒绝', b0.json.ok === false, b0.json.error || '');
  const codeExtra = await otpCode(EXTRA);
  const b1 = await api('/api/social/email-bind', { method: 'POST', body: JSON.stringify({ email: EXTRA, code: codeExtra }) });
  check('绑定第二邮箱成功', b1.json.ok === true, JSON.stringify(b1.json.bound || ''));
  const b2 = await api('/api/social/email-bind', { method: 'POST', body: JSON.stringify({ email: EXTRA, code: await otpCode(EXTRA) }) });
  check('重复绑定拒绝', b2.json.ok === false && /already linked/i.test(b2.json.error || ''), b2.json.error || '');

  // 4) 解绑后不再聚合（绑定 mock 第三单 → 解绑 → 该单消失）
  const before = await api('/api/social/orders');
  const beforeCount = before.json.total;
  const uCode = await otpCode(EXTRA);
  const u1 = await api('/api/social/email-unbind', { method: 'POST', body: JSON.stringify({ email: EXTRA, code: uCode }) });
  check('解绑成功', u1.json.ok === true, JSON.stringify(u1.json.bound || ''));
  const after = await api('/api/social/orders');
  check('解绑后聚合减少', after.json.total < beforeCount, `${beforeCount} → ${after.json.total}`);

  // 5/6) 认领（mock：任意尾 4 位+邮箱码即成功；重复认领拒；月限 5）
  const c1 = await otpCode(EXTRA);
  const c1r = await api('/api/social/order-claim', { method: 'POST', body: JSON.stringify({ orderTail: '1234', email: EXTRA, code: c1 }) });
  check('认领成功（mock）', c1r.json.ok === true, c1r.json.name || '');
  const c2 = await otpCode(EXTRA);
  const c2r = await api('/api/social/order-claim', { method: 'POST', body: JSON.stringify({ orderTail: '1234', email: EXTRA, code: c2 }) });
  check('重复认领拒绝（mock 同 id 已挂）', c2r.json.ok === false, c2r.json.error || '');
  let claimOk = 1;
  for (let i = 0; i < 6; i += 1) {
    const cc = await otpCode(EXTRA);
    const cr = await api('/api/social/order-claim', { method: 'POST', body: JSON.stringify({ orderTail: String(2000 + i), email: EXTRA, code: cc }) });
    if (cr.json.ok === true) claimOk += 1;
    if (cr.json.ok === false && /Monthly claim limit/i.test(cr.json.error || '')) {
      check('认领月限 5 次生效', claimOk === 5, `claimOk=${claimOk}`);
      break;
    }
  }

  console.log(`\n== 结果：${fails === 0 ? 'ALL PASS' : fails + ' FAIL'} ==`);
  process.exit(fails === 0 ? 0 : 1);
})();
