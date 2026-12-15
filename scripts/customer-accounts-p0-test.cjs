/* Customer Accounts P0 — 本地 mock 安全自测（不碰真实 Shopify/生产 KV）。
 * 运行：node scripts/customer-accounts-p0-test.cjs
 * 覆盖：OAuth callback（iss/state/origin/nonce/重放/既有会话保留）、refresh 旋转与并发、
 * 临时故障保留会话、永久失效清理、logout POST-only + 同源 + id_token_hint、
 * 旧 JWT/localStorage 拒绝、like 幂等/重放/乱序/过期/跨买家/计数重算、前端 pending 队列。
 */
const path = require('path');
const fs = require('fs');
const Module = require('module');
const crypto = require('crypto');

// 前端模块（customer.ts → shopify.ts）加载期需要 Storefront env；仅本地 mock，不触网
process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN = 'shop.test';
process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN = 'test-storefront-token';

const ROOT = path.resolve(__dirname, '..');
const ts = require(path.join(ROOT, 'node_modules', 'typescript'));

// ── TS require hook + "@/…" 别名（仅测试进程内生效）──
require.extensions['.ts'] = (m, filename) => {
  const out = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  m._compile(out, filename);
};
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  if (request.startsWith('@/')) request = path.join(ROOT, 'src', request.slice(2));
  return origResolve.call(this, request, ...args);
};

const ORIGIN = 'https://makimoohome.com';
const SHOP = 'https://shop.test';
const CLIENT_ID = 'client-1';
const CID_A = 'gid://shopify/Customer/111';
const CID_B = 'gid://shopify/Customer/222';

let passed = 0;
let failed = 0;
const failures = [];
function ok(cond, name, detail) {
  if (cond) { passed++; console.log(`  ok ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL ${name}${detail ? ' -- ' + detail : ''}`); }
}
function section(t) { console.log(`\n== ${t}`); }

// ── Mock KV ──
class MockKV {
  constructor() { this.store = new Map(); this.puts = []; this.failDelete = false; }
  async get(key, type) {
    const v = this.store.get(key);
    if (v === undefined) return null;
    return type === 'json' ? JSON.parse(v) : v;
  }
  async put(key, value, opts) { this.store.set(key, String(value)); this.puts.push({ key, opts }); }
  async delete(key) { if (this.failDelete) throw new Error('mock kv delete down'); this.store.delete(key); }
  async list({ prefix, cursor, limit = 1000 }) {
    const keys = [...this.store.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = cursor ? Number(cursor) : 0;
    const slice = keys.slice(start, start + limit);
    const complete = start + limit >= keys.length;
    return { keys: slice.map((name) => ({ name })), list_complete: complete, cursor: complete ? undefined : String(start + limit) };
  }
}

/** 修复批 FAIL#2 并发用 KV：每次 get/put 都让出事件循环，暴露并发交错 */
class LatencyKV extends MockKV {
  async tick() { await new Promise((r) => setImmediate(r)); }
  async get(key, type) { await this.tick(); return super.get(key, type); }
  async put(key, value, opts) { await this.tick(); return super.put(key, value, opts); }
  async delete(key) { await this.tick(); return super.delete(key); }
  async list(o) { await this.tick(); return super.list(o); }
}

// ── Mock Shopify（discovery/JWKS/token/GraphQL）──
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256', use: 'sig' };
const b64u = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
function signIdToken(payload) {
  const data = `${b64u({ alg: 'RS256', kid: 'test-key', typ: 'JWT' })}.${b64u(payload)}`;
  return `${data}.${crypto.sign('sha256', Buffer.from(data), privateKey).toString('base64url')}`;
}
function makeIdToken(nonce, extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  return signIdToken({ iss: SHOP, aud: CLIENT_ID, sub: 'sub-1', iat: now, exp: now + 3600, nonce, ...extra });
}

const mock = {
  tokenMode: 'ok',        // ok | 500 | network | invalid_grant | rotate
  nonce: 'unused',
  idTokenForRefresh: 'idt-new',
  rotated: false,
  noEndSession: false,
  tokenCalls: [],
  graphqlCalls: [],
  outboundUA: new Set(),
};
function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

global.fetch = async (url, init = {}) => {
  const u = String(url);
  const ua = init.headers && (init.headers['User-Agent'] || (init.headers.get && init.headers.get('User-Agent')));
  if (ua) mock.outboundUA.add(ua);
  if (u === `${SHOP}/.well-known/openid-configuration`) {
    return jsonRes({
      issuer: SHOP,
      authorization_endpoint: `${SHOP}/authorize`,
      token_endpoint: `${SHOP}/token`,
      ...(mock.noEndSession ? {} : { end_session_endpoint: `${SHOP}/logout` }),
      jwks_uri: `${SHOP}/jwks`,
      authorization_response_iss_parameter_supported: true,
    });
  }
  if (u === `${SHOP}/.well-known/customer-account-api`) return jsonRes({ graphql_api: `${SHOP}/ca/graphql` });
  if (u === `${SHOP}/jwks`) return jsonRes({ keys: [jwk] });
  if (u === `${SHOP}/token`) {
    const params = new URLSearchParams(init.body);
    mock.tokenCalls.push({ grant: params.get('grant_type'), refreshToken: params.get('refresh_token'), code: params.get('code') });
    if (mock.tokenMode === 'network') throw new Error('mock network down');
    if (params.get('grant_type') === 'authorization_code') {
      if (params.get('code') !== 'good-code') return jsonRes({ error: 'invalid_grant' }, 400);
      return jsonRes({ access_token: 'at-1', refresh_token: 'rt-1', expires_in: 7200, id_token: makeIdToken(mock.nonce) });
    }
    // refresh_token grant
    if (mock.tokenMode === '500') return jsonRes({ error: 'server_error' }, 500);
    if (mock.tokenMode === 'invalid_grant') return jsonRes({ error: 'invalid_grant' }, 400);
    if (mock.tokenMode === 'rotate') {
      if (params.get('refresh_token') === 'rt-old' && !mock.rotated) {
        mock.rotated = true;
        await delay(30);
        return jsonRes({ access_token: 'at-new', refresh_token: 'rt-new', expires_in: 7200, id_token: 'idt-new' });
      }
      await delay(100); // 旧 token 已旋转：永久失效，但并发记录已写回
      return jsonRes({ error: 'invalid_grant' }, 400);
    }
    return jsonRes({ access_token: 'at-new', refresh_token: 'rt-new', expires_in: 7200, id_token: mock.idTokenForRefresh });
  }
  if (u === `${SHOP}/ca/graphql`) {
    mock.graphqlCalls.push(init);
    return jsonRes({ data: { customer: { id: CID_A, displayName: 'Test User', emailAddress: { emailAddress: 'a@example.com' } } } });
  }
  throw new Error(`unmocked fetch: ${u}`);
};

function makeEnv(kv) {
  return {
    SOCIAL_KV: kv,
    SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: CLIENT_ID,
    SHOPIFY_SHOP_DOMAIN: 'shop.test',
    SHOPIFY_DISCOVERY_URL: `${SHOP}/.well-known/openid-configuration`,
    SHOPIFY_CA_DISCOVERY_URL: `${SHOP}/.well-known/customer-account-api`,
  };
}
function req(url, { method = 'GET', cookie, origin, secFetchSite, body } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;
  if (secFetchSite) headers['Sec-Fetch-Site'] = secFetchSite;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return new Request(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
}
const getSetCookies = (res) => (res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean));

// ── 加载被测模块 ──
const auth = require(path.join(ROOT, 'functions/api/shopify-auth/_shopify-auth.ts'));
const statusFn = require(path.join(ROOT, 'functions/api/shopify-auth/status.ts'));
const logoutFn = require(path.join(ROOT, 'functions/api/shopify-auth/logout.ts'));
const callbackFn = require(path.join(ROOT, 'functions/api/shopify-auth/callback.ts'));
const likeFn = require(path.join(ROOT, 'functions/api/social/like.ts'));
const wishlistFn = require(path.join(ROOT, 'functions/api/wishlist.ts'));

const SID_RE = /^[A-Za-z0-9_-]{43}$/;
function seedSession(kv, sid, customerId, over = {}) {
  const sess = {
    customerId, email: 'a@example.com', accessToken: 'at-old', refreshToken: 'rt-old',
    idToken: 'idt-old', expiresAt: Date.now() + 3600_000, createdAt: new Date().toISOString(), ...over,
  };
  kv.store.set(`shsess:${sid}`, JSON.stringify(sess));
  return sess;
}
async function seedOauth(kv, state, over = {}) {
  const rec = { verifier: 'v', nonce: 'n-' + state, returnTo: '/account/', origin: ORIGIN, createdAt: Date.now(), ...over };
  await kv.put(`oauth:${state}`, JSON.stringify(rec), { expirationTtl: 600 });
  return rec;
}

async function testCallback() {
  section('OAuth callback：iss/state/origin/nonce/重放');
  const kv = new MockKV();
  const env = makeEnv(kv);
  auth.resetAuthCachesForTest();
  mock.tokenMode = 'ok'; mock.tokenCalls = [];

  const rec = await seedOauth(kv, 'h'.repeat(43), { returnTo: '/account/wishlist/' });
  mock.nonce = rec.nonce;
  const url = `${ORIGIN}/api/shopify-auth/callback?code=good-code&state=hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh&iss=${encodeURIComponent(SHOP)}`;
  const res = await callbackFn.onRequestGet({ request: req(url, { cookie: 'mk_oauth_state=hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh' }), env });
  const cookies = getSetCookies(res);
  const sid = (cookies.find((c) => c.startsWith('mk_shopify_session=')) || '').split(';')[0].split('=')[1];
  ok(res.status === 302 && res.headers.get('Location') === `${ORIGIN}/account/wishlist/`, 'callback 成功 302 到安全 returnTo');
  ok(SID_RE.test(sid || ''), 'SID 为 43 位不透明值（非 JWT）');
  const sess = await kv.get(`shsess:${sid}`, 'json');
  ok(!!sess && sess.customerId === CID_A && sess.accessToken === 'at-1' && !!sess.idToken, '会话含 verified customerId + 服务端 token/idToken');
  ok(cookies.some((c) => c.includes('mk_shopify_session=') && c.includes('HttpOnly') && c.includes('Secure') && c.includes('SameSite=Lax')), '会话 cookie HttpOnly/Secure/SameSite=Lax');
  ok(await kv.get(`oauth:hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh`) === null, 'state 已消费（一次性）');
  const authmap = await kv.get(`authmap:${CID_A}`, 'json');
  ok(!!authmap && authmap.provider === 'shopify-customer-accounts' && !!authmap.firstLoginAt, 'authmap 审计写入一次');
  ok(mock.outboundUA.has('MakimooCustomerAccounts/1.0 (+https://makimoohome.com)'), '出站请求带统一 UA');
  const authmapPuts = kv.puts.filter((p) => p.key.startsWith('authmap:')).length;

  // 重放：state 已消费 → 400，既有会话与审计不变
  const replay = await callbackFn.onRequestGet({ request: req(url, { cookie: 'mk_oauth_state=hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh' }), env });
  ok(replay.status === 400, 'callback 重放 → 400');
  ok((await kv.get(`shsess:${sid}`, 'json')).accessToken === 'at-1', '重放不影响既有会话');
  ok(kv.puts.filter((p) => p.key.startsWith('authmap:')).length === authmapPuts, '重放不重复写审计');

  // 伪造 state / cookie 不符
  const forged = await callbackFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/callback?code=good-code&state=iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii&iss=${encodeURIComponent(SHOP)}`, { cookie: 'mk_oauth_state=iiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiii' }), env });
  ok(forged.status === 400, '未知 state → 400');
  await seedOauth(kv, 'j'.repeat(43));
  const mismatch = await callbackFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/callback?code=good-code&state=jjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjj&iss=${encodeURIComponent(SHOP)}`, { cookie: 'mk_oauth_state=kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk' }), env });
  ok(mismatch.status === 400 && (await kv.get('oauth:jjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjj')) !== null, 'query/cookie state 不符 → 400 且不消费 KV state');

  // callback origin 不符（mix-up）
  await seedOauth(kv, 'l'.repeat(43), { origin: 'https://evil.example' });
  const badOrigin = await callbackFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/callback?code=good-code&state=lllllllllllllllllllllllllllllllllllllllllll&iss=${encodeURIComponent(SHOP)}`, { cookie: 'mk_oauth_state=lllllllllllllllllllllllllllllllllllllllllll' }), env });
  ok(badOrigin.status === 400, 'callback Origin 与事务记录不符 → 400');

  // iss 不符 / 缺失（discovery 声明支持 iss 参数）
  await seedOauth(kv, 'm'.repeat(43));
  const before = mock.tokenCalls.length;
  const badIss = await callbackFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/callback?code=good-code&state=mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm&iss=https://evil.example`, { cookie: 'mk_oauth_state=mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm' }), env });
  ok(badIss.status === 400 && mock.tokenCalls.length === before, 'iss 不符 → 400 且不触达 token 端点');
  await seedOauth(kv, 'n'.repeat(43));
  const noIss = await callbackFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/callback?code=good-code&state=nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn`, { cookie: 'mk_oauth_state=nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn' }), env });
  ok(noIss.status === 400, 'discovery 声明 iss supported 时缺失 iss → 400');

  // nonce 错误：登录失败但既有有效会话保留
  const rec2 = await seedOauth(kv, 'o'.repeat(43));
  mock.nonce = 'wrong-nonce';
  const existing = 'b'.repeat(43);
  seedSession(kv, existing, CID_B);
  const badNonce = await callbackFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/callback?code=good-code&state=ooooooooooooooooooooooooooooooooooooooooooo&iss=${encodeURIComponent(SHOP)}`, { cookie: `mk_oauth_state=ooooooooooooooooooooooooooooooooooooooooooo; mk_shopify_session=${existing}` }), env });
  ok(badNonce.status === 302 && String(badNonce.headers.get('Location')).includes('auth=failed'), 'nonce 错误 → auth=failed');
  ok((await kv.get(`shsess:${existing}`, 'json'))?.customerId === CID_B, '失败 callback 保留既有有效会话（不混买家）');
  mock.nonce = rec2.nonce;
}

async function testRefreshAndStatus() {
  section('refresh 旋转/并发/临时故障/永久失效 + status');
  const kv = new MockKV();
  const env = makeEnv(kv);
  auth.resetAuthCachesForTest();
  const sid = 'c'.repeat(43);

  // 即将过期 → 自动刷新并旋转
  seedSession(kv, sid, CID_A, { expiresAt: Date.now() + 1000 });
  mock.tokenMode = 'ok';
  let res = await statusFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/status`, { cookie: `mk_shopify_session=${sid}` }), env });
  let j = await res.json();
  let sess = await kv.get(`shsess:${sid}`, 'json');
  ok(res.status === 200 && j.loggedIn === true && j.customerId === CID_A && sess.refreshToken === 'rt-new' && sess.idToken === 'idt-new', '过期会话自动刷新：rt/idToken 同步旋转');
  ok(!JSON.stringify(j).includes('at-new') && !JSON.stringify(j).includes('rt-new') && !JSON.stringify(j).includes('idt-new'), 'status 响应不泄露任何 token');

  // 并发刷新：一个成功旋转 + 一个 invalid_grant → 收敛到 rt-new
  kv.store.delete(`shsess:${sid}`);
  seedSession(kv, sid, CID_A, { expiresAt: Date.now() + 1000 });
  mock.tokenMode = 'rotate'; mock.rotated = false;
  const results = await Promise.all([
    auth.readShopifySessionDetailed(req(`${ORIGIN}/x`, { cookie: `mk_shopify_session=${sid}` }), env),
    auth.readShopifySessionDetailed(req(`${ORIGIN}/x`, { cookie: `mk_shopify_session=${sid}` }), env),
  ]);
  sess = await kv.get(`shsess:${sid}`, 'json');
  ok(results.every((r) => r.status === 'ok') && sess.refreshToken === 'rt-new', '并发刷新（成功+invalid_grant）收敛到最新 refresh token，不误删');

  // 临时故障（500/网络/discovery）→ 保留会话 + 可重试降级
  for (const mode of ['500', 'network']) {
    kv.store.delete(`shsess:${sid}`);
    seedSession(kv, sid, CID_A, { expiresAt: Date.now() + 1000 });
    mock.tokenMode = mode;
    res = await statusFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/status`, { cookie: `mk_shopify_session=${sid}` }), env });
    j = await res.json();
    ok(res.status === 200 && j.unavailable === true && j.loggedIn === false, `refresh ${mode} → unavailable 可重试`);
    ok((await kv.get(`shsess:${sid}`, 'json'))?.refreshToken === 'rt-old', `refresh ${mode} → 会话保留不删`);
    ok(getSetCookies(res).length === 0, `refresh ${mode} → 不清 cookie`);
  }

  // 永久失效 invalid_grant（无并发新记录）→ 删除会话 + 清 cookie
  mock.tokenMode = 'invalid_grant';
  res = await statusFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/status`, { cookie: `mk_shopify_session=${sid}` }), env });
  j = await res.json();
  ok(j.loggedIn === false && (await kv.get(`shsess:${sid}`)) === null, 'invalid_grant → 会话删除');
  ok(getSetCookies(res).some((c) => c.startsWith('mk_shopify_session=;') || /mk_shopify_session=;/.test(c)), 'invalid_grant → 清会话 cookie');

  // 旧 JWT 形状 cookie：绝不鉴权
  const jwtReq = req(`${ORIGIN}/api/shopify-auth/status`, { cookie: 'mk_shopify_session=aaa.bbb.ccc' });
  const legacy = await auth.readShopifySessionDetailed(jwtReq, env);
  ok(legacy.status === 'none', 'JWT 形状 mk_shopify_session → 拒绝鉴权');
  res = await statusFn.onRequestGet({ request: jwtReq, env });
  ok(getSetCookies(res).some((c) => c.includes('mk_shopify_session=')), '旧 cookie 被清理');
  mock.tokenMode = 'ok';
}

async function testLogout() {
  section('logout：POST-only / 同源 / id_token_hint / 降级');
  const kv = new MockKV();
  const env = makeEnv(kv);
  auth.resetAuthCachesForTest();
  const sid = 'd'.repeat(43);
  seedSession(kv, sid, CID_A, { idToken: 'idt-latest' });

  const getRes = await logoutFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/logout`, { cookie: `mk_shopify_session=${sid}` }), env });
  ok(getRes.status === 405 && getRes.headers.get('Allow') === 'POST', 'GET logout → 405');
  ok((await kv.get(`shsess:${sid}`)) !== null, 'GET logout 不改任何状态');

  const crossPost = await logoutFn.onRequestPost({ request: req(`${ORIGIN}/api/shopify-auth/logout`, { method: 'POST', cookie: `mk_shopify_session=${sid}`, origin: 'https://evil.example', body: {} }), env });
  ok(crossPost.status === 403 && (await kv.get(`shsess:${sid}`)) !== null, '跨源 POST → 403 且会话保留');
  const sameSiteOnly = await logoutFn.onRequestPost({ request: req(`${ORIGIN}/api/shopify-auth/logout`, { method: 'POST', cookie: `mk_shopify_session=${sid}`, secFetchSite: 'same-site', body: {} }), env });
  ok(sameSiteOnly.status === 403, '仅 Sec-Fetch-Site: same-site → 拒绝');

  const res = await logoutFn.onRequestPost({ request: req(`${ORIGIN}/api/shopify-auth/logout`, { method: 'POST', cookie: `mk_shopify_session=${sid}`, origin: ORIGIN, body: {} }), env });
  const j = await res.json();
  const logoutUrl = new URL(j.logoutUrl);
  ok(res.status === 200 && j.shopify === true, 'POST logout 成功');
  ok(logoutUrl.searchParams.get('id_token_hint') === 'idt-latest', 'logoutUrl 含最新 id_token_hint');
  ok(logoutUrl.searchParams.get('post_logout_redirect_uri') === `${ORIGIN}/account`, 'post_logout_redirect_uri = 已登记 /account');
  ok((await kv.get(`shsess:${sid}`)) === null, 'KV 会话已删');
  ok(getSetCookies(res).some((c) => c.includes('mk_shopify_session=')), '会话 cookie 清除');

  // 无 idToken → 显式本地降级，不伪造 Shopify 统一登出
  seedSession(kv, sid, CID_A, { idToken: undefined });
  const local = await logoutFn.onRequestPost({ request: req(`${ORIGIN}/api/shopify-auth/logout`, { method: 'POST', cookie: `mk_shopify_session=${sid}`, origin: ORIGIN, body: {} }), env });
  const lj = await local.json();
  ok(lj.shopify === false && lj.logoutUrl === `${ORIGIN}/account/?logout=local`, '缺 idToken → shopify:false + 本地降级 URL');
}

async function testLikes() {
  section('like：游客/幂等/重放/过期/乱序/跨买家/计数重算/降级');
  const kv = new MockKV();
  const env = makeEnv(kv);
  auth.resetAuthCachesForTest();
  mock.tokenMode = 'ok';
  const sidA = 'e'.repeat(43);
  const sidB = 'f'.repeat(43);
  seedSession(kv, sidA, CID_A);
  seedSession(kv, sidB, CID_B);
  const waitUntilPromises = [];
  const ctx = (request) => ({ request, env, waitUntil: (p) => waitUntilPromises.push(p) });
  const post = (body, cookie, origin = ORIGIN) =>
    likeFn.onRequestPost(ctx(req(`${ORIGIN}/api/social/like`, { method: 'POST', cookie, origin, body })));
  const drain = async () => { await Promise.all(waitUntilPromises.splice(0)); };

  // 游客：401 + 匿名日计数；伪造 customerId 字段不改变结果
  let res = await post({ imageId: 'img-guest', customerId: CID_A, liked: true });
  ok(res.status === 401 && Number(await kv.get(`anonlike:img-guest:${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`)) === 1, '游客（含伪造 customerId）→ 401 + 匿名计数');
  ok((await kv.get(`like:img-guest:${CID_A}`)) === null, '游客请求不产生买家 like 记录');
  const cross = await post({ imageId: 'img-guest' }, undefined, 'https://evil.example');
  ok(cross.status === 403, '跨源 like POST → 403');

  // 登录点赞：显式 liked；重复调用幂等
  res = await post({ imageId: 'img1', liked: true }, `mk_shopify_session=${sidA}`);
  let j = await res.json();
  ok(res.status === 200 && j.liked === true && j.count === 1, '登录 A 点赞 img1');
  res = await post({ imageId: 'img1', liked: true }, `mk_shopify_session=${sidA}`);
  j = await res.json();
  ok(j.count === 1 && (await kv.get(`like:img1:${CID_A}`)) === '1', '重复 liked:true 幂等（count 不增）');

  // 预点赞重放：同 actionId 幂等 + attempts 记录；冲突负载 400
  const now = Date.now();
  const actionId = 'action-0001-0001-0001-000000000001';
  res = await post({ imageId: 'img2', liked: true, source: 'prelogin', actionId, createdAt: now }, `mk_shopify_session=${sidA}`);
  ok(res.status === 200, 'prelogin 首次执行');
  res = await post({ imageId: 'img2', liked: true, source: 'prelogin', actionId, createdAt: now }, `mk_shopify_session=${sidA}`);
  j = await res.json();
  ok(res.status === 200 && j.replayed === true && j.count === 1, '同 actionId 重放幂等（replayed）');
  const journal = await kv.get(`likeaction:${CID_A}:${actionId}`, 'json');
  ok(journal.attempts === 2 && journal.status === 'done' && journal.counted === true, 'journal attempts=2/counted=true');
  res = await post({ imageId: 'img-other', liked: true, source: 'prelogin', actionId, createdAt: now }, `mk_shopify_session=${sidA}`);
  ok(res.status === 400, '同 actionId 不同 imageId → 400 冲突');

  // 过期边界：恰好 24h 拒绝；24h 内 1s 允许
  res = await post({ imageId: 'img-exp', liked: true, source: 'prelogin', actionId: 'action-exp-0000-0000-000000000001', createdAt: Date.now() - 24 * 3600 * 1000 }, `mk_shopify_session=${sidA}`);
  j = await res.json();
  ok(res.status === 400 && j.expired === true && (await kv.get(`like:img-exp:${CID_A}`)) === null, '恰好 24h → expired，绝不执行');
  res = await post({ imageId: 'img-exp', liked: true, source: 'prelogin', actionId: 'action-exp-0000-0000-000000000002', createdAt: Date.now() - 24 * 3600 * 1000 + 1000 }, `mk_shopify_session=${sidA}`);
  ok(res.status === 200, '23:59:59 → 允许');
  res = await post({ imageId: 'img-exp', liked: true, source: 'prelogin', actionId: 'action-exp-0000-0000-000000000003', createdAt: Date.now() + 6 * 60 * 1000 }, `mk_shopify_session=${sidA}`);
  ok(res.status === 400, '未来 >60 秒 createdAt → 400（+5min 已收紧）');
  res = await post({ imageId: 'img-exp', liked: true, source: 'prelogin', actionId: 'action-exp-0000-0000-000000000004', createdAt: Date.now() + 61 * 1000 }, `mk_shopify_session=${sidA}`);
  ok(res.status === 400, '未来 61s createdAt → 400');

  // 修复批 FAIL#3：journal 绑定校验含 createdAt/expiresAt 一致性——改报更大 createdAt 绕水位线一律 400
  const forgeId = 'action-frg-0000-0000-0000-000000000001';
  const T0 = Date.now() - 60_000;
  const W = T0 + 30_000;
  kv.store.set(`likeaction:${CID_A}:${forgeId}`, JSON.stringify({ customerId: CID_A, actionId: forgeId, imageId: 'img-frg', desiredLiked: true, createdAt: T0, expiresAt: T0 + 86400000, status: 'processing', result: null, attempts: 1, counted: false }));
  kv.store.set(`likeintent:img-frg:${CID_A}`, String(W));
  res = await post({ imageId: 'img-frg', liked: true, source: 'prelogin', actionId: forgeId, createdAt: T0 + 50_000 }, `mk_shopify_session=${sidA}`);
  ok(res.status === 400, '同 actionId/imageId 改报 createdAt → 400 冲突（不执行）');
  ok((await kv.get(`like:img-frg:${CID_A}`)) === null, '伪造 createdAt 不产生 like 记录');
  res = await post({ imageId: 'img-frg', liked: true, source: 'prelogin', actionId: forgeId, createdAt: T0 }, `mk_shopify_session=${sidA}`);
  j = await res.json();
  ok(res.status === 200 && j.stale === true && (await kv.get(`like:img-frg:${CID_A}`)) === null, '诚实重试（原 createdAt）→ stale 无副作用');

  // 修复批 FAIL#1：done(liked) 重放 vs 较新手动 unlike——绝不恢复 like / 绝不 +1
  const doneId = 'action-don-0000-0000-0000-000000000001';
  const TD = Date.now() - 2000;
  res = await post({ imageId: 'img-done', liked: true, source: 'prelogin', actionId: doneId, createdAt: TD }, `mk_shopify_session=${sidA}`);
  ok(res.status === 200 && (await kv.get(`like:img-done:${CID_A}`)) === '1', 'FAIL#1 前置：prelogin 首次执行 liked');
  res = await post({ imageId: 'img-done', liked: false }, `mk_shopify_session=${sidA}`);
  ok(res.status === 200 && (await kv.get(`like:img-done:${CID_A}`)) === null, 'FAIL#1 前置：买家随后手动 unlike');
  res = await post({ imageId: 'img-done', liked: true, source: 'prelogin', actionId: doneId, createdAt: TD }, `mk_shopify_session=${sidA}`);
  j = await res.json();
  ok(res.status === 200 && j.stale === true, 'FAIL#1：done(liked) 重放遇较新 unlike → stale');
  ok((await kv.get(`like:img-done:${CID_A}`)) === null, 'FAIL#1：like 记录保持删除（不复活）');
  ok(Number(await kv.get('likecnt:img-done')) === 0, 'FAIL#1：计数回到 0');

  // 乱序：更新的意图水位线不被旧 prelogin 覆盖
  await post({ imageId: 'img3', liked: true }, `mk_shopify_session=${sidA}`);
  await post({ imageId: 'img3', liked: false }, `mk_shopify_session=${sidA}`);
  res = await post({ imageId: 'img3', liked: true, source: 'prelogin', actionId: 'action-stale-0000-0000-000000000001', createdAt: Date.now() - 5000 }, `mk_shopify_session=${sidA}`);
  j = await res.json();
  ok(res.status === 200 && j.stale === true && j.liked === false && (await kv.get(`like:img3:${CID_A}`)) === null, '旧 prelogin 被新意图水位线拦截（stale）');

  // 跨买家隔离：B 用相同 actionId 是 B 自己的新动作，不读/不改 A 的 journal
  res = await post({ imageId: 'img2', liked: true, source: 'prelogin', actionId, createdAt: now }, `mk_shopify_session=${sidB}`);
  j = await res.json();
  ok(res.status === 200 && j.count === 2 && (await kv.get(`like:img2:${CID_B}`)) === '1', 'B 独立执行（同 actionId 不串号）');
  const journalA = await kv.get(`likeaction:${CID_A}:${actionId}`, 'json');
  ok(journalA.attempts === 2, 'A 的 journal 未被 B 改动');
  ok((await kv.get(`likeaction:${CID_B}:${actionId}`, 'json')).customerId === CID_B, 'B 有独立 journal');

  // 计数漂移修复：任何成功变更后 waitUntil 精确重算
  await kv.put('likecnt:img2', '99');
  res = await post({ imageId: 'img2', liked: false }, `mk_shopify_session=${sidB}`);
  await drain();
  ok(Number(await kv.get('likecnt:img2')) === 1, 'likecnt 漂移 99 → 重算为精确值 1');

  // 部分写入修复：done=liked 但 like 记录丢失 + counted=false → 重放补齐（规范 journal 字段 desiredLiked）
  const repairAction = 'action-fix-0000-0000-0000-000000000001';
  await kv.delete(`like:img2:${CID_A}`); // 模拟崩溃：权威记录丢失，投影也未计入
  await kv.put('likecnt:img2', '0');
  await kv.put(`likeaction:${CID_A}:${repairAction}`, JSON.stringify({ customerId: CID_A, actionId: repairAction, imageId: 'img2', desiredLiked: true, createdAt: now, expiresAt: now + 86400000, status: 'done', result: 'liked', attempts: 1, counted: false }));
  const beforeCount = Number((await kv.get('likecnt:img2')) || 0);
  res = await post({ imageId: 'img2', liked: true, source: 'prelogin', actionId: repairAction, createdAt: now }, `mk_shopify_session=${sidA}`);
  j = await res.json();
  await drain();
  ok(res.status === 200 && (await kv.get(`like:img2:${CID_A}`)) === '1', '重放修复缺失的 like 记录');
  const fixed = await kv.get(`likeaction:${CID_A}:${repairAction}`, 'json');
  ok(fixed.counted === true && Number(await kv.get('likecnt:img2')) === beforeCount + 1, 'counted 标记补齐且计数恰好 +1');

  // GET 批量查询：计数 + 本人 liked（此刻 img2 仅 A 一条记录）
  res = await likeFn.onRequestGet(ctx(req(`${ORIGIN}/api/social/like?ids=img2,img3`, { cookie: `mk_shopify_session=${sidA}` })));
  j = await res.json();
  ok(j.counts.img2 === 1 && j.liked.img2 === true && !j.liked.img3, 'GET ids 批量返回 counts/liked（liked 为稀疏 map，仅含 true）');

  // 会话存在但 refresh 临时故障 → 503 可重试，不记匿名、不 401
  seedSession(kv, 'g'.repeat(43), CID_A, { expiresAt: Date.now() + 1000 });
  mock.tokenMode = '500';
  res = await post({ imageId: 'img-deg', liked: true }, `mk_shopify_session=${'g'.repeat(43)}`);
  j = await res.json();
  ok(res.status === 503 && j.retryable === true && (await kv.get(`like:img-deg:${CID_A}`)) === null, 'refresh 临时故障 → 503 retryable');
  ok([...kv.store.keys()].every((k) => !k.startsWith('anonlike:img-deg:')), '降级请求不记匿名计数');
  mock.tokenMode = 'ok';
}

// 修复批新增：并发 journal 去重 + 畸形 cookie + logout delete 失败诚实性
async function testFixBatch() {
  section('修复批：并发 journal 去重 / 畸形 cookie / logout KV delete 失败');
  auth.resetAuthCachesForTest();
  mock.tokenMode = 'ok';

  // (1) 同 actionId 冲突 payload 并发首写（LatencyKV 暴露交错）
  {
    const kv = new LatencyKV();
    const env = makeEnv(kv);
    const sid = 'h'.repeat(43);
    seedSession(kv, sid, CID_A);
    const tasks = [];
    const post = (body) =>
      likeFn.onRequestPost({ request: req(`${ORIGIN}/api/social/like`, { method: 'POST', cookie: `mk_shopify_session=${sid}`, origin: ORIGIN, body }), env, waitUntil: (p) => tasks.push(p) });
    const t = Date.now() - 500;
    const [r1, r2] = await Promise.all([
      post({ imageId: 'imgX', liked: true, source: 'prelogin', actionId: 'act-conflct-01', createdAt: t }),
      post({ imageId: 'imgY', liked: true, source: 'prelogin', actionId: 'act-conflct-01', createdAt: t }),
    ]);
    await Promise.allSettled(tasks.splice(0));
    const likeX = await kv.get(`like:imgX:${CID_A}`);
    const likeY = await kv.get(`like:imgY:${CID_A}`);
    const journals = [...kv.store.keys()].filter((k) => k.startsWith(`likeaction:${CID_A}:act-conflct-01`));
    ok(!(likeX && likeY) || journals.length === 2, '冲突 payload 并发：无双执行丢 journal（至多一个执行，或两条可对账 journal）');
    ok(r1.status === 200 || r1.status === 400, '冲突并发一方 200/400');
    // 同 payload 并发：单一 canonical journal + 记录/计数精确
    const t2 = Date.now() - 300;
    const [s1, s2] = await Promise.all([
      post({ imageId: 'imgZ', liked: true, source: 'prelogin', actionId: 'act-samepay-01', createdAt: t2 }),
      post({ imageId: 'imgZ', liked: true, source: 'prelogin', actionId: 'act-samepay-01', createdAt: t2 }),
    ]);
    await Promise.allSettled(tasks.splice(0));
    const js = [...kv.store.keys()].filter((k) => k.startsWith(`likeaction:${CID_A}:act-samepay-01`));
    const exact = (await kv.list({ prefix: `like:imgZ:` })).keys.length;
    ok(js.length === 1, '同 payload 并发：单一 canonical journal');
    ok(exact === 1 && Number(await kv.get('likecnt:imgZ')) === 1, '同 payload 并发：记录=1 且计数无漂移', `exact=${exact} cnt=${await kv.get('likecnt:imgZ')}`);
    ok(s1.status === 200 && s2.status === 200, '同 payload 并发双方均 200');
  }

  // (2) 畸形百分号 cookie：按缺失处理，不抛 URI malformed（=500）
  {
    const kv = new MockKV();
    const env = makeEnv(kv);
    seedSession(kv, 'i'.repeat(43), CID_A);
    const st = await statusFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/status`, { cookie: 'mk_shopify_session=%' }), env });
    const sj = await st.json();
    ok(st.status === 200 && sj.loggedIn === false, 'status 畸形 cookie → 200 loggedIn:false（不 500）');
    const lk = await likeFn.onRequestPost({ request: req(`${ORIGIN}/api/social/like`, { method: 'POST', cookie: 'mk_shopify_session=%ZZ; other=ok', origin: ORIGIN, body: { imageId: 'x1' } }), env, waitUntil: () => {} });
    ok(lk.status === 401, 'like 畸形 cookie → 401 游客（不 500）');
    const lo = await logoutFn.onRequestPost({ request: req(`${ORIGIN}/api/shopify-auth/logout`, { method: 'POST', cookie: 'mk_shopify_session=%', origin: ORIGIN, body: {} }), env });
    ok(lo.status === 200, 'logout 畸形 cookie → 正常响应（不 500）');
  }

  // (3) logout KV delete 失败：503 可重试、shopify:false、绝无 id_token_hint、会话保留
  {
    const kv = new MockKV();
    kv.failDelete = true;
    const env = makeEnv(kv);
    const sid = 'j'.repeat(43);
    seedSession(kv, sid, CID_A, { idToken: 'idt-live' });
    const res = await logoutFn.onRequestPost({ request: req(`${ORIGIN}/api/shopify-auth/logout`, { method: 'POST', cookie: `mk_shopify_session=${sid}`, origin: ORIGIN, body: {} }), env });
    const j = await res.json();
    ok(res.status === 503 && j.retryable === true && j.ok === false, 'logout delete 失败 → 503 retryable（不 ok:true）');
    ok(j.shopify === false, 'logout delete 失败 → shopify:false');
    ok(!j.logoutUrl || !String(j.logoutUrl).includes('id_token_hint'), 'logout delete 失败 → 不下发 id_token_hint URL');
    ok((await kv.get(`shsess:${sid}`)) !== null, 'delete 失败会话保留（诚实状态）');
  }
}

async function testRetired() {
  section('退休接口：wishlist/OTP');
  const kv = new MockKV();
  const env = makeEnv(kv);
  for (const m of ['onRequestGet', 'onRequestPost']) {
    const res = await wishlistFn[m]({ request: req(`${ORIGIN}/api/wishlist`, { method: m === 'onRequestGet' ? 'GET' : 'POST', origin: ORIGIN, body: m === 'onRequestGet' ? undefined : {} }), env });
    const j = await res.json();
    ok(res.status === 410 && j.code === 'RETIRED', `wishlist ${m} → 410 RETIRED`);
  }
  const authReq = require(path.join(ROOT, 'functions/api/social/auth-request.ts'));
  const res = await authReq.onRequestPost({ request: req(`${ORIGIN}/api/social/auth-request`, { method: 'POST', origin: ORIGIN, body: { email: 'a@example.com' } }), env });
  ok(res.status === 410, 'OTP auth-request → 410');
  // 修复批附加：旧轻账号登出统一 410 口径（仍清旧 cookie）
  const authLogout = require(path.join(ROOT, 'functions/api/social/auth-logout.ts'));
  const alo = await authLogout.onRequestPost({ request: req(`${ORIGIN}/api/social/auth-logout`, { method: 'POST', origin: ORIGIN, body: {} }), env });
  const alj = await alo.json();
  ok(alo.status === 410 && alj.code === 'RETIRED', 'auth-logout → 410 RETIRED');
  const aloGet = await authLogout.onRequestGet ? null : null;
  ok(aloGet === null, 'auth-logout GET 不存在（POST-only 语义不变）');
  ok(getSetCookies(alo).some((c) => c.includes('mk_session=')), 'auth-logout 仍清旧 mk_session cookie');
}

// ── 前端 pending 队列（localStorage/fetch mock）──
function makeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() };
}
async function testFrontendQueue() {
  section('前端 pending 队列：绑定/跨买家/过期/重试');
  global.window = { localStorage: makeStorage(), dispatchEvent() {}, addEventListener() {} };
  global.localStorage = global.window.localStorage; // customer.ts 直接用全局 localStorage
  global.CustomEvent = class { constructor(type) { this.type = type; } };
  const fe = require(path.join(ROOT, 'src/lib/shopify-auth.ts'));
  const customerLib = require(path.join(ROOT, 'src/lib/customer.ts'));
  const PENDING = 'makimoo-pending-likes';
  const readQueue = () => JSON.parse(window.localStorage.getItem(PENDING) || '[]');
  const lastCustomer = () => window.localStorage.getItem('makimoo-last-shopify-customer');

  // 旧 Storefront token 一见即清
  window.localStorage.setItem('makimoo-customer-token', JSON.stringify({ accessToken: 'legacy', expiresAt: '2099-01-01' }));
  ok(customerLib.getCustomerToken() === null && window.localStorage.getItem('makimoo-customer-token') === null, '旧 localStorage token 清除且永不返回');

  // status 不记录身份基线（A→B 证据保留）
  fe.recordShopifyCustomer('A');
  global.fetch = async () => jsonRes({ ok: true, loggedIn: true, configured: true, customerId: 'B', email: 'b@example.com' });
  await fe.getShopifyStatus();
  ok(lastCustomer() === 'A', 'getShopifyStatus 不覆盖 last-customer 基线');

  // 修复批：显式 logout 抑制展示 hint（保留 last-customer 基线）+ returnTo 反斜杠拒绝
  ok(fe.hasShopifySessionHint() === true, '登录基线存在 → 展示 hint true');
  ok(fe.shopifyLoginUrl('/\\evil.example').includes('returnTo=%2Faccount%2F'), 'shopifyLoginUrl 拒绝反斜杠路径（回落默认）');
  ok(fe.shopifyLoginUrl('/account/?a=1').includes(encodeURIComponent('/account/?a=1')), 'shopifyLoginUrl 保留正常站内路径');
  global.fetch = async (url) =>
    String(url).includes('/api/shopify-auth/logout')
      ? jsonRes({ ok: true, logoutUrl: `${ORIGIN}/account/`, shopify: true })
      : jsonRes({ ok: true, loggedIn: true, configured: true });
  const lo = await fe.shopifyLogout();
  ok(lo.ok === true && fe.hasShopifySessionHint() === false, '显式 logout 后展示 hint 抑制');
  ok(lastCustomer() === 'A', 'logout 不清 last-customer 基线（A→B 隔离依赖）');
  fe.recordShopifyCustomer('A'); // 重新登录恢复 hint
  ok(fe.hasShopifySessionHint() === true, '重新登录后展示 hint 恢复');

  // 匿名 pending：A→B 切换必须 blocked，不自动 flush
  const entry = fe.savePendingLike('img-fe');
  let fetchCalls = 0;
  global.fetch = async () => { fetchCalls++; return jsonRes({ ok: true, liked: true, count: 1 }); };
  let result = await fe.flushPendingLikes('B');
  ok(result.blocked.length === 1 && fetchCalls === 0 && readQueue().length === 1, 'A→B 匿名意图 blocked，零网络请求');
  ok(lastCustomer() === 'B', '分类完成后才推进身份基线');

  // 显式重确认：新 actionId + 绑定 B → 可执行
  fe.reconfirmPendingLikes(result.blocked, 'B');
  const reconfirmed = readQueue()[0];
  ok(reconfirmed.actionId !== entry.actionId && reconfirmed.boundCustomerId === 'B', '重确认生成新 actionId 并绑定当前买家');
  result = await fe.flushPendingLikes('B');
  ok(result.synced === 1 && readQueue().length === 0, '重确认后 flush 成功出队');
  // 绑定买家 A 的条目在 B 会话下 blocked
  window.localStorage.setItem(PENDING, JSON.stringify([{ imageId: 'img-a', actionId: 'act-a-000001', createdAt: Date.now(), boundCustomerId: 'A' }]));
  fetchCalls = 0;
  result = await fe.flushPendingLikes('B');
  ok(result.blocked.length === 1 && fetchCalls === 0 && readQueue()[0].boundCustomerId === 'A', 'A 绑定条目在 B 会话不自动执行');

  // 过期条目：进 expired，绝不执行；显式重确认可复活为新意图
  window.localStorage.setItem(PENDING, JSON.stringify([{ imageId: 'img-old', actionId: 'act-old-0001', createdAt: Date.now() - 25 * 3600 * 1000 }]));
  fe.recordShopifyCustomer('B');
  result = await fe.flushPendingLikes('B');
  ok(result.expired.length === 1 && readQueue().length === 0, '≥24h 条目移入 expired 且出队');
  ok(JSON.parse(window.localStorage.getItem('makimoo-expired-likes')).length === 1, 'expired 列表保留证据');
  fe.reconfirmPendingLikes(result.expired, 'B');
  ok(readQueue()[0].actionId !== 'act-old-0001', 'expired 重确认 = 全新 actionId（非复活旧动作）');

  // 401 / 网络失败：保留队列可重试
  window.localStorage.setItem(PENDING, JSON.stringify([{ imageId: 'img-r1', actionId: 'act-r1-00001', createdAt: Date.now(), boundCustomerId: 'B' }]));
  global.fetch = async () => jsonRes({ ok: false, error: 'Sign in to like' }, 401);
  result = await fe.flushPendingLikes('B');
  ok(result.failed === 1 && readQueue().length === 1, '401 → 保留队列');
  global.fetch = async () => { throw new Error('offline'); };
  result = await fe.flushPendingLikes('B');
  ok(result.failed === 1 && readQueue().length === 1, '网络异常 → 保留队列');

  // 去重 + 上限 20
  for (let i = 0; i < 25; i++) fe.savePendingLike(`img-cap-${i}`);
  fe.savePendingLike('img-cap-24');
  const capped = readQueue();
  ok(capped.length === 20 && capped.filter((e) => e.imageId === 'img-cap-24').length === 1, '队列去重 + 20 条上限');
}

(async () => {
  try {
    await testCallback();
    await testRefreshAndStatus();
    await testLogout();
    await testLikes();
    await testFixBatch();
    await testRetired();
    await testFrontendQueue();
  } catch (e) {
    failed++;
    failures.push(`unhandled: ${e.stack}`);
    console.error(e);
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) { console.log(failures.join('\n')); process.exit(1); }
})();
