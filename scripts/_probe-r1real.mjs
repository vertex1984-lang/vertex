#!/usr/bin/env node
// R1 真环境验证（本地 wrangler + devCode，不向真实客户发信）：自动取最近有邮箱的真实客户 → 登录 → 聚合订单
import fs from 'node:fs';
const vars = {};
for (const line of fs.readFileSync('.dev.vars', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) vars[m[1]] = m[2];
}
const mask = (e) => (e ? `${e.slice(0, 3)}***${e.slice(e.indexOf('@'))}` : '(无)');
let cookie = '';
async function api(path, opts = {}) {
  const res = await fetch('http://127.0.0.1:8788' + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8788', ...(cookie ? { cookie } : {}), ...(opts.headers || {}) },
  });
  const sc = res.headers.get('set-cookie');
  const m = sc?.match(/mk_session=[^;]+/);
  if (m) cookie = m[0];
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

// 1) Shopify 取最近有 customer.email 的订单（邮箱不打印）
const t = await (await fetch('https://' + vars.SHOPIFY_ADMIN_SHOP + '/admin/oauth/access_token', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credentials', client_id: vars.SHOPIFY_ADMIN_CLIENT_ID, client_secret: vars.SHOPIFY_ADMIN_CLIENT_SECRET }),
})).json();
const H = { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': t.access_token };
const ord = await (await fetch('https://' + vars.SHOPIFY_ADMIN_SHOP + '/admin/api/2025-01/graphql.json', {
  method: 'POST', headers: H,
  body: JSON.stringify({ query: '{ orders(first: 5, reverse: true, query: "email:*") { nodes { name createdAt customer { email } } } }' }),
})).json();
const withEmail = (ord.data?.orders?.nodes ?? []).find((o) => o.customer?.email);
if (!withEmail) { console.log('FAIL: 店内没有带邮箱的订单'); process.exit(1); }
const EMAIL = withEmail.customer.email;
console.log('目标客户邮箱（脱敏）:', mask(EMAIL), '· 订单', withEmail.name);

// 2) 本地 OTP 登录（devCode，不外发）
const r0 = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email: EMAIL }) });
console.log('devCode:', r0.json.devCode ? '已取(本地)' : '(无)', r0.json.error || '');
const r1 = await api('/api/social/auth-verify', { method: 'POST', body: JSON.stringify({ email: EMAIL, code: r0.json.devCode }) });
console.log('login ok:', r1.json.ok === true);

// 3) R1 聚合
const o = await api('/api/social/orders?limit=10');
console.log('degraded:', o.json.degraded === true, '| total:', o.json.total, '| note:', o.json.note, '| detail:', o.json.detail);
for (const ord2 of o.json.orders ?? []) {
  console.log(`  #${ord2.tail} · ${ord2.status.toLowerCase()} · $${ord2.totalPrice} · ${ord2.createdAt.slice(0, 10)} · items=${ord2.items.length} · address=${ord2.address ? '有(仅本人)' : '无'}`);
}
console.log('cursor:', o.json.cursor);
