#!/usr/bin/env node
// R3 真单认领验证（本地 KV，一次性）：取真实订单尾 4 位 → 该邮箱 devCode → 认领 → 核验 claim
import fs from 'node:fs';
const vars = {};
for (const line of fs.readFileSync('.dev.vars', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) vars[m[1]] = m[2];
}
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
const t = await (await fetch('https://' + vars.SHOPIFY_ADMIN_SHOP + '/admin/oauth/access_token', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credentials', client_id: vars.SHOPIFY_ADMIN_CLIENT_ID, client_secret: vars.SHOPIFY_ADMIN_CLIENT_SECRET }),
})).json();
const H = { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': t.access_token };
const ord = await (await fetch('https://' + vars.SHOPIFY_ADMIN_SHOP + '/admin/api/2025-01/graphql.json', {
  method: 'POST', headers: H,
  body: JSON.stringify({ query: '{ orders(first: 5, reverse: true, query: "email:*") { nodes { name customer { email } } } }' }),
})).json();
const withEmail = (ord.data?.orders?.nodes ?? []).find((o) => o.customer?.email);
const name = withEmail.name;
const tail = name.replace(/\D/g, '').slice(-4);
const email = withEmail.customer.email;
console.log('目标真实单:', name, '· tail=', tail, '· 邮箱(脱敏):', email.slice(0, 3) + '***');

// 会话：该邮箱本地 devCode 登录
const r0 = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email }) });
const r0b = await api('/api/social/auth-verify', { method: 'POST', body: JSON.stringify({ email, code: r0.json.devCode }) });
console.log('login:', r0b.json.ok === true);

// 认领（重新收码：登录已消费上一枚）
const c0 = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email }) });
const c = await api('/api/social/order-claim', { method: 'POST', body: JSON.stringify({ orderTail: tail, email, code: c0.json.devCode }) });
console.log('claim:', JSON.stringify(c.json).slice(0, 200));
// 聚合核验：认领单邮箱的订单应出现在 GET orders
const o = await api('/api/social/orders?limit=10');
console.log('orders total:', o.json.total, '| tails:', (o.json.orders ?? []).map((x) => x.tail).join(','));
