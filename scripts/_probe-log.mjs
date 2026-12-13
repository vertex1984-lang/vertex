#!/usr/bin/env node
// 调试 op:log 原始输出（一次性）。先注册拿 uid 再查。
const BASE = 'http://127.0.0.1:8788';
let cookie = '';
const EMAIL = `dbg-${Date.now()}@makimoohome.com`;
async function api(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, { ...opts, headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8788', ...(cookie ? { cookie } : {}), ...(opts.headers || {}) } });
  const sc = res.headers.get('set-cookie');
  const m = sc?.match(/mk_session=[^;]+/);
  if (m) cookie = m[0];
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const r0 = await api('/api/social/auth-request', { method: 'POST', body: JSON.stringify({ email: EMAIL }) });
const r0b = await api('/api/social/auth-verify', { method: 'POST', body: JSON.stringify({ email: EMAIL, code: r0.json.devCode }) });
console.log('uid:', r0b.json.uid);
const a = await api('/api/social/points-admin', { method: 'POST', body: JSON.stringify({ uid: r0b.json.uid, delta: -5, reason: 'dbg', by: 'tester' }) });
console.log('adjust:', a.status, JSON.stringify(a.json).slice(0, 200));
const l = await api('/api/social/points-admin', { method: 'POST', body: JSON.stringify({ op: 'log', uid: r0b.json.uid }) });
console.log('log status:', l.status);
console.log('log body:', JSON.stringify(l.json).slice(0, 600));
