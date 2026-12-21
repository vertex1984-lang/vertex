#!/usr/bin/env node
// R7 webhook 本地验证（一次性）：伪造 orders/refunded 通知（正确 HMAC）→ 权益应被回收
import crypto from 'node:crypto';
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
const EMAIL = `qa-wh-${Date.now()}@makimoohome.com`;

// 注册 + admin 加一 gift 权益（manual-pending）→ 模拟其订单取消
const r0 = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email: EMAIL }) });
const r0b = await api('/api/social/auth-verify', { method: 'POST', body: JSON.stringify({ email: EMAIL, code: r0.json.devCode }) });
const uid = r0b.json.uid;

// 直接构造 gift 权益（模拟已兑换赠礼）
const now = Date.now();
const entKey = `ent:${uid}:gift:${now}`;
// 先earn再redeem太重——用 admin adjust 不产权益；改直接写 entitlement（与真实兑换产物同构）
const fakeEnt = { id: `gift:test:${now}`, uid, type: 'gift', kind: 'gift', title: 'Gift with order', status: 'manual-pending', createdAt: new Date(now).toISOString() };
// 通过本地 KV 不可直接写——用真实路径：earn 不产权益。故走 redeem：临时月限放宽+种子分
await api('/api/social/points-config', { method: 'PUT', body: JSON.stringify({ rules: { redeemMonthlyLimit: 10, earnMonthlyCap: 6000 } }) });
await api('/api/social/points/earn', { method: 'POST', body: JSON.stringify({ email: EMAIL, delta: 500, reason: 'wh-test seed' }) });
const rd = await api('/api/social/points', { method: 'POST', body: JSON.stringify({ tier: 'gift' }) });
check('兑换 gift（manual-pending）', rd.json.ok === true, JSON.stringify(rd.json.entitlement || rd.json).slice(0, 120));

function check(name, cond, detail = '') {
  console.log(`[${cond ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`);
  if (!cond) process.exitCode = 1;
}

// 发送 webhook（正确 HMAC）
const body = JSON.stringify({ id: 999888, email: EMAIL, name: '#9999' });
const sig = crypto.createHmac('sha256', vars.SHOPIFY_WEBHOOK_SECRET || 'whsec-local-test-7c4d').update(body).digest('base64');
const wh = await fetch('http://127.0.0.1:8788/api/webhooks/orders', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Shopify-Topic': 'orders/refunded', 'X-Shopify-Hmac-Sha256': sig },
  body,
});
check('webhook 200', wh.status === 200, `status=${wh.status}`);
await new Promise((r) => setTimeout(r, 500));

// 核验：该 uid 的 gift 权益应被 revoked（webhook 按 email→uid 找 entitlements）
const s = await api('/api/social/points');
const ent = (s.json.entitlements || []).find((e) => e.kind === 'gift');
check('gift 权益状态 revoked', ent?.status === 'revoked', JSON.stringify(ent)?.slice(0, 160));

// 错误签名 → 401
const bad = await fetch('http://127.0.0.1:8788/api/webhooks/orders', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shopify-Hmac-Sha256': 'bad-signature' }, body,
});
check('错误签名 401', bad.status === 401, `status=${bad.status}`);
