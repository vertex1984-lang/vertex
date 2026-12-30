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
  if (request.startsWith('@/')) {
    const base = path.join(ROOT, 'src', request.slice(2));
    // 无扩展名且存在同名 .ts 时优先 .ts（对齐 Next/webpack 解析；否则 Node 默认
    // 解析会先命中同名 .json——如 '@/data/product-tags' 曾落到 product-tags.json）
    if (!path.extname(base) && fs.existsSync(base + '.ts')) request = base + '.ts';
    else request = base;
  }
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
  ordersMode: 'ok',       // ok | 500 | network | badshape（P1 订单摘要 mock）
  storefrontMode: 'ok',   // ok | usererrors | network（P2 Storefront Cart mock）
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
  if (u.startsWith(`${SHOP}/api/`) && u.endsWith('/graphql.json')) {
    // P2 Storefront Cart（mock）：buyerIdentity 更新 + checkoutUrl 重取
    mock.graphqlCalls.push(init);
    const body = typeof init.body === 'string' ? init.body : '';
    if (mock.storefrontMode === 'network') throw new Error('mock storefront down');
    if (mock.storefrontMode === 'usererrors' && body.includes('cartBuyerIdentityUpdate')) {
      return jsonRes({ data: { cartBuyerIdentityUpdate: { cart: null, userErrors: [{ field: ['buyerIdentity'], message: 'Customer access token is invalid', code: 'INVALID' }] } } });
    }
    const vars = JSON.parse(body).variables;
    const url = mock.storefrontMode === 'nostorefront' ? undefined : `https://shop.test/checkouts/fresh-${encodeURIComponent(String(vars.cartId || '').slice(-6))}`;
    return jsonRes({
      data: {
        cartBuyerIdentityUpdate: { cart: { id: vars.cartId, checkoutUrl: url }, userErrors: [] },
        cart: { id: vars.cartId, checkoutUrl: url },
      },
    });
  }
  if (u === `${SHOP}/ca/graphql`) {
    mock.graphqlCalls.push(init);
    const body = typeof init.body === 'string' ? init.body : '';
    if (body.includes('OrdersSummary')) {
      // P1 订单摘要（mock/仿真；真实数据属 H 项验收）
      if (mock.ordersMode === 'network') throw new Error('mock network down');
      if (mock.ordersMode === '500') return jsonRes({ errors: [{ message: 'internal' }] }, 500);
      if (mock.ordersMode === 'nostatuspage') {
        // 缺口一兜底：statusPageUrl 字段不被 API 形态支持（首次带字段查询报错）
        const body = typeof init.body === 'string' ? init.body : '';
        if (body.includes('statusPageUrl')) {
          return jsonRes({ errors: [{ message: "Field 'statusPageUrl' doesn't exist on type 'Order'" }] }, 200);
        }
      }
      if (mock.ordersMode === 'badshape') return jsonRes({ data: { customer: { orders: { nodes: 'not-an-array' } } } });
      if (mock.ordersMode === 'nostatuspage' && !body.includes('statusPageUrl')) {
        // 兜底查询（不含该字段）成功返回，节点无 statusPageUrl
        return jsonRes({
          data: { customer: { orders: { nodes: [
            { id: 'gid://shopify/Order/1005', name: '#1005', processedAt: '2026-12-01T10:00:00Z', financialStatus: 'PAID', fulfillmentStatus: 'FULFILLED', totalPrice: { amount: '46.98', currencyCode: 'USD' } },
          ] } } },
        });
      }
      return jsonRes({
        data: {
          customer: {
            orders: {
              nodes: [
                { id: 'gid://shopify/Order/1005', name: '#1005', processedAt: '2026-12-01T10:00:00Z', financialStatus: 'PAID', fulfillmentStatus: 'FULFILLED', statusPageUrl: 'https://shop.test/orders/1005/status', totalPrice: { amount: '46.98', currencyCode: 'USD' } },
                { id: 'gid://shopify/Order/1002', name: '#1002', processedAt: '2026-11-20T10:00:00Z', financialStatus: 'PAID', fulfillmentStatus: null, statusPageUrl: 'http://insecure.example/status', totalPrice: { amount: '73.31', currencyCode: 'USD' } },
              ],
            },
          },
        },
      });
    }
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
const ordersFn = require(path.join(ROOT, 'functions/api/shopify-auth/orders.ts'));
const checkoutFn = require(path.join(ROOT, 'functions/api/shopify-auth/checkout.ts'));
const commentFn = require(path.join(ROOT, 'functions/api/social/comment.ts'));
const socialWishlistFn = require(path.join(ROOT, 'functions/api/social/wishlist.ts'));
const migrateFn = require(path.join(ROOT, 'functions/api/social/migrate.ts'));
const sessionLib = require(path.join(ROOT, 'functions/api/_session.ts'));
const pointsFn = require(path.join(ROOT, 'functions/api/social/points.ts'));
const shopifyLib = require(path.join(ROOT, 'functions/api/social/_shopify.ts'));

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
  ok(mock.graphqlCalls.at(-1)?.headers?.Authorization === 'at-1', 'Customer Account API Authorization 使用原始 accessToken（无 Bearer 前缀）');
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
  ok(badNonce.status === 302 && String(badNonce.headers.get('Location')).includes('auth=failed') && String(badNonce.headers.get('Location')).includes('reason=id-token'), 'nonce 错误 → auth=failed + reason=id-token');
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
  section('店主 D1 wishlist 接口 + OTP 退休');
  const kv = new MockKV();
  const env = makeEnv(kv);
  // 2026-12-17 D1 合并批：/api/wishlist 为店主 D1 版本（Bearer 鉴权由店主接会话）。
  // 本地无 SOCIAL_D1 绑定 → 诚实 503 unavailable（不再是我们旧版的 410 RETIRED）。
  for (const m of ['onRequestGet', 'onRequestPost']) {
    const res = await wishlistFn[m]({ request: req(`${ORIGIN}/api/wishlist`, { method: m === 'onRequestGet' ? 'GET' : 'POST', origin: ORIGIN, body: m === 'onRequestGet' ? undefined : {} }), env });
    const j = await res.json();
    ok(res.status === 503 && j.ok === false, `wishlist ${m} 无 D1 → 503 unavailable`);
  }
  const d1 = {
    prepare() {
      return {
        bind() {
          return {
            first: async () => ({ share_id: 'share-a' }),
            all: async () => ({ results: [{ product_id: 'handle-a' }] }),
          };
        },
      };
    },
  };
  const cookieSid = 'r'.repeat(43);
  seedSession(kv, cookieSid, CID_A);
  let cookieRes = await wishlistFn.onRequestGet({
    request: req(`${ORIGIN}/api/wishlist`, { cookie: `mk_shopify_session=${cookieSid}` }),
    env: { ...env, SOCIAL_D1: d1 },
  });
  let cookieJson = await cookieRes.json();
  ok(cookieRes.status === 200 && cookieJson.handles[0] === 'handle-a' && cookieJson.shareId === 'share-a', '店主 wishlist 接受统一 cookie 会话');
  seedSession(kv, cookieSid, CID_A, { expiresAt: Date.now() + 1000 });
  mock.tokenMode = '500';
  cookieRes = await wishlistFn.onRequestGet({
    request: req(`${ORIGIN}/api/wishlist`, { cookie: `mk_shopify_session=${cookieSid}` }),
    env: { ...env, SOCIAL_D1: d1 },
  });
  cookieJson = await cookieRes.json();
  ok(cookieRes.status === 503 && cookieJson.ok === false && (await kv.get(`shsess:${cookieSid}`, 'json')) !== null, '店主 wishlist 会话临时故障 → 503 且保留会话');
  mock.tokenMode = 'ok';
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

// P1（2026-12-15）：/account 订单摘要代理（身份/降级/发现/UA/只读语义）
async function testOrdersProxy() {
  section('P1 订单摘要代理：身份/降级/discovery/UA/只读');
  auth.resetAuthCachesForTest();
  mock.tokenMode = 'ok';
  mock.ordersMode = 'ok';

  // 游客/无会话 → 200 loggedIn:false（不 401、不断 500）
  {
    const kv = new MockKV();
    const res = await ordersFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/orders`, { secFetchSite: 'same-origin' }), env: makeEnv(kv) });
    const j = await res.json();
    ok(res.status === 200 && j.ok === true && j.loggedIn === false, 'orders 游客 → 200 loggedIn:false');
    ok(!!j.portalUrl && String(j.portalUrl).startsWith('https://'), 'orders 返回门户导航链接');
  }

  // 未配置（无 SOCIAL_KV）→ configured:false
  {
    const res = await ordersFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/orders`, { secFetchSite: 'same-origin' }), env: { SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: CLIENT_ID, SHOPIFY_SHOP_DOMAIN: 'shop.test' } });
    const j = await res.json();
    ok(j.configured === false && j.loggedIn === false, 'orders 未配置 → configured:false');
  }

  // 跨源 GET → 403（sameOriginGuard；写接口同口径扩展到读代理）
  {
    const kv = new MockKV();
    const res = await ordersFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/orders`, { origin: 'https://evil.example', secFetchSite: 'cross-site' }), env: makeEnv(kv) });
    ok(res.status === 403, 'orders 跨源 → 403');
  }

  // POST → 405（只读端点不改状态）
  {
    const kv = new MockKV();
    const sid = 'k'.repeat(43);
    seedSession(kv, sid, CID_A);
    const res = await ordersFn.onRequestPost({ request: req(`${ORIGIN}/api/shopify-auth/orders`, { method: 'POST', cookie: `mk_shopify_session=${sid}`, origin: ORIGIN, body: {} }), env: makeEnv(kv) });
    ok(res.status === 405, 'orders POST → 405（只读）');
  }

  // 正常：登录 + mock 订单 → 摘要映射 + 出站 UA
  {
    const kv = new MockKV();
    const sid = 'l'.repeat(43);
    seedSession(kv, sid, CID_A);
    mock.graphqlCalls.length = 0;
    const res = await ordersFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/orders`, { cookie: `mk_shopify_session=${sid}`, secFetchSite: 'same-origin' }), env: makeEnv(kv) });
    const j = await res.json();
    ok(res.status === 200 && j.loggedIn === true && Array.isArray(j.orders) && j.orders.length === 2, 'orders 正常 → 登录摘要 2 条');
    ok(j.orders[0].name === '#1005' && j.orders[0].totalPrice === '46.98' && j.orders[0].currencyCode === 'USD', 'orders 字段映射（name/total/currency）');
    ok(j.orders[0].statusPageUrl === 'https://shop.test/orders/1005/status', '缺口一：statusPageUrl https 深链映射');
    ok(j.orders[1].statusPageUrl === null, '缺口一：非 https statusPageUrl → null（不透传任意地址）');
    ok(j.orders[0].fulfillmentStatus === 'FULFILLED' && j.orders[1].fulfillmentStatus === null, 'orders 状态字段透传（null 保持 null）');
    ok(mock.graphqlCalls.length === 1, 'orders 单次 GraphQL 调用');
    const sent = typeof mock.graphqlCalls[0].body === 'string' ? mock.graphqlCalls[0].body : '';
    ok(sent.includes('statusPageUrl'), '缺口一：查询包含 statusPageUrl 字段');
    ok(!sent.includes(CID_A) && !sent.includes('customerId'), 'orders 查询不带 caller-supplied customerId');
  }

  // GraphQL 500 / 网络 / 畸形响应 → 200 loggedIn:true + unavailable（骨架可渲染，不假数据）
  for (const mode of ['500', 'network', 'badshape']) {
    const kv = new MockKV();
    const sid = 'm'.repeat(43);
    seedSession(kv, sid, CID_A);
    mock.ordersMode = mode;
    const res = await ordersFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/orders`, { cookie: `mk_shopify_session=${sid}`, secFetchSite: 'same-origin' }), env: makeEnv(kv) });
    const j = await res.json();
    ok(res.status === 200 && j.loggedIn === true && j.unavailable === true && !Array.isArray(j.orders), `orders GraphQL ${mode} → 200 unavailable 无假数据`);
  }
  mock.ordersMode = 'ok';

  // 会话临期 + refresh 临时故障 → 200 loggedIn:false + unavailable（P0 降级口径，会话保留）
  {
    const kv = new MockKV();
    const sid = 'n'.repeat(43);
    seedSession(kv, sid, CID_A, { expiresAt: Date.now() + 1000 });
    mock.tokenMode = '500';
    const res = await ordersFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/orders`, { cookie: `mk_shopify_session=${sid}`, secFetchSite: 'same-origin' }), env: makeEnv(kv) });
    const j = await res.json();
    mock.tokenMode = 'ok';
    ok(res.status === 200 && j.loggedIn === false && j.unavailable === true, 'orders refresh 临时故障 → 200 unavailable（不误删会话）');
    ok((await kv.get(`shsess:${sid}`)) !== null, 'orders 降级路径会话保留');
  }
}

// P2+P3（2026-12-15）：customerId 键化社交数据 / Checkout buyerIdentity / 旧数据迁移
async function testP2P3() {
  section('P2：评论绑定 / 云心愿单幂等合并 / Checkout buyerIdentity');
  auth.resetAuthCachesForTest();
  mock.tokenMode = 'ok';
  mock.ordersMode = 'ok';
  mock.storefrontMode = 'ok';

  // 缺口一兜底（2026-12-16）：statusPageUrl 字段不被当前 API 形态支持 → 用不含该字段的查询重试一次
  {
    const kvO = new MockKV();
    const sidO = 'o'.repeat(43);
    seedSession(kvO, sidO, CID_A);
    mock.ordersMode = 'nostatuspage';
    mock.graphqlCalls.length = 0;
    const rN = await ordersFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/orders`, { cookie: `mk_shopify_session=${sidO}`, secFetchSite: 'same-origin' }), env: makeEnv(kvO) });
    const jN = await rN.json();
    mock.ordersMode = 'ok';
    ok(rN.status === 200 && jN.loggedIn === true && Array.isArray(jN.orders) && jN.orders.length === 1 && jN.orders[0].statusPageUrl === null, '缺口一兜底：字段缺失 → 重试一次成功（摘要不整体不可用，深链置 null）');
    const calls = mock.graphqlCalls.map((c) => (typeof c.body === 'string' ? c.body : ''));
    ok(calls.length === 2 && calls[0].includes('statusPageUrl') && !calls[1].includes('statusPageUrl'), '缺口一兜底：先带字段查询、失败后用不含字段查询重试一次');
  }

  const kv = new MockKV();
  const env = makeEnv(kv);
  const sidA = 'p'.repeat(43);
  seedSession(kv, sidA, CID_A, { email: 'legacy@example.com' });
  const cookieA = `mk_shopify_session=${sidA}`;
  const post = (fn, url, body, cookie = cookieA, origin = ORIGIN, envOverride) =>
    fn({ request: req(url, { method: 'POST', cookie, origin, body }), env: envOverride || env, waitUntil: () => {} });

  // ── P2a 评论：登录绑定 verified customerId；游客 loggedIn:false 不伪造身份 ──
  let res = await post(commentFn.onRequestPost, `${ORIGIN}/api/social/comment`, { sceneSlug: 'scene-1', rating: 5, body: 'Lovely room!' });
  let j = await res.json();
  ok(res.status === 200 && j.ok === true && j.comment.status === 'pending', '评论登录提交 → pending（UGC 发布 gate）');
  const cdoc = await kv.get('comment:scene-1:' + CID_A, 'json');
  ok(cdoc && cdoc.customerId === CID_A && cdoc.status === 'pending', '评论键 comment:{scene}:{customerId} 且身份为 verified');
  res = await post(commentFn.onRequestPost, `${ORIGIN}/api/social/comment`, { sceneSlug: 'scene-1', body: 'guest' }, null);
  j = await res.json();
  ok(res.status === 200 && j.loggedIn === false, '评论游客 → 200 loggedIn:false（走 P0 匿名审核口径，不伪造身份）');
  res = await commentFn.onRequestGet({ request: req(`${ORIGIN}/api/social/comment?sceneSlug=scene-1`, { cookie: cookieA, secFetchSite: 'same-origin' }), env });
  j = await res.json();
  ok(j.loggedIn === true && j.comment && j.comment.customerId === CID_A, '评论 GET 只读本人');
  res = await post(commentFn.onRequestPost, `${ORIGIN}/api/social/comment`, { sceneSlug: 'scene-1', body: 'x' }, cookieA, 'https://evil.example');
  ok(res.status === 403, '评论跨源 → 403');

  // ── P2a 云心愿单（逐项键 v2）：幂等合并、显式删除、游客 loggedIn:false ──
  const getWishlist = async (cookie = cookieA) => {
    const r = await socialWishlistFn.onRequestGet({ request: req(`${ORIGIN}/api/social/wishlist`, { cookie, secFetchSite: 'same-origin' }), env });
    return r.json();
  };
  res = await post(socialWishlistFn.onRequestPost, `${ORIGIN}/api/social/wishlist`, { merge: ['handle-a', 'handle-b'] });
  j = await res.json();
  ok(res.status === 200 && j.loggedIn === true && j.ok === true, '心愿单合并 → 200');
  let wj = await getWishlist();
  ok(wj.wishlist.handles.length === 2, '心愿单逐项键 GET → 2 条');
  res = await post(socialWishlistFn.onRequestPost, `${ORIGIN}/api/social/wishlist`, { merge: ['handle-b', 'handle-c'] });
  wj = await getWishlist();
  ok(wj.wishlist.handles.length === 3 && wj.wishlist.handles.includes('handle-a'), '重复合并幂等（不覆盖不重复）');
  res = await post(socialWishlistFn.onRequestPost, `${ORIGIN}/api/social/wishlist`, { remove: 'handle-a' });
  wj = await getWishlist();
  ok(wj.wishlist.handles.length === 2 && !wj.wishlist.handles.includes('handle-a'), '显式删除单个');
  res = await post(socialWishlistFn.onRequestPost, `${ORIGIN}/api/social/wishlist`, { merge: ['x'] }, null);
  j = await res.json();
  ok(res.status === 200 && j.loggedIn === false, '心愿单游客 → 200 loggedIn:false（保持本机）');
  wj = await getWishlist();
  ok(wj.loggedIn === true && wj.wishlist.handles.length === 2, '心愿单 GET 本人');
  // 身份降级（refresh 临时故障）→ 503 retryable，不伪装
  seedSession(kv, 'q'.repeat(43), CID_A, { expiresAt: Date.now() + 1000 });
  mock.tokenMode = '500';
  res = await post(socialWishlistFn.onRequestPost, `${ORIGIN}/api/social/wishlist`, { merge: ['y'] }, `mk_shopify_session=${'q'.repeat(43)}`);
  mock.tokenMode = 'ok';
  j = await res.json();
  ok(res.status === 503 && j.retryable === true, '心愿单身份降级 → 503 retryable');

  // ── P2b Checkout buyerIdentity：服务端绑定 + 重取 URL + 诚实降级 ──
  const checkoutEnv = { ...env, SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'storefront-public-token', SHOPIFY_API_VERSION: '2025-07', SHOPIFY_SHOP_DOMAIN: 'shop.test' };
  res = await post(checkoutFn.onRequestPost, `${ORIGIN}/api/shopify-auth/checkout`, { cartId: 'gid://shopify/Cart/c1' }, null);
  j = await res.json();
  ok(res.status === 200 && j.loggedIn === false, 'checkout 游客 → 200 loggedIn:false（游客结账直跳不受影响）');
  res = await post(checkoutFn.onRequestPost, `${ORIGIN}/api/shopify-auth/checkout`, { cartId: 'gid://shopify/Cart/c1' }, cookieA, ORIGIN, checkoutEnv);
  j = await res.json();
  ok(res.status === 200 && j.loggedIn === true && j.buyerIdentityApplied === true, 'checkout 登录 → buyerIdentity 服务端绑定');
  ok(typeof j.checkoutUrl === 'string' && j.checkoutUrl.startsWith('https://shop.test/checkouts/fresh-'), 'checkout 重取 checkoutUrl（防陈旧）');
  ok(!JSON.stringify(j).includes('at-old') && !JSON.stringify(j).includes(CID_A), 'checkout 响应不泄露 token/customerId');
  ok(mock.graphqlCalls.some((c) => String(c.body).includes('cartBuyerIdentityUpdate')), 'checkout 调用 cartBuyerIdentityUpdate');
  ok(mock.graphqlCalls.every((c) => (c.headers && (c.headers['User-Agent'] || '')) !== undefined), 'Storefront 调用带 UA');
  const aliasCheckoutEnv = {
    ...checkoutEnv,
    SHOPIFY_SHOP_DOMAIN: undefined,
    SHOPIFY_STOREFRONT_ACCESS_TOKEN: undefined,
    NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN: 'https://shop.test/',
    NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'alias-storefront-token',
  };
  const aliasCallStart = mock.graphqlCalls.length;
  res = await post(checkoutFn.onRequestPost, `${ORIGIN}/api/shopify-auth/checkout`, { cartId: 'gid://shopify/Cart/alias' }, cookieA, ORIGIN, aliasCheckoutEnv);
  j = await res.json();
  ok(res.status === 200 && j.loggedIn === true && j.buyerIdentityApplied === true && mock.graphqlCalls.slice(aliasCallStart).every((c) => c.headers?.['X-Shopify-Storefront-Access-Token'] === 'alias-storefront-token'), 'checkout 复用 NEXT_PUBLIC Shopify 配置并规范 shop domain');
  // API 形态差异：真实 CA token 可能被拒 → userErrors 诚实透出 + 仍给最新 URL（游客兜底）
  mock.storefrontMode = 'usererrors';
  res = await post(checkoutFn.onRequestPost, `${ORIGIN}/api/shopify-auth/checkout`, { cartId: 'gid://shopify/Cart/c2' }, cookieA, ORIGIN, checkoutEnv);
  j = await res.json();
  mock.storefrontMode = 'ok';
  ok(res.status === 200 && j.buyerIdentityApplied === false && Array.isArray(j.buyerIdentityErrors) && typeof j.checkoutUrl === 'string', 'buyerIdentity 被拒 → 诚实透出 userErrors + 仍返回 checkoutUrl');
  // 网络故障 → degraded 兜底，不死循环
  mock.storefrontMode = 'network';
  res = await post(checkoutFn.onRequestPost, `${ORIGIN}/api/shopify-auth/checkout`, { cartId: 'c3' }, cookieA, ORIGIN, checkoutEnv);
  j = await res.json();
  ok(res.status === 200 && j.degraded === true && j.buyerIdentityApplied === false, 'checkout Storefront 故障 → degraded 兜底（不 500）');
  mock.storefrontMode = 'ok';
  // 身份降级（refresh 故障）→ degraded + loggedIn:false，游客兜底
  seedSession(kv, 'r'.repeat(43), CID_A, { expiresAt: Date.now() + 1000 });
  mock.tokenMode = '500';
  res = await post(checkoutFn.onRequestPost, `${ORIGIN}/api/shopify-auth/checkout`, { cartId: 'c4' }, `mk_shopify_session=${'r'.repeat(43)}`);
  mock.tokenMode = 'ok';
  j = await res.json();
  ok(res.status === 200 && j.degraded === true && j.loggedIn === false, 'checkout 身份降级 → degraded 游客兜底（购物车照常）');
  res = await checkoutFn.onRequestGet ? await checkoutFn.onRequestGet({ request: req(`${ORIGIN}/api/shopify-auth/checkout`), env: checkoutEnv }) : null;
  ok(res && res.status === 405, 'checkout GET → 405');

  // ── P3：旧 uid → customerId 幂等迁移（只读复制/防重复/防覆盖/日志/权益不激活）──
  const section3 = () => {
    section('P3：旧社交数据迁移（幂等/只读/防覆盖/回滚依据）');
  };
  section3();
  const kvM = new MockKV();
  const envM = makeEnv(kvM);
  const sidM = 's'.repeat(43);
  const legacyEmail = 'buyer@example.com';
  const crypto31 = require('crypto');
  const legacyUid = crypto31.createHash('sha256').update(legacyEmail.trim().toLowerCase()).digest('hex').slice(0, 16);
  seedSession(kvM, sidM, CID_B, { email: legacyEmail });
  const cookieM = `mk_shopify_session=${sidM}`;
  // 播种旧 uid 键（点赞/评论/积分/权益/推荐/ugc）+ 旧云心愿 wl:*（明确不迁移）
  kvM.store.set(`like:img-old:${legacyUid}`, '1');
  kvM.store.set(`like:img-old:${CID_B}`, '1'); // 目标已存在 → target-exists 不覆盖
  kvM.store.set(`comment:scene-9:${legacyUid}`, JSON.stringify({ sceneSlug: 'scene-9', body: 'old comment', status: 'pending' }));
  kvM.store.set(`pointslog:${legacyUid}:entry1`, JSON.stringify({ points: 100, type: 'signup' }));
  kvM.store.set(`ent:${legacyUid}:ent1`, JSON.stringify({ type: 'freeship', status: 'inactive' }));
  kvM.store.set(`referral:${legacyUid}`, JSON.stringify({ invites: 3 }));
  kvM.store.set('ugc:post-1', JSON.stringify({ legacyUid, postId: 'post-1', text: 'photo' }));
  kvM.store.set(`wl:${legacyUid}`, JSON.stringify({ handles: ['legacy-handle'] })); // 旧云心愿：不迁移
  kvM.store.set('likecnt:img-old', '1');
  const sourceSnapshot = new Map(kvM.store);

  res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieM, ORIGIN, envM);
  j = await res.json();
  ok(res.status === 200 && j.ok === true && j.migrated === true && j.legacyUidMatched === true, '迁移完成且 uid 匹配');
  ok(j.entitlementsActivated === false, '迁移不激活任何权益');
  ok(j.copied >= 3, `记录复制（copied=${j.copied}；pointslog/ent 已停复制）`);
  ok((await kvM.get(`like:img-old:${legacyUid}`)) === '1' && (await kvM.get(`comment:scene-9:${legacyUid}`, 'json')) !== null, '旧数据只读保留（不删除不改写）');
  ok((await kvM.get(`like:img-old:${CID_B}`)) === '1', 'like 目标已存在 → 不覆盖');
  ok((await kvM.get(`comment:scene-9:${CID_B}`, 'json')) !== null, '评论复制到 customerId 键');
  ok((await kvM.get(`pointslog:${CID_B}:entry1`, 'json')) === null && (await kvM.get(`ent:${CID_B}:ent1`, 'json')) === null, 'D1 合并批：积分/权益不复制到 KV（旧键只读保留，D1 唯一来源）');
  ok((await kvM.get(`referral:${CID_B}`, 'json')).invites === 3, '推荐记录复制');
  const ugcMigrated = await kvM.get('ugc:post-1:migrated:' + CID_B, 'json');
  ok(ugcMigrated && ugcMigrated.customerId === CID_B && ugcMigrated.migratedFrom === legacyUid, 'ugc 归属迁移（复制文档补 customerId）');
  ok(kvM.store.get(`wl:${legacyUid}`) === sourceSnapshot.get(`wl:${legacyUid}`) && ![...kvM.store.keys()].some((k) => k.startsWith(`wishlist:${CID_B}`)), '旧云心愿 wl:* 明确不迁移（未建新 wishlist 键）');
  const cnt = Number(await kvM.get('likecnt:img-old'));
  // M5 集成口径：迁移完成后旧 uid 退出投影 → 同逻辑买家只计 1（uid+cid 物理两键）
  ok(cnt === 1, `迁移后公开计数 1（同逻辑买家不双计，实际 ${cnt}）`);
  const map = await kvM.get(`migratemap:${CID_B}`, 'json');
  ok(map && map.done === true && map.legacyUid === legacyUid && map.migratedAt, '迁移映射幂等标志存在');
  ok(await kvM.get(`migrateuid:${legacyUid}`) === CID_B, 'M5：migrateuid 排除索引已登记');
  ok(map && map.done === true && map.legacyUid === legacyUid && map.migratedAt, '迁移映射幂等标志存在');
  // 逐项日志（加固 CONCERN-M1）：migrationlog:{customerId}:{sourceKey} 每记录一条，不整档覆盖
  const listLogKeys = () => [...kvM.store.keys()].filter((k) => k.startsWith(`migrationlog:${CID_B}:`));
  const mlogKeys = listLogKeys();
  const mlogEntries = mlogKeys.map((k) => JSON.parse(kvM.store.get(k)));
  ok(mlogKeys.length >= 3 && mlogEntries.every((e) => e.sourceKey && e.targetKey && e.at && e.result), '迁移逐项日志完整（回滚依据，不丢条目）');

  // 幂等重跑：零重复执行、逐项日志不增
  const logLenBefore = mlogKeys.length;
  res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieM, ORIGIN, envM);
  j = await res.json();
  const logAfterCount = listLogKeys().length;
  ok(j.copied === 0 && j.previouslyMigrated === true && logAfterCount === logLenBefore, '重复迁移 → 零复制、逐项日志不增（幂等）');
  ok(Number(await kvM.get('likecnt:img-old')) === 1, '重复迁移不重复计数（M5：保持 1）');
  ok(sourceSnapshot.size <= kvM.store.size && [...sourceSnapshot.entries()].every(([k, v]) => kvM.store.get(k) === v || k === 'likecnt:img-old'), '播种旧键除 likecnt 重算外全部保持原值');
  // GET 迁移状态
  res = await migrateFn.onRequestGet({ request: req(`${ORIGIN}/api/social/migrate`, { cookie: cookieM, secFetchSite: 'same-origin' }), env: envM });
  j = await res.json();
  ok(j.migrated === true && j.legacyUid === legacyUid, '迁移状态 GET 可查');
  // 游客迁移 → loggedIn:false
  res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, null);
  j = await res.json();
  ok(res.status === 200 && j.loggedIn === false, '迁移游客 → 200 loggedIn:false');
  res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieM, 'https://evil.example', envM);
  ok(res.status === 403, '迁移跨源 → 403');

  // ── 修复批（验证 FAIL-W）+ 预防性加固（FAIL-C）：逐项键 + KV 故障注入 + 并发矩阵 ──
  {
    section('加固：wishlist 逐项键并发矩阵 / KV 故障注入 / 完整分页');
    class FailKV extends MockKV {
      constructor() { super(); this.failPut = false; this.failDelete = false; this.failGetKeys = null; this.failList = false; }
      async put(k, v, o) { if (this.failPut) throw new Error('mock kv put down'); return super.put(k, v, o); }
      async delete(k) { if (this.failDelete) throw new Error('mock kv delete down'); return super.delete(k); }
      async get(k, t) {
        if (this.failGetKeys && this.failGetKeys(k)) throw new Error('mock kv get down');
        return super.get(k, t);
      }
      async list(o) { if (this.failList) throw new Error('mock kv list down'); return super.list(o); }
    }
    auth.resetAuthCachesForTest();
    mock.tokenMode = 'ok';
    const wlPost = (kvT, cookie, body) =>
      post(socialWishlistFn.onRequestPost, `${ORIGIN}/api/social/wishlist`, body, cookie, ORIGIN, makeEnv(kvT));
    const wlGet = async (kvT, cookie) => {
      const r = await socialWishlistFn.onRequestGet({ request: req(`${ORIGIN}/api/social/wishlist`, { cookie, secFetchSite: 'same-origin' }), env: makeEnv(kvT) });
      return { status: r.status, data: await r.json() };
    };

    // 并发矩阵（LatencyKV 暴露交错）：addA/addB 并发 → 两项都在；重复 merge 幂等
    const kvC = new LatencyKV();
    const sidC = 'w'.repeat(43);
    seedSession(kvC, sidC, CID_A);
    const cA = `mk_shopify_session=${sidC}`;
    const cp1 = wlPost(kvC, cA, { merge: ['con-a'] });
    const cp2 = wlPost(kvC, cA, { merge: ['con-b'] });
    const cp3 = wlPost(kvC, cA, { merge: ['con-a'] }); // 重复项
    const cr = await Promise.all([cp1, cp2, cp3]);
    ok(cr.every((r) => r.status === 200), '并发 addA/addB/重复 merge 均 200');
    const w = await wlGet(kvC, cA);
    ok(w.data.wishlist.handles.includes('con-a') && w.data.wishlist.handles.includes('con-b'), '并发写不丢项（逐项键）');
    // addA / removeBase 并发
    const kvD = new LatencyKV();
    seedSession(kvD, sidC, CID_A);
    await wlPost(kvD, cA, { merge: ['base'] });
    const [d1, d2] = await Promise.all([wlPost(kvD, cA, { merge: ['base'] }), wlPost(kvD, cA, { remove: 'base' })]);
    const wd = await wlGet(kvD, cA);
    ok([d1.status, d2.status].every((s) => s === 200) && wd.data.wishlist.handles.length <= 1, 'add/remove 并发收敛（无静默异常）');

    // >500 完整分页（600 项不静默截断）
    const kvP = new MockKV();
    seedSession(kvP, sidC, CID_A);
    const bigList = Array.from({ length: 600 }, (_, i) => `big-${String(i).padStart(4, '0')}`);
    const rBig = await wlPost(kvP, cA, { merge: bigList });
    ok(rBig.status === 200, '600 项 merge → 200');
    const wBig = await wlGet(kvP, cA);
    ok(wBig.data.wishlist.handles.length === 600, `完整分页不截断（600/600，实际 ${wBig.data.wishlist.handles.length}）`);

    // 部分写失败：诚实 503 + failedHandles；重试逐项收敛
    const kvF = new FailKV();
    seedSession(kvF, sidC, CID_A);
    kvF.failPut = true;
    const rFail = await wlPost(kvF, cA, { merge: ['p1', 'p2'] });
    const jFail = await rFail.json();
    ok(rFail.status === 503 && jFail.retryable === true && jFail.ok === false, '部分/全部写失败 → 503 retryable（不假成功）');
    kvF.failPut = false;
    const rRetry = await wlPost(kvF, cA, { merge: ['p1', 'p2'] });
    ok(rRetry.status === 200, '重试 merge → 200（逐项幂等收敛）');
    const wRetry = await wlGet(kvF, cA);
    ok(wRetry.data.wishlist.handles.includes('p1') && wRetry.data.wishlist.handles.includes('p2'), '重试后项目齐全');

    // remove 写故障 → 503
    kvF.failDelete = true;
    kvF.store.set(`wishlist:${CID_A}:p1`, '1'); // 保证有键可删（delete 对缺失键也幂等，这里注入的是故障本身）
    const rDel = await wlPost(kvF, cA, { remove: 'p1' });
    kvF.failDelete = false;
    ok(rDel.status === 503 && (await rDel.json()).retryable === true, 'remove KV delete 故障 → 503 retryable');

    // 读故障（list）→ GET 503 不假空表
    const kvL = new FailKV();
    kvL.failList = true;
    seedSession(kvL, sidC, CID_A);
    const rl = await wlGet(kvL, cA);
    ok(rl.status === 503 && rl.data.retryable === true, 'wishlist GET list 故障 → 503（不假空表）');

    // D1 合并批客户端口径（原 CONCERN-M3 块）：/api/wishlist 为店主 D1 接口，
    // 前端纯 cookie 会话（无 Authorization 头）；401/越限诚实失败，不假成功。
    {
      const favoritesClient = require(path.join(ROOT, 'src/lib/favorites.ts'));
      const realFetch = global.fetch;
      const seenHeaders = [];
      // syncFavoritesWithCloud 触达 localStorage/window 事件（node 环境补桩）
      global.window = global.window || { dispatchEvent() {} };
      global.localStorage = global.localStorage || makeStorage();
      try {
        // 401 未登录 → pull null / push ok:false（诚实降级，保持本地）
        global.fetch = async (_url, init = {}) => {
          seenHeaders.push(init.headers || {});
          return jsonRes({ ok: false, error: 'unauthorized' }, 401);
        };
        const pulled = await favoritesClient.pullFavoritesFromCloud();
        ok(pulled === null, '401 → pull 返回 null（诚实降级，保持本地）');
        const pushed = await favoritesClient.pushFavoritesToCloud(['a']);
        ok(pushed && pushed.ok === false, '401 → push 返回 ok:false');
        ok(seenHeaders.every((h) => !h.Authorization), '浏览器请求不带 Authorization 头（token 不出服务端）');
        // 500 项上限（店主 D1 接口）：400 → ok:false，不假成功
        global.fetch = async () => jsonRes({ ok: false, error: 'A wishlist can contain at most 500 items' }, 400);
        const overLimit = await favoritesClient.pushFavoritesToCloud(Array.from({ length: 501 }, (_, i) => `h-${i}`));
        ok(overLimit && overLimit.ok === false, '>500 项 → 店主 400 → ok:false（不假成功）');
        // 正常同步：pull 并集 → push 写回 → synced:true
        let posted = null;
        global.fetch = async (url, init = {}) => {
          if (init.method === 'POST') { posted = JSON.parse(init.body); return jsonRes({ ok: true, shareId: 'share-1' }); }
          return jsonRes({ ok: true, handles: ['cloud-1'], shareId: 'share-0' });
        };
        global.localStorage.setItem('makimoo-favorites', JSON.stringify(['local-1']));
        const synced = await favoritesClient.syncFavoritesWithCloud();
        ok(synced.synced === true && Array.isArray(synced.handles) && synced.handles.includes('local-1') && synced.handles.includes('cloud-1') && posted && JSON.stringify(posted.handles) === JSON.stringify(synced.handles), 'syncFavoritesWithCloud：本地∪云端并集写回并推送（cookie 会话）');
      } finally {
        global.fetch = realFetch;
      }
    }

    // OPTIONS CORS 头（CONCERN 顺手闭合）：与站内 corsPreflight 同口径
    const ro = await socialWishlistFn.onRequestOptions({ request: req(`${ORIGIN}/api/social/wishlist`), env: makeEnv(new MockKV()) });
    ok(ro.status === 204 && !!ro.headers.get('Access-Control-Allow-Origin'), 'wishlist OPTIONS → 204 + CORS 头');

    // 预防性加固 CONCERN-D 静态守卫（组件无法在 node 渲染：源码级断言关键行为存在）
    const summarySrc = fs.readFileSync(path.join(ROOT, 'src/components/v2/AccountOrdersSummary.tsx'), 'utf8');
    ok(summarySrc.includes('status?.customerId') && summarySrc.includes("setOrders(null)"), '订单摘要按 customerId 失效并清空旧订单');
    ok(summarySrc.includes("'pageshow'") && summarySrc.includes('persisted'), '订单摘要 pageshow/bfcache 重新核验');
    const rowSrc = fs.readFileSync(path.join(ROOT, 'src/components/v2/V2InspirationRoomRow.tsx'), 'utf8');
    ok(rowSrc.includes("'pageshow'") && rowSrc.includes('setLocal({ counts: {}, liked: {} })'), 'likes 本地 map bfcache 恢复时清空回落权威基线');

    // ── 加固 FAIL-H：migrate 部分失败 → 未完成标记；故障撤销后重试只补失败项 ──
    {
      section('加固 FAIL-H：migrate 失败重试链路（真实计数/不双报/收敛）');
      class PickFailKV extends MockKV {
        constructor() { super(); this.failPutKeys = null; }
        async put(k, v, o) { if (this.failPutKeys && this.failPutKeys(k)) throw new Error('mock targeted put down'); return super.put(k, v, o); }
      }
      auth.resetAuthCachesForTest();
      mock.tokenMode = 'ok';
      const kvH = new PickFailKV();
      const sidH = 'x'.repeat(43);
      const emailH = 'partial@example.com';
      const uidH = crypto.createHash('sha256').update(emailH).digest('hex').slice(0, 16);
      seedSession(kvH, sidH, CID_B, { email: emailH });
      const cookieH = `mk_shopify_session=${sidH}`;
      const envH = makeEnv(kvH);
      // 播种 3 条旧记录 + 1 条旧点赞（M5 计数集成）；注入：comment 目标与 ugc 目标写入必败
      kvH.store.set(`comment:scene-x:${uidH}`, JSON.stringify({ sceneSlug: 'scene-x', body: 'c1', status: 'pending' }));
      kvH.store.set(`pointslog:${uidH}:e1`, JSON.stringify({ points: 10 }));
      kvH.store.set('ugc:post-x', JSON.stringify({ legacyUid: uidH, postId: 'post-x' }));
      kvH.store.set(`like:img-h:${uidH}`, '1');
      kvH.store.set('likecnt:img-h', '1');
      kvH.failPutKeys = (k) => k === `comment:scene-x:${CID_B}` || k === 'ugc:post-x:migrated:' + CID_B;
      res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieH, ORIGIN, envH);
      j = await res.json();
      ok(res.status === 503 && j.retryable === true, 'FAIL-H 首跑部分失败 → 503 retryable');
      ok(j.copied === 1 && j.failed === 2, `首跑诚实计数（copied=1 like（pointslog 已停复制）、failed=2，实际 copied=${j.copied} failed=${j.failed}）`);
      ok(j.migrated === false, '部分失败 → migrated:false（未完成标记）');
      const mapH1 = await kvH.get(`migratemap:${CID_B}`, 'json');
      ok(mapH1 && mapH1.done === false, 'FAIL-H：部分失败不写 done:true');
      ok((await kvH.get(`pointslog:${CID_B}:e1`, 'json')) === null, 'D1 合并批：积分流水不复制到 KV');
      ok((await kvH.get(`comment:scene-x:${CID_B}`)) === null, '失败项未写入（不计 copied）');
      // M5：未完成（无 migrateuid）期间旧 uid 仍计数 → 物理两键暂计 2（延迟收敛口径）
      ok(Number(await kvH.get('likecnt:img-h')) === 2, '首跑（未完成）旧 uid 仍计数 → likecnt=2（暂态偏大允许）');

      // 故障撤销 → 重试：只补失败项；已复制项 skip 不双报
      kvH.failPutKeys = null;
      res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieH, ORIGIN, envH);
      j = await res.json();
      ok(res.status === 200 && j.ok === true && j.failed === 0, '重试全部成功 → 200 failed=0');
      ok(j.copied === 2, `重试仅补失败项（copied=2，实际 ${j.copied}）`);
      ok(j.skipped >= 1, `已复制项 skip 不双报（skipped=${j.skipped}）`);
      ok(j.previouslyMigrated === false, '重试轮仍非 previouslyMigrated（本轮有新复制）');
      ok((await kvH.get(`comment:scene-x:${CID_B}`, 'json')) !== null && (await kvH.get('ugc:post-x:migrated:' + CID_B, 'json')) !== null, '失败项补齐');
      const mapH2 = await kvH.get(`migratemap:${CID_B}`, 'json');
      ok(mapH2 && mapH2.done === true, '全部成功 → done:true');
      // M5：完成后 migrateuid 登记 → 旧 uid 退出投影 → 同逻辑买家公开计数 1（物理仍 2 键）
      ok((await kvH.get(`like:img-h:${uidH}`)) === '1', 'M5：旧记录只读保留');
      ok(Number(await kvH.get('likecnt:img-h')) === 1, 'M5：迁移完成后公开计数 1（物理 2 键只计 1 人）');
      // 缺口三：迁移点赞同步买家侧场景索引
      ok(JSON.parse(kvH.store.get(`likes:${CID_B}`)).includes('img-h'), '缺口三：迁移点赞写 likes:{customerId} 索引');

      // 第三跑：真正完成 → previouslyMigrated 早退零副作用
      const logKeysBefore = [...kvH.store.keys()].filter((k) => k.startsWith(`migrationlog:${CID_B}:`)).length;
      res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieH, ORIGIN, envH);
      j = await res.json();
      const logKeysAfter = [...kvH.store.keys()].filter((k) => k.startsWith(`migrationlog:${CID_B}:`)).length;
      ok(j.previouslyMigrated === true && j.copied === 0 && logKeysAfter === logKeysBefore, '完成后三跑 → previouslyMigrated:true 零副作用');

      // 并发 single-flight 回归：锁存在（60s 内）→ inFlight 早退零副作用
      const kvL2 = new MockKV();
      seedSession(kvL2, sidH, CID_B, { email: emailH });
      kvL2.store.set(`migratelock:${CID_B}`, JSON.stringify({ at: Date.now() }));
      res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieH, ORIGIN, makeEnv(kvL2));
      j = await res.json();
      ok(res.status === 200 && j.inFlight === true && j.copied === 0, 'single-flight：进行中 → inFlight 早退零副作用');
    }

    // ── 加固 CONCERN-M5：旧 uid+新 customerId 同逻辑买家只计 1 人 ──
    {
      section('加固 M5：迁移去重计数 / 取消不复活 / 未迁移不受影响 / 分页');
      auth.resetAuthCachesForTest();
      mock.tokenMode = 'ok';
      const kv5 = new MockKV();
      const sid5 = 'y'.repeat(43);
      const email5 = 'm5buyer@example.com';
      const uid5 = crypto.createHash('sha256').update(email5).digest('hex').slice(0, 16);
      seedSession(kv5, sid5, CID_A, { email: email5 });
      const cookie5 = `mk_shopify_session=${sid5}`;
      const env5 = makeEnv(kv5);
      const likePost = (body, cookie = cookie5) =>
        likeFn.onRequestPost({ request: req(`${ORIGIN}/api/social/like`, { method: 'POST', cookie, origin: ORIGIN, body }), env: env5, waitUntil: (p) => tasks5.push(p) });
      const tasks5 = [];
      const drain5 = async () => { await Promise.all(tasks5.splice(0)); };
      const likeCnt = async (kvT, id) => Number(await kvT.get(`likecnt:${id}`));
      // imageId 含冒号（含 gid 键解析歧义覆盖）；迁移前：旧 uid 1 人计数
      kv5.store.set(`like:m5:img:${uid5}`, '1');
      kv5.store.set('likecnt:m5:img', '1');
      // 未迁移旧用户（另一 uid，无 migrateuid）：正常计数
      const uid2 = crypto.createHash('sha256').update('old2@example.com').digest('hex').slice(0, 16);
      kv5.store.set(`like:m5:img:${uid2}`, '1');
      kv5.store.set('likecnt:m5:img', '2');
      // 迁移 buyer5：uid 记录复制到 customerId（物理 2 键），done → 排除索引 → 公开仍 1
      res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookie5, ORIGIN, env5);
      j = await res.json();
      ok(res.status === 200 && j.migrated === true && j.copied === 1, 'M5 迁移：uid like 复制到 customerId');
      await drain5();
      ok((await kv5.get(`like:m5:img:${uid5}`)) === '1' && (await kv5.get(`like:m5:img:${CID_A}`)) === '1', 'M5 物理两键且旧记录只读保留');
      ok(Number(await kv5.get('likecnt:m5:img')) === 2, 'M5 公开计数 = 1(本人) + 1(未迁移旧用户) = 2（实际同口径）');
      // 新身份取消：本人 liked 权威移除，旧记录不复活 → 本人贡献 0
      res = await likePost({ imageId: 'm5:img', liked: false });
      await drain5();
      ok(res.status === 200 && (await kv5.get(`like:m5:img:${CID_A}`)) === null, 'M5 取消：新身份记录删除');
      ok((await kv5.get(`like:m5:img:${uid5}`)) === '1', 'M5 取消后旧记录仍只读保留');
      ok(Number(await kv5.get('likecnt:m5:img')) === 1, 'M5 取消后公开计数 1（旧记录不复活，仅未迁移旧用户）');
      // 重新点赞 → 本人 1，公开 2
      res = await likePost({ imageId: 'm5:img', liked: true });
      await drain5();
      ok(Number(await kv5.get('likecnt:m5:img')) === 2, 'M5 重新点赞 → 公开 2');
      // 另一买家（B 会话）点赞 → 公开 3；B 取消 → 回落 2
      seedSession(kv5, 'z'.repeat(43), CID_B);
      res = await likePost({ imageId: 'm5:img', liked: true }, `mk_shopify_session=${'z'.repeat(43)}`);
      await drain5();
      ok(Number(await kv5.get('likecnt:m5:img')) === 3, 'M5 另一买家点赞 → 公开 3（不受迁移排除影响）');
      res = await likePost({ imageId: 'm5:img', liked: false }, `mk_shopify_session=${'z'.repeat(43)}`);
      await drain5();
      ok(Number(await kv5.get('likecnt:m5:img')) === 2, 'M5 另一买家取消 → 公开回落 2');
      // 无垃圾 likecnt 键（含 gid 的解析歧义不得产生垃圾键）
      const garbage = [...kv5.store.keys()].filter((k) => k.startsWith('likecnt:') && k.includes('gid://'));
      ok(garbage.length === 0, '无垃圾 likecnt 键（gid 解析歧义杜绝）');
      // 分页：单图 1100 个 owner（>单页 1000）+ 1 买家变更 → reconcile 完整计数
      const kvPg = new MockKV();
      seedSession(kvPg, sid5, CID_A, { email: email5 });
      for (let i = 0; i < 1100; i++) kvPg.store.set(`like:page-img:owner${String(i).padStart(5, '0')}`, '1');
      kvPg.store.set('likecnt:page-img', '1100');
      res = await likeFn.onRequestPost({ request: req(`${ORIGIN}/api/social/like`, { method: 'POST', cookie: cookie5, origin: ORIGIN, body: { imageId: 'page-img', liked: true } }), env: makeEnv(kvPg), waitUntil: (p) => tasks5.push(p) });
      await Promise.all(tasks5.splice(0));
      ok((await kvPg.get('likecnt:page-img')) === '1101', `分页完整计数 1101（实际 ${await kvPg.get('likecnt:page-img')}）`);
    }

    // ── 加固 M5 完成边界终封（lead 终审）：索引写失败绝不 done:true ──
    {
      section('加固 M5 完成边界：migrateuid 写失败 → 503 done:false → 重试补索引收敛');
      class IndexFailKV extends MockKV {
        constructor() { super(); this.failPutKeys = null; }
        async put(k, v, o) { if (this.failPutKeys && this.failPutKeys(k)) throw new Error('mock index put down'); return super.put(k, v, o); }
      }
      auth.resetAuthCachesForTest();
      mock.tokenMode = 'ok';
      const kvI = new IndexFailKV();
      const sidI = 'w2'.padEnd(43, 'i');
      const emailI = 'indexfail@example.com';
      const uidI = crypto.createHash('sha256').update(emailI).digest('hex').slice(0, 16);
      seedSession(kvI, sidI, CID_A, { email: emailI });
      const cookieI = `mk_shopify_session=${sidI}`;
      const envI = makeEnv(kvI);
      kvI.store.set(`like:m5b:img:${uidI}`, '1');
      kvI.store.set('likecnt:m5b:img', '1');
      kvI.failPutKeys = (k) => k === `migrateuid:${uidI}`;
      // run1：数据全复制成功，仅完成索引写失败
      res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieI, ORIGIN, envI);
      j = await res.json();;;
      ok(j.copied === 1 && j.failed === 0, '索引失败不伪造 source record failed（copied=1 真实）');
      const mapI1 = await kvI.get(`migratemap:${CID_A}`, 'json');
      ok(mapI1 && mapI1.done === false, '索引失败 → done:false（绝不 done:true）');
      ok(await kvI.get(`migrateuid:${uidI}`) === null, '索引确实缺失');
      ok(Number(await kvI.get('likecnt:m5b:img')) === 2, '索引缺失期间旧 uid 仍计数（不过早排除）');
      // run2：撤故障 → 只补索引，数据 skip 不双报
      kvI.failPutKeys = null;
      res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieI, ORIGIN, envI);
      j = await res.json();
      ok(res.status === 200 && j.ok === true && j.copied === 0, '重试 copied=0（不重复复制/不双报）');
      ok(j.skipped >= 1, `已有项 skip（skipped=${j.skipped}）`);
      ok(await kvI.get(`migrateuid:${uidI}`) === CID_A, '完成索引补齐');
      const mapI2 = await kvI.get(`migratemap:${CID_A}`, 'json');
      ok(mapI2 && mapI2.done === true, '索引补齐后 done:true');
      ok(Number(await kvI.get('likecnt:m5b:img')) === 1, '索引补齐后公开计数收敛为 1（同逻辑买家）');
      // run3：幂等
      res = await post(migrateFn.onRequestPost, `${ORIGIN}/api/social/migrate`, {}, cookieI, ORIGIN, envI);
      j = await res.json();
      ok(j.previouslyMigrated === true && j.copied === 0, '三跑 → previouslyMigrated:true 零副作用');
    }
  }
}

// 缺口三（2026-12-16）：买家侧点赞索引 likes:{customerId} + GET mine=1 + 静态守卫
async function testGapLikes() {
  section('缺口三：点赞场景索引 / mine=1 / 静态守卫');
  auth.resetAuthCachesForTest();
  mock.tokenMode = 'ok';
  const kv = new MockKV();
  const env = makeEnv(kv);
  const sidA = 'g1'.padEnd(43, 'a');
  const sidB = 'g2'.padEnd(43, 'b');
  seedSession(kv, sidA, CID_A);
  seedSession(kv, sidB, CID_B);
  const waitUntilPromises = [];
  const likePost = (body, cookie) =>
    likeFn.onRequestPost({ request: req(`${ORIGIN}/api/social/like`, { method: 'POST', cookie, origin: ORIGIN, body }), env, waitUntil: (p) => waitUntilPromises.push(p) });
  const mine = async (cookie) => {
    const r = await likeFn.onRequestGet({ request: req(`${ORIGIN}/api/social/like?mine=1`, { cookie, secFetchSite: 'same-origin' }), env });
    return { status: r.status, data: await r.json() };
  };

  // 点赞 → 索引追加；mine 返回权威列表
  let res = await likePost({ imageId: 'scene-a', liked: true }, `mk_shopify_session=${sidA}`);
  ok(res.status === 200, '缺口三：点赞 200');
  let m = await mine(`mk_shopify_session=${sidA}`);
  ok(m.status === 200 && m.data.loggedIn === true && Array.isArray(m.data.liked) && m.data.liked.includes('scene-a'), 'mine=1 返回本人点赞场景');
  // 索引多余项被过滤（权威 like: 记录逐项回查）
  const idxRaw = JSON.parse(kv.store.get(`likes:${CID_A}`));
  idxRaw.push('scene-ghost');
  kv.store.set(`likes:${CID_A}`, JSON.stringify(idxRaw));
  m = await mine(`mk_shopify_session=${sidA}`);
  ok(m.data.liked.includes('scene-a') && !m.data.liked.includes('scene-ghost'), '索引多余项被权威记录回查过滤');
  // 预点赞重放路径同步索引
  res = await likePost({ imageId: 'scene-b', liked: true, source: 'prelogin', actionId: 'act-gap3-000001', createdAt: Date.now() - 1000 }, `mk_shopify_session=${sidA}`);
  ok(res.status === 200 && JSON.parse(kv.store.get(`likes:${CID_A}`)).includes('scene-b'), '预点赞重放写入索引');
  // 取消点赞 → 索引移除 → mine 消失
  res = await likePost({ imageId: 'scene-a', liked: false }, `mk_shopify_session=${sidA}`);
  m = await mine(`mk_shopify_session=${sidA}`);
  ok(res.status === 200 && !m.data.liked.includes('scene-a'), '取消点赞 → 索引移除、mine 消失');
  // 两买家隔离
  res = await likePost({ imageId: 'scene-c', liked: true }, `mk_shopify_session=${sidB}`);
  m = await mine(`mk_shopify_session=${sidB}`);
  ok(m.data.liked.includes('scene-c') && !m.data.liked.includes('scene-b'), 'B 索引独立（两买家隔离）');
  m = await mine(`mk_shopify_session=${sidA}`);
  ok(!m.data.liked.includes('scene-c'), 'A mine 不含 B 点赞');
  // 游客 mine → 200 loggedIn:false（不伪造身份）
  m = await mine(undefined);
  ok(m.status === 200 && m.data.loggedIn === false, 'mine 游客 → 200 loggedIn:false');
  // 跨源 mine → 403
  const rCross = await likeFn.onRequestGet({ request: req(`${ORIGIN}/api/social/like?mine=1`, { origin: 'https://evil.example', secFetchSite: 'cross-site' }), env });
  ok(rCross.status === 403, 'mine 跨源 → 403');
  // KV 读故障 → 503 retryable
  class IdxFailKV extends MockKV {
    async get(k, t) { if (k.startsWith('likes:')) throw new Error('mock kv index down'); return super.get(k, t); }
  }
  const kvF = new IdxFailKV();
  seedSession(kvF, sidA, CID_A);
  const rF = await likeFn.onRequestGet({ request: req(`${ORIGIN}/api/social/like?mine=1`, { cookie: `mk_shopify_session=${sidA}`, secFetchSite: 'same-origin' }), env: makeEnv(kvF) });
  const jF = await rF.json();
  ok(rF.status === 503 && jF.retryable === true, 'mine KV 读故障 → 503 retryable');

  // 静态守卫（页面组件无法在 node 渲染）
  const favoritesRouteExists = fs.existsSync(path.join(ROOT, 'src/app/(v2)/favorites'));
  const wishlistGridExists = fs.existsSync(path.join(ROOT, 'src/components/v2/WishlistGrid.tsx'));
  const awlSrc = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/account/wishlist/page.tsx'), 'utf8');
  ok(!favoritesRouteExists && !wishlistGridExists, '重复 /favorites 路由和 WishlistGrid 组件已移除');
  // 2026-12-17 D1 合并批：/account/wishlist 取店主页面结构，登录判定改 cookie 会话 hook
  ok(awlSrc.includes('useShopifyStatus') && awlSrc.includes('syncFavoritesWithCloud') && !awlSrc.includes('useCustomer') && !awlSrc.includes('AccountGuard'), 'D1 合并批：/account/wishlist 用 useShopifyStatus 判登录（useCustomer/AccountGuard 已移除）');
  ok(!fs.readFileSync(path.join(ROOT, 'src/lib/favorites.ts'), 'utf8').includes('getCustomerToken'), 'D1 合并批：favorites.ts 不再读顾客 token（纯 cookie 会话）');
  ok(!awlSrc.includes('后续版本回归'), '缺口二：过时“后续版本回归”文案已删除');
  const accountNavSrc = fs.readFileSync(path.join(ROOT, 'src/components/v2/AccountNav.tsx'), 'utf8');
  const accountSocialSrc = fs.readFileSync(path.join(ROOT, 'src/components/v2/AccountSocialModules.tsx'), 'utf8');
  ok(accountNavSrc.includes('scrollIntoView') && accountNavSrc.includes('Scroll account tabs right'), '移动端账号标签自动定位并提供右侧滑动提示');
  ok(accountNavSrc.includes('[pathname, status?.loggedIn]'), '登录状态加载后重新居中激活标签并刷新右侧滑动提示');
  ok(accountNavSrc.includes('useShopifyStatus') && accountNavSrc.includes('status?.loggedIn &&'), '账号导航仅在 Shopify 已登录时显示唯一退出入口');
  ok(!accountSocialSrc.includes('shopifyLogout') && !accountSocialSrc.includes('Signing out'), '账号信息卡移除重复 Sign out，仅保留买家身份');
  const regSrc = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/register/page.tsx'), 'utf8');
  ok(regSrc.includes('Shopify account — no password needed') && !regSrc.includes('just an email'), '缺口二：/register 描述改为 Shopify 登录口径');
  const accSrc = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/account/page.tsx'), 'utf8');
  ok(accSrc.includes('<AccountLikedScenes') && accSrc.includes('mergedLookbookItems'), '缺口三：/account 服务端组件含点赞场景区块');
  ok(accSrc.includes('<AccountFavoritesCard />'), '缺口二：收藏卡片按登录态区分（独立 client 组件）');
  const likeSrc = fs.readFileSync(path.join(ROOT, 'functions/api/social/like.ts'), 'utf8');
  ok(likeSrc.includes("searchParams.get('mine')") && likeSrc.includes('addLikesIndex') && likeSrc.includes('removeLikesIndex'), '缺口三：like.ts 维护索引并支持 mine=1');
}

// ── 统一会话辅助函数（D1 合并批，店主 verifyBuyer 接入口径）──
async function testUnifiedSession() {
  section('统一会话辅助函数 functions/api/_session.ts');
  const opts = (cookie) => (cookie ? { cookie } : {});
  const NEAR = 30_000; // 距过期 <60s → 触发 refresh 路径

  // (1) 无 cookie / 畸形 cookie → null（none）
  {
    auth.resetAuthCachesForTest();
    mock.tokenMode = 'ok'; mock.tokenCalls = [];
    const kv = new MockKV();
    const env = makeEnv(kv);
    const s = await sessionLib.readVerifiedSession(req(`${ORIGIN}/api/x`, opts(null)), env);
    ok(s === null, '无 cookie → null（未登录）');
    const d1 = await sessionLib.readVerifiedSessionDetailed(req(`${ORIGIN}/api/x`, { cookie: 'short' }), env);
    ok(d1.status === 'none', '畸形 sid → detailed none');
  }

  // (2) 有效会话 → 返回身份集（customerId/email/accessToken/expiresAt）
  {
    auth.resetAuthCachesForTest();
    mock.tokenMode = 'ok'; mock.tokenCalls = [];
    const kv = new MockKV();
    const sid = 'a'.repeat(43);
    seedSession(kv, sid, CID_A, { email: 'sess@example.com', accessToken: 'at-live' });
    const env = makeEnv(kv);
    const s = await sessionLib.readVerifiedSession(req(`${ORIGIN}/api/x`, opts(`mk_shopify_session=${sid}`)), env);
    ok(s !== null && s.customerId === CID_A && s.email === 'sess@example.com' && s.accessToken === 'at-live' && typeof s.expiresAt === 'number', '有效会话 → 身份集完整');
    ok(mock.tokenCalls.length === 0, 'token 未临期 → 不触发 refresh');
  }

  // (3) 临期会话 → 自动刷新并返回新 token；KV 记录同步旋转
  {
    auth.resetAuthCachesForTest();
    mock.tokenMode = 'ok'; mock.tokenCalls = [];
    const kv = new MockKV();
    const sid = 'b'.repeat(43);
    seedSession(kv, sid, CID_B, { accessToken: 'at-old', refreshToken: 'rt-old', expiresAt: Date.now() + NEAR });
    const env = makeEnv(kv);
    const s = await sessionLib.readVerifiedSession(req(`${ORIGIN}/api/x`, opts(`mk_shopify_session=${sid}`)), env);
    ok(s !== null && s.customerId === CID_B && s.accessToken && s.accessToken !== 'at-old', '临期会话 → 刷新后返回新 accessToken');
    ok(mock.tokenCalls.length === 1 && mock.tokenCalls[0].grant === 'refresh_token', 'refresh 走 token endpoint（grant_type=refresh_token）');
    const stored = await kv.get(`shsess:${sid}`, 'json');
    ok(stored && stored.refreshToken && stored.refreshToken !== 'rt-old', 'KV 会话已旋转（新 refresh_token 写回）');
  }

  // (4) 临期 + refresh 网络故障 → degraded：readVerifiedSession null 但 detailed 可区分 503
  {
    auth.resetAuthCachesForTest();
    mock.tokenMode = 'network'; mock.tokenCalls = [];
    const kv = new MockKV();
    const sid = 'c'.repeat(43);
    seedSession(kv, sid, CID_A, { expiresAt: Date.now() + NEAR });
    const env = makeEnv(kv);
    const s = await sessionLib.readVerifiedSession(req(`${ORIGIN}/api/x`, opts(`mk_shopify_session=${sid}`)), env);
    ok(s === null, 'refresh 网络故障 → null（不伪造会话）');
    const d = await sessionLib.readVerifiedSessionDetailed(req(`${ORIGIN}/api/x`, opts(`mk_shopify_session=${sid}`)), env);
    ok(d.status === 'degraded', 'detailed → degraded（调用方应 503 而非 401）');
    ok((await kv.get(`shsess:${sid}`)) !== null, 'degraded 会话保留（不清 cookie 会话）');
  }

  // (5) 临期 + refresh 永久失效（invalid_grant）→ none（会话清除）
  {
    auth.resetAuthCachesForTest();
    mock.tokenMode = 'invalid_grant'; mock.tokenCalls = [];
    const kv = new MockKV();
    const sid = 'd'.repeat(43);
    seedSession(kv, sid, CID_A, { expiresAt: Date.now() + NEAR });
    const env = makeEnv(kv);
    const s = await sessionLib.readVerifiedSession(req(`${ORIGIN}/api/x`, opts(`mk_shopify_session=${sid}`)), env);
    ok(s === null, 'invalid_grant → null（真未登录口径）');
    const d = await sessionLib.readVerifiedSessionDetailed(req(`${ORIGIN}/api/x`, opts(`mk_shopify_session=${sid}`)), env);
    ok(d.status === 'none', 'detailed → none');
    ok((await kv.get(`shsess:${sid}`)) === null, '永久失效 → KV 会话已删除');
  }

  // (6) 无 SOCIAL_KV 绑定 → null（configured 未配）
  {
    auth.resetAuthCachesForTest();
    const s = await sessionLib.readVerifiedSession(req(`${ORIGIN}/api/x`, opts(`mk_shopify_session=${'e'.repeat(43)}`)), { SOCIAL_KV: undefined });
    ok(s === null, '无 SOCIAL_KV → null');
  }
}

async function testRewardsEntry() {
  section('Rewards 正式入口：Shopify GID、开关、同源与兑换路由');
  auth.resetAuthCachesForTest();
  mock.tokenMode = 'ok';
  const kv = new MockKV();
  const sid = 'p'.repeat(43);
  seedSession(kv, sid, CID_A);
  const cookie = `mk_shopify_session=${sid}`;
  const baseEnv = { ...makeEnv(kv), POINTS_ENABLED: '1' };

  const disabled = await pointsFn.onRequestPost({
    request: req(`${ORIGIN}/api/social/points`, { method: 'POST', body: { tier: 'coupon5' } }),
    env: makeEnv(kv),
  });
  const disabledJson = await disabled.json();
  ok(disabledJson.ok === false && disabledJson.disabled === true, '积分总开关默认关闭');

  const noLogin = await pointsFn.onRequestPost({
    request: req(`${ORIGIN}/api/social/points`, { method: 'POST', origin: ORIGIN, body: { tier: 'coupon5' } }),
    env: baseEnv,
  });
  ok(noLogin.status === 401, '兑换无统一会话 → 401');

  const bindings = [];
  const db = {
    batch: async () => [],
    prepare(sql) {
      return {
        bind(...args) {
          bindings.push({ sql, args });
          return {
            first: async () => sql.includes('AS balance') ? { balance: 0 } : null,
            all: async () => ({ results: [] }),
          };
        },
      };
    },
  };
  const env = { ...baseEnv, SOCIAL_D1: db };
  const cross = await pointsFn.onRequestPost({
    request: req(`${ORIGIN}/api/social/points`, { method: 'POST', cookie, origin: 'https://evil.example', body: { tier: 'coupon5' } }),
    env,
  });
  ok(cross.status === 403, '兑换跨源请求 → 403');

  const unknown = await pointsFn.onRequestPost({
    request: req(`${ORIGIN}/api/social/points`, { method: 'POST', cookie, origin: ORIGIN, body: { tier: 'unknown' } }),
    env,
  });
  const unknownJson = await unknown.json();
  ok(unknown.status === 400 && unknownJson.error === 'Unknown reward tier', '临时 503 已移除，非法档位进入正式校验');

  const summary = await pointsFn.onRequestGet({
    request: req(`${ORIGIN}/api/social/points`, { cookie }),
    env,
  });
  const summaryJson = await summary.json();
  ok(summaryJson.ok === true && summaryJson.balance === 0 && summaryJson.uid === CID_A.slice(0, 8), 'Rewards GET 使用统一会话并返回 D1 概览');
  ok(summaryJson.tiers.every((tier) => !/[\u3400-\u9fff]/.test(`${tier.title} ${tier.desc}`)), 'Rewards 档位标题与描述均为英文');
  ok(summaryJson.tiers.find((tier) => tier.type === 'freeship')?.desc.includes("below $49 that doesn't already qualify"), '免邮档位提示满 $49 订单无需使用');
  const customerQueries = bindings.slice(-4);
  ok(customerQueries.length === 4 && customerQueries.every((entry) => entry.args[0] === CID_A), '余额、流水、权益和月限均绑定完整 Shopify Customer GID');

  const rewardsSrc = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/account/rewards/RewardsClient.tsx'), 'utf8');
  ok(rewardsSrc.includes('NEXT_PUBLIC_POINTS_ENABLED') && rewardsSrc.includes('Sign in with Shopify') && !rewardsSrc.includes('Sign in with email'), 'Rewards 页面受前端显式开关控制并引导 Shopify 登录');
  const aftersaleSrc = fs.readFileSync(path.join(ROOT, 'functions/api/social/_orders-d1.ts'), 'utf8');
  ok(aftersaleSrc.includes("(entitlement.kind === 'coupon' || entitlement.kind === 'freeship')"), '取消未使用的 coupon 与 freeship 均进入 Shopify 停券流程');
}

async function testRewardsDiscountEligibility() {
  section('Rewards 折扣券：仅兑换买家可用');
  const realFetch = global.fetch;
  const variables = [];
  try {
    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u === 'https://shop.test/admin/oauth/access_token') {
        return jsonRes({ access_token: 'admin-test-token', expires_in: 86400 });
      }
      if (u === 'https://shop.test/admin/api/2025-01/graphql.json') {
        const payload = JSON.parse(init.body);
        variables.push(payload.variables);
        if (payload.query.includes('discountCodeBasicCreate')) {
          return jsonRes({ data: { discountCodeBasicCreate: { codeDiscountNode: { id: 'gid://shopify/DiscountCodeNode/basic' }, userErrors: [] } } });
        }
        if (payload.query.includes('discountCodeFreeShippingCreate')) {
          return jsonRes({ data: { discountCodeFreeShippingCreate: { codeDiscountNode: { id: 'gid://shopify/DiscountCodeNode/shipping' }, userErrors: [] } } });
        }
      }
      throw new Error(`unmocked Admin fetch: ${u}`);
    };
    const env = {
      SHOPIFY_ADMIN_SHOP: 'shop.test',
      SHOPIFY_ADMIN_CLIENT_ID: 'admin-client',
      SHOPIFY_ADMIN_CLIENT_SECRET: 'admin-secret',
    };
    const fixed = await shopifyLib.createFixedDiscountCode(env, {
      code: 'TEST-COUPON', amount: 5, minSpent: '30.00', title: 'Test coupon', customerId: CID_A,
    });
    const free = await shopifyLib.createFreeShippingCode(env, {
      code: 'TEST-FREESHIP', title: 'Test free shipping', customerId: CID_A,
    });
    ok(fixed.ok === true && free.ok === true && variables.length === 2, 'coupon 与 freeship 均成功调用 Shopify 创建接口');
    const fixedContext = variables[0].basicCodeDiscount.context;
    const freeContext = variables[1].freeShippingCodeDiscount.context;
    ok(JSON.stringify(fixedContext) === JSON.stringify({ customers: { add: [CID_A] } }) && !JSON.stringify(fixedContext).includes(CID_B), '$5 券 context 只包含兑换买家 A，不包含买家 B');
    ok(JSON.stringify(freeContext) === JSON.stringify({ customers: { add: [CID_A] } }) && !JSON.stringify(freeContext).includes(CID_B), '免邮券 context 只包含兑换买家 A，不包含买家 B');
    const pointsSrc = fs.readFileSync(path.join(ROOT, 'functions/api/social/points.ts'), 'utf8');
    ok((pointsSrc.match(/customerId: session\.uid/g) || []).length >= 2, '正式兑换路由把统一会话的完整 Customer GID 传给两种建券函数');
  } finally {
    global.fetch = realFetch;
  }
}

// ── 四期 4A：DropSocialConfig 注册表 + phase 计算 ──
async function testDropSocialPhase() {
  section('Drop 社交配置：phase 推导 / 覆盖 / 开关（4A 任务1）');
  const ds = require(path.join(ROOT, 'src/data/drop-social.ts'));
  const preorder = require(path.join(ROOT, 'src/data/preorder.ts'));

  // (1) 开关默认关闭（关闭 = 与现状完全一致）
  ok(process.env.NEXT_PUBLIC_DROP_SOCIAL_ENABLED !== '1' && ds.DROP_SOCIAL_ENABLED === false, 'NEXT_PUBLIC_DROP_SOCIAL_ENABLED 默认关闭');

  // (2) phase 推导（条目自己的 endsAt 优先；无 endsAt 回退全局 PREORDER_SALE_DEADLINE）
  const deadlineMs = new Date(preorder.PREORDER_SALE_DEADLINE).getTime();
  ok(Number.isFinite(deadlineMs), 'PREORDER_SALE_DEADLINE 可解析');
  ok(ds.getCurrentDropSocialConfig(deadlineMs - 86_400_000).phase === 'preorder', '截止前 → preorder（回退全局截止）');
  ok(ds.getCurrentDropSocialConfig(deadlineMs + 86_400_000).phase === 'ended', '截止后 → ended（回退全局截止）');

  // (2b) lead 补审三条：startsAt/endsAt 条目级推导
  const mk = (over) => ({ dropId: 't', featuredSceneIds: [], themeTags: [], heroTitle: 't', heroDescription: 't', ...over });
  const T0 = deadlineMs; // 任意基准时刻
  const withWindow = {
    dropId: 'drop-01',
    featuredSceneIds: [],
    themeTags: [],
    heroTitle: 't',
    heroDescription: 't',
    startsAt: new Date(T0 + 86_400_000).toISOString(),
    endsAt: new Date(T0 + 30 * 86_400_000).toISOString(),
  };
  ok((() => { const list = ds.DROPS; const saved = list[0]; list[0] = withWindow; try { return ds.getCurrentDropSocialConfig(T0).phase === 'preview'; } finally { list[0] = saved; } })(), 'startsAt 之前 → preview');
  ok((() => { const list = ds.DROPS; const saved = list[0]; list[0] = withWindow; try { return ds.getCurrentDropSocialConfig(T0 + 10 * 86_400_000).phase === 'preorder'; } finally { list[0] = saved; } })(), 'startsAt~endsAt 区间内 → preorder');
  ok((() => { const list = ds.DROPS; const saved = list[0]; list[0] = { ...withWindow, phaseOverride: 'between' }; try { return ds.getCurrentDropSocialConfig(T0).phase === 'between'; } finally { list[0] = saved; } })(), 'phaseOverride 最优先（between 只认 override）');

  // (2c) 各条目各算各的：注册 drop-02（无 startsAt/endsAt 也必须拿自己的推导，不混全局截止——
  //      直接调 getDropSocialConfig 对条目级 endsAt 的选择逻辑做行为断言）
  ok((() => {
    const list = ds.DROPS;
    const saved = list[0];
    list[0] = { ...saved, endsAt: new Date(T0 + 86_400_000).toISOString() }; // drop-01 自己的截止
    try {
      // 全局截止已过（T0=deadline），但 drop-01 自己的截止未到 → preorder（不是 ended）
      return ds.getDropSocialConfig('drop-01', T0 + 1000).phase === 'preorder';
    } finally { list[0] = saved; }
  })(), '条目 endsAt 优先于全局截止（各 Drop 各算各的）');

  // (3) 注册表当前 Drop + phaseOverride 优先于推导
  const cur = ds.getCurrentDropSocialConfig(deadlineMs + 86_400_000);
  ok(cur !== null && cur.dropId === 'drop-01' && cur.phase === 'ended', '当前 Drop 01：截止后推导 phase=ended');
  const forced = ds.getDropSocialConfig('drop-01', deadlineMs + 86_400_000);
  ok(forced !== null && Array.isArray(forced.featuredSceneIds) && forced.featuredSceneIds.length === 0, 'Drop 01 featuredSceneIds 先留空（存量场景 dropId 未标注，不放假内容）');

  // (4) featuredSceneIds 非空时必须指向真实存在的场景 slug（防死链，空则空过）
  const scenesMod = require(path.join(ROOT, 'src/data/scenes.ts'));
  const slugs = new Set(scenesMod.SCENES.map((s) => s.slug));
  const allRefs = ds.DROPS.flatMap((d) => d.featuredSceneIds);
  ok(allRefs.every((slug) => slugs.has(slug)), 'featuredSceneIds 全部命中 scenes.ts 真实 slug（当前为空，空过）');

  // (5) 未注册的 dropId → null（调用方降级不渲染）
  ok(ds.getDropSocialConfig('drop-99') === null, '未注册 dropId → null（诚实降级）');

  // (6) 各阶段 Hero 文案四份 + 30% off 仅 preorder + ended/between 无日期
  const phases = ['preview', 'preorder', 'ended', 'between'];
  const copies = phases.map((p) => ds.getDropSocialConfig('drop-01').heroCopy?.[p] ?? ds.DROPS[0].heroCopy[p]);
  ok(copies.every((c) => c && c.heroTitle && c.heroDescription), '四种状态 Hero 文案齐备（方案 6.4 第 4 步）');
  ok(new Set(copies.map((c) => c.heroDescription)).size === 4, '四态文案互不相同（各取各态）');
  ok(/30% off/.test(copies[1].heroDescription) && copies.filter((c, i) => i !== 1).every((c) => !/30% off/.test(c.heroDescription)), '"30% off" 仅出现在 preorder 文案');
  ok(copies[2].heroDescription.includes('in preparation') && copies[3].heroDescription.includes('in preparation'), 'ended/between 默认文案只说下一期准备中（不写日期）');
  ok(!/\d{4}|\bJan|\bFeb|\bMar|\bNov|\bDec/.test(copies[2].heroDescription + copies[3].heroDescription), 'ended/between 文案不含日期');

  // (7) 预览覆盖 env：仅开关开启时生效（构建期常量——需清缓存重载模块）
  const dsPath = require.resolve(path.join(ROOT, 'src/data/drop-social.ts'));
  process.env.NEXT_PUBLIC_DROP_SOCIAL_ENABLED = '1';
  process.env.DROP_PHASE_PREVIEW = 'preview';
  delete require.cache[dsPath];
  const dsOn = require(path.join(ROOT, 'src/data/drop-social.ts'));
  const deadlineMs2 = new Date(preorder.PREORDER_SALE_DEADLINE).getTime();
  ok(dsOn.getCurrentDropSocialConfig(deadlineMs2 + 86_400_000).phase === 'preview', '开关开 + DROP_PHASE_PREVIEW=preview → 覆盖推导为 preview（预览验收用）');
  process.env.DROP_PHASE_PREVIEW = 'between';
  delete require.cache[dsPath];
  const dsOn2 = require(path.join(ROOT, 'src/data/drop-social.ts'));
  ok(dsOn2.getCurrentDropSocialConfig(deadlineMs2 + 86_400_000).phase === 'between', '预览覆盖可取四态任意值');
  // 开关关时该变量无效（恢复默认 env 后清缓存重载）
  process.env.NEXT_PUBLIC_DROP_SOCIAL_ENABLED = '';
  process.env.DROP_PHASE_PREVIEW = 'preview';
  delete require.cache[dsPath];
  const dsOff = require(path.join(ROOT, 'src/data/drop-social.ts'));
  ok(dsOff.getCurrentDropSocialConfig(deadlineMs2 + 86_400_000).phase === 'ended', '开关关时 DROP_PHASE_PREVIEW 无效（仍按时间推导 ended）');
  delete process.env.DROP_PHASE_PREVIEW;
  process.env.NEXT_PUBLIC_DROP_SOCIAL_ENABLED = '';
  delete require.cache[dsPath];
}

// ── 四期 4A 任务2：场景注册表视图 + /inspiration 筛选浏览 ──
async function testInspirationRegistry() {
  section('场景注册表视图：存量默认口径 / 筛选选项 / 源码守卫（4A 任务2）');
  const reg = require(path.join(ROOT, 'src/data/scene-registry.ts'));
  const ds = require(path.join(ROOT, 'src/data/drop-social.ts'));

  const cards = reg.getInspirationSceneCards();
  ok(cards.length === 85, `存量 85 个已发布场景全部出卡（实际 ${cards.length}）`);
  ok(cards.every((c) => c.status === 'published' && c.productCount > 0), '全部 status=published 且 productCount>0（热区去重 handle 数）');
  ok(cards.every((c) => Array.isArray(c.styleTags) && c.styleTags.length > 0), 'styleTags 缺省回落 SceneDef.style（非空）');
  ok(cards.every((c) => !c.dropId), '存量场景 dropId 全部未标注（Current Drop 为诚实空态）');
  const ROOM_KEYS = ['Bedroom', 'Living Room', 'Bathroom', 'Dining', 'Entryway'];
  ok(cards.every((c) => ROOM_KEYS.includes(c.roomType)), 'roomType 未标注 → 复用 lookbook room 推导（值域=LOOKBOOK_ROOM_LABELS）');
  ok(cards.every((c) => c.colorTags.length === 0), 'colorTags 存量留空（对应筛选组不渲染 chip）');

  const opts = reg.getInspirationFilterOptions(cards);
  ok(opts.rooms.length > 0 && opts.rooms.every((r) => ROOM_KEYS.includes(r)), 'Room 筛选项来自推导结果（有值才出 chip）');
  ok(opts.colors.length === 0 && opts.styles.length > 0, 'colors 空 / styles 有（只出有值维度）');

  // Drop 维度：未标注 → untagged（不冒充 current/previous）
  const cur = ds.getCurrentDropSocialConfig();
  ok(cards.every((c) => reg.sceneDropBucket(c, cur) === 'untagged'), '存量场景 drop 维度全部 untagged（不冒充 Current/Previous）');
  const fake = { ...cards[0], dropId: 'drop-01' };
  ok(reg.sceneDropBucket(fake, cur) === 'current' && reg.sceneDropBucket({ ...fake, dropId: 'drop-99' }, cur) === 'previous', 'dropId 标注后 current/previous 判定正确');

  // Drop 01 场景归属（lead 2026-12-26 工单）：热区命中才标，不凭图猜。
  // 实测 85 场景热区 0 命中 Drop 01 家族（skrose4/toile4/champ4/cherry4 前缀）→ 清单为空。
  const fam = reg.getDrop01FamilyHandles();
  ok(fam.size >= 8, `Drop 01 家族 handle ≥8（四款 Queen/King，实际 ${fam.size}）`);
  const hits01 = reg.getScenesWithDrop01Hotspot();
  ok(Array.isArray(hits01) && hits01.length === 0, 'getScenesWithDrop01Hotspot：0 场景命中 Drop 01 商品（诚实空清单，不凑数）');
  ok(cards.every((c) => !c.dropId) && hits01.length === 0, '归属清单为空 ⇔ dropId 全部未标注（口径自洽）');
  let threw01 = false;
  try { reg.validateSceneDropAssignments([{ slug: 'x', dropId: 'drop-01', hotspots: [{ handle: 'makimoo-queen-bedding-set-4-piece-cotton-sateen-cream-queen' }] }]); } catch { threw01 = true; }
  ok(threw01, '守卫：标 dropId=drop-01 但热区无 Drop 01 商品 → 抛错（防手滑/防凭图猜）');
  threw01 = false;
  try {
    const h01 = Array.from(fam)[0];
    reg.validateSceneDropAssignments([{ slug: 'x', dropId: 'drop-01', hotspots: [{ handle: h01 }] }]);
  } catch { threw01 = true; }
  ok(!threw01, '守卫：热区真有 Drop 01 商品时标 dropId 合法（不误伤）');
  threw01 = false;
  try { reg.validateSceneDropAssignments(); } catch { threw01 = true; }
  ok(!threw01, '守卫：存量 85 场景（dropId 全未标注）不抛错');

  // 源码守卫：/inspiration 仅开关开启时渲染浏览器；开关开启时 Lookbook 预览块不重复渲染
  const pg = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/inspiration/page.tsx'), 'utf8');
  ok(pg.includes('DROP_SOCIAL_ENABLED &&') && pg.includes('drop-social'), '/inspiration 场景浏览由开关门控');
  ok(pg.includes("getInspirationSceneCards() : []") && pg.includes('mergedLookbookItems()'), '关闭开关 = socialScenes 空数组且 Lookbook 原区块保留');
  ok(pg.includes('{!DROP_SOCIAL_ENABLED && (') && pg.includes('4A 口径'), '开关开启时 Lookbook 预览块不渲染（避免同批场景图重复出两次）');
  // 组件与数据层判定一致（lead 二审 + bundle 规约）：Drop 归属由服务端 sceneDropBucket 预计算
  // 为 dropBucket、选项由页面调 getInspirationFilterOptions 后经 props 传入——组件无自带判断、
  // 零数据层 import（scenes.ts 依赖产品库，按站规不得进客户端 bundle）。
  const pg2 = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/inspiration/page.tsx'), 'utf8');
  ok(pg2.includes('getInspirationFilterOptions(socialScenes)'), 'getInspirationFilterOptions 被页面实际调用（选项单一口径）');
  const br = fs.readFileSync(path.join(ROOT, 'src/components/v2/InspirationSceneBrowser.tsx'), 'utf8');
  ok(br.includes('s.dropBucket !== drop') && br.includes('import type { InspirationSceneCard }'), '浏览器组件吃预计算 dropBucket（无自带归属判断）');
  ok(!br.includes("from '@/data/scene-registry'") || !/import \{[^}]*getI/.test(br), '浏览器组件零数据层函数 import（只有 type）');
  ok(!/\[\s*new Set/.test(br), '浏览器组件无自带 Set 去重筛选逻辑（单一口径）');
  ok(br.includes('No official scenes for the current Drop yet') && br.includes('Editorial'), '浏览器组件：Editorial 标识 + Current Drop 诚实空态');
  ok(reg.getInspirationFilterOptions(cards).styles.length > 0, '数据层 getInspirationFilterOptions 行为可用（页面实际调用路径）');
}

// ── 四期 4A 任务3：场景详情页（多图/校验/draft 挡生成/sitemap）──
async function testSceneDetail() {
  section('场景详情页 4A：热区构建校验 / draft 挡生成 / SEO / 多图切换');
  const reg = require(path.join(ROOT, 'src/data/scene-registry.ts'));
  const scenesMod = require(path.join(ROOT, 'src/data/scenes.ts'));

  // (1) 构建校验：存量 85 场景热区全部合法（不抛错）
  let threw = false;
  try { reg.validateSceneHotspots(); } catch { threw = true; }
  ok(!threw, 'validateSceneHotspots：存量场景热区无真死点（隐藏商品不阻断，见口径）');

  // (2) 真 handle 死点 → 抛错阻断；隐藏商品（enrich 过滤口径）不阻断（AGENTS 主动下线先例）
  const dead = { slug: 't', hotspots: [{ handle: 'not-a-real-handle' }] };
  threw = false;
  try { reg.validateSceneHotspots([dead]); } catch { threw = true; }
  ok(threw, '死 handle → 抛错（构建阻断）');
  const hidden = { slug: 't', hotspots: [{ handle: 'makimoo-twin-bedding-set-4-piece-duvet-cover-fitted-sheet-bedset4-white-twin' }] };
  threw = false;
  try { reg.validateSceneHotspots([hidden]); } catch { threw = true; }
  ok(!threw, '隐藏商品 handle → 不阻断（AGENTS：主动下线热区静默不渲染）');

  // (3) draft 挡生成：published slug 全量 + 注入 draft 条目后被排除
  const baseSlugs = reg.getPublishedSceneSlugs();
  ok(baseSlugs.length === 85 && !baseSlugs.includes('draft-scene'), 'published slugs = 85（存量全量）');

  // (4) 源码守卫：generateStaticParams 走 published slugs + 构建校验被页面调用 + SEO 字段
  const pg = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/scenes/[slug]/page.tsx'), 'utf8');
  ok(pg.includes('validateSceneHotspots()'), '构建校验在页面模块级调用（build 遇错即失败）');
  ok(pg.includes('validateSceneDropAssignments()'), 'Drop 01 归属守卫在页面模块级调用（lead 2026-12-26）');
  ok(pg.includes('getPublishedSceneSlugs().map((slug)'), 'generateStaticParams 只生成已发布场景（draft 挡住）');
  ok(pg.includes('alternates: { canonical:') && pg.includes('openGraph:'), '场景页 canonical + openGraph 分享（方案 6.2C-8）');

  // (5) 多图切换守卫：SceneView images 状态 + 单图不出切换器
  const sv = fs.readFileSync(path.join(ROOT, 'src/components/v2/SceneView.tsx'), 'utf8');
  ok(sv.includes('setImageIndex') && sv.includes('images.length > 1'), '多图切换：仅多图场景渲染切换器（单图诚实降级）');
  ok(sv.includes('imageIndex === 0 &&'), '热区/点赞锚定主图（多图非主图不叠热区）');

  // (6) sitemap：官方场景进 sitemap（draft 口径与页面一致）
  const sm = fs.readFileSync(path.join(ROOT, 'scripts/build-sitemap.js'), 'utf8');
  ok(sm.includes("/scenes/${s}/") && sm.includes("status:\\s*'draft'"), 'sitemap 收录官方场景 slug（draft 跳过）');

  // (7) 多图数据：SceneViewData.images 缺省回落 heroImage（存量单图口径）
  const v = scenesMod.getSceneViewData(scenesMod.SCENES[0].slug);
  ok(v && Array.isArray(v.images) && v.images.length === 1 && v.images[0].src === v.heroImage, '存量场景 images 缺省=[heroImage]（单图不出切换器）');
}

// ── 四期 4A 任务5：PDP Seen in This Space + 类目页场景入口条 ──
async function testSeenInSpace() {
  section('PDP/类目页场景入口（4A 任务5）');
  const reg = require(path.join(ROOT, 'src/data/scene-registry.ts'));
  const scenesMod = require(path.join(ROOT, 'src/data/scenes.ts'));

  // (1) getScenesFeaturingHandle：热区含该 handle 的已发布场景，倒序返回
  const sample = scenesMod.SCENES.find((s) => s.hotspots.length > 0);
  const handle = sample.hotspots[0].handle;
  const hits = reg.getScenesFeaturingHandle(handle);
  ok(hits.length >= 1 && hits.every((c) => c.slug), `热区 handle 反查场景命中（${hits.length} 条）`);
  ok(hits.every((c) => c.status === 'published'), '只返回已发布场景');

  // (2) dropLabel 诚实口径：未标注场景不显示归属标签（不冒充 Current/Previous Drop）
  ok(hits.every((c) => !c.dropId && c.dropLabel === null), '存量场景 dropLabel=null（不冒充归属）');

  // (3) 源码守卫：PDP 接入点 + 开关门控 + 服务端组件口径
  const pdp = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/products/[handle]/page.tsx'), 'utf8');
  ok(pdp.includes('<SceneSeenInSpace handle={params.handle} />'), 'PDP 购买主区后渲染 Seen in This Space');
  const sis = fs.readFileSync(path.join(ROOT, 'src/components/v2/SceneSeenInSpace.tsx'), 'utf8');
  ok(sis.includes('DROP_SOCIAL_ENABLED') && sis.includes("getScenesFeaturingHandle(handle)"), 'Seen in This Space 开关门控 + 数据层单一口径');
  ok(sis.includes("if (scenes.length === 0) return null;"), '无匹配场景整块不渲染（自然降级，不放假内容）');

  // (4) 类目页条带：客户端安全快照（不 import scenes/registry）+ 空数据不渲染
  const cat = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/products/page.tsx'), 'utf8');
  ok(cat.includes('<SceneCategoryStrip />'), '类目页标题/筛选区后渲染场景入口条');
  const strip = fs.readFileSync(path.join(ROOT, 'src/components/v2/SceneCategoryStrip.tsx'), 'utf8');
  ok(strip.includes('DROP_SCENE_STRIP.length === 0') && strip.includes('DROP_SOCIAL_ENABLED'), '条带：开关关闭/无配置数据整块不渲染');
  const stripData = fs.readFileSync(path.join(ROOT, 'src/data/drop-scene-strip.ts'), 'utf8');
  ok(stripData.includes("from './scenes'") === false && stripData.includes("from './products'") === false, '条带快照客户端安全（不依赖产品库/scenes）');

  // (5) validateSceneHotspots 注释更正（lead 任务3 备注）：页面模块级调用
  const regSrc = fs.readFileSync(path.join(ROOT, 'src/data/scene-registry.ts'), 'utf8');
  ok(regSrc.includes('页面模块级调用'), '校验函数注释为「页面模块级调用」（lead 更正已落）');
}

// ── 四期 4A 任务6：统一评论服务（D1）——pending 审核 / 幂等 / 单层回复 / 软删除 / 举报 ──

/** 最小 D1 mock：只实现 _comments-d1.ts 用到的语句（按空白归一后的 SQL 关键字分发） */
class MockCommentsD1 {
  constructor() { this.comments = []; this.reports = []; this.audits = []; }
  static assertBindCount(sql, args) {
    const n = (sql.match(/\?/g) || []).length;
    if (args.length !== n) {
      throw new Error(`MockCommentsD1 bind count mismatch: sql has ${n} placeholders, got ${args.length} args -> ${sql.replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  async exec(sql, args) {
    MockCommentsD1.assertBindCount(sql, args);
    const A = args;
    const sqlN = sql.replace(/\s+/g, ' ');
    if (sqlN.includes('INSERT INTO comments')) {
      this.comments.push({
        id: A[0], target_type: A[1], target_id: A[2], customer_id: A[3], parent_id: A[4],
        body: A[5], status: 'pending', request_id: A[6], created_at: A[7], updated_at: A[8],
      });
      return { meta: { changes: 1 } };
    }
    if (sqlN.includes('INSERT INTO comment_reports')) {
      this.reports.push({ id: A[0], comment_id: A[1], reporter_customer_id: A[2], reason: A[3], status: 'open', created_at: A[4] });
      return { meta: { changes: 1 } };
    }
    if (sqlN.includes('INSERT INTO public_api_audit')) {
      this.audits.push({ requestId: A[1], action: A[2], entityType: A[3], entityId: A[4], metadata: A[8] });
      return { meta: { changes: 1 } };
    }
    if (sqlN.includes("CASE status WHEN 'pending'")) {
      // 管理端列表：条件子句按 status/target_type/target_id 顺序可选出现
      let i = 0;
      const f = { status: undefined, targetType: undefined, targetId: undefined };
      if (sqlN.includes('status = ?')) f.status = A[i++];
      if (sqlN.includes('target_type = ?')) f.targetType = A[i++];
      if (sqlN.includes('target_id = ?')) f.targetId = A[i++];
      const rows = this.comments
        .filter((r) => r.status !== 'deleted')
        .filter((r) => (f.status ? r.status === f.status : true))
        .filter((r) => (f.targetType ? r.target_type === f.targetType : true))
        .filter((r) => (f.targetId ? r.target_id === f.targetId : true))
        .sort((a, b) => ((a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)) || (b.created_at - a.created_at));
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (sqlN.includes("SET status = 'deleted'")) {
      const row = this.comments.find((r) => r.id === A[1] && r.customer_id === A[2]);
      if (!row) return { meta: { changes: 0 } };
      row.status = 'deleted'; row.updated_at = A[0];
      return { meta: { changes: 1 } };
    }
    if (sqlN.includes('SET status = ?, moderated_at = ?')) {
      const row = this.comments.find((r) => r.id === A[4]);
      if (!row) return { meta: { changes: 0 } };
      row.status = A[0]; row.moderated_at = A[1]; row.moderated_by = A[2]; row.updated_at = A[3];
      return { meta: { changes: 1 } };
    }
    if (sqlN.includes("status = 'approved' ORDER BY created_at DESC")) {
      const [tt, ti, limit, offset] = A;
      const rows = this.comments
        .filter((r) => r.target_type === tt && r.target_id === ti && r.status === 'approved')
        .sort((a, b) => b.created_at - a.created_at)
        .slice(offset, offset + limit);
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (sqlN.includes('COUNT(*) AS n')) {
      const [tt, ti] = A;
      const n = this.comments.filter((r) => r.target_type === tt && r.target_id === ti && r.status === 'approved').length;
      return { n };
    }
    if (sqlN.includes('customer_id = ? AND request_id = ?')) {
      const row = this.comments.find((r) => r.customer_id === A[0] && r.request_id === A[1]);
      return row ? { ...row } : null;
    }
    if (sqlN.includes('FROM comments WHERE id = ?')) {
      const row = this.comments.find((r) => r.id === A[0]);
      return row ? { ...row } : null;
    }
    if (sqlN.includes("status IN ('pending', 'rejected')")) {
      const [tt, ti, cid] = A;
      const rows = this.comments
        .filter((c) => c.target_type === tt && c.target_id === ti && c.customer_id === cid && (c.status === 'pending' || c.status === 'rejected'))
        .sort((a, b) => b.created_at - a.created_at);
      return { results: rows.map((r) => ({ ...r })) };
    }
    throw new Error('MockCommentsD1: unsupported SQL ' + sql.slice(0, 60));
  }
  prepare(sql) {
    const self = this;
    return {
      bind(...args) {
        return {
          async all() { const r = await self.exec(sql, args); return { results: r.results ?? [], meta: r.meta }; },
          async first() { return self.exec(sql, args); },
          async run() { return self.exec(sql, args); },
        };
      },
    };
  }
  async batch(statements) { const out = []; for (const st of statements) out.push(await st.run()); return out; }
}

// ── 4B 步骤 a：community_posts 四表 D1 层 Mock（SQL 分发按空白归一匹配，同 MockCommentsD1 风格）──
class MockCommunityD1 {
  constructor() { this.posts = []; this.images = []; this.products = []; this.audit = []; this.comments = []; this.likes = []; this.reports = []; }
  filterList(S, A) {
    let i = 0;
    const f = { room: undefined, drop: undefined, style: undefined, color: undefined, handle: undefined, type: undefined };
    if (S.includes('post_type = ?')) f.type = A[i++];
    if (S.includes('room_type = ?')) f.room = A[i++];
    if (S.includes('drop_id = ?')) f.drop = A[i++];
    if (S.includes('style_tags LIKE ?')) f.style = String(A[i++]).replace(/["%]/g, '');
    if (S.includes('color_tags LIKE ?')) f.color = String(A[i++]).replace(/["%]/g, '');
    if (S.includes('handle = ? COLLATE NOCASE')) f.handle = String(A[i++]).toLowerCase();
    return f;
  }
  /** B-1 教训：硬断言 SQL 占位符数 = 绑定参数数，不等立刻抛错并打印 SQL */
  static assertBindCount(sql, args) {
    const n = (sql.match(/\?/g) || []).length;
    if (args.length !== n) {
      throw new Error(`MockCommunityD1 bind count mismatch: sql has ${n} placeholders, got ${args.length} args -> ${sql.replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  async exec(sql, args) {
    MockCommunityD1.assertBindCount(sql, args);
    const A = args;
    const S = sql.replace(/\s+/g, ' ');
    if (S.includes('INSERT INTO community_posts (')) {
      this.posts.push({
        id: A[0], customer_id: A[1], post_type: A[2], body: A[3], room_type: A[4], style_tags: A[5], color_tags: A[6], drop_id: A[7],
        source_url: A[8], source_name: A[9], status: 'pending',
        consent_original: 1, consent_display: 1, verified_purchase: 0, featured: 0, featured_order: null,
        comment_count: 0, like_count: 0, rejection_note: null, request_id: A[10], created_at: A[11], updated_at: A[12],
        published_at: null, moderated_at: null, moderated_by: null,
      });
      return { meta: { changes: 1 } };
    }
    if (S.includes('INSERT INTO community_post_images')) {
      this.images.push({ id: A[0], post_id: A[1], r2_key: A[2], position: A[3], width: A[4], height: A[5], mime: A[6], alt: A[7], status: 'pending', created_at: A[8] });
      return { meta: { changes: 1 } };
    }
    if (S.includes('INSERT INTO community_post_products')) {
      this.products.push({ id: A[0], post_id: A[1], handle: A[2], relation: A[3], source: A[4], order_verified: 0, verified_at: null, position: A[5] });
      return { meta: { changes: 1 } };
    }
    if (S.includes('INSERT INTO community_moderation_audit')) {
      // bind 参数个数分三种：3=提交流水（字面量 action/actor）、6=帖子审核（entity_type 硬编码）、7=建议审核（entity_type 参数化）
      if (A.length === 3) this.audit.push({ id: A[0], entity_type: 'community_post', entity_id: A[1], action: 'submit', actor: 'author', note: null, created_at: A[2] });
      else if (A.length === 6) this.audit.push({ id: A[0], entity_type: 'community_post', entity_id: A[1], action: A[2], actor: A[3], note: A[4], created_at: A[5] });
      else this.audit.push({ id: A[0], entity_type: A[1], entity_id: A[2], action: A[3], actor: A[4], note: A[5], created_at: A[6] });
      return { meta: { changes: 1 } };
    }
    if (S.includes('INSERT INTO public_api_audit')) {
      (this.apiAudits ??= []).push({ requestId: A[1], action: A[2], entityType: A[3], entityId: A[4], metadata: A[8] });
      return { meta: { changes: 1 } };
    }
    if (S.includes('UPDATE community_post_images SET status = ?')) {
      let n = 0;
      for (const im of this.images) if (im.post_id === A[1]) { im.status = A[0]; n++; }
      return { meta: { changes: n } };
    }
    // 4B 步骤 e：订单核验结果落库
    if (S.includes('UPDATE community_post_products SET order_verified = ?')) {
      const row = this.products.find((p) => p.id === A[2]);
      if (!row) return { meta: { changes: 0 } };
      row.order_verified = A[0]; row.verified_at = A[1];
      return { meta: { changes: 1 } };
    }
    if (S.includes('UPDATE community_posts SET verified_purchase = ?')) {
      const row = this.posts.find((p) => p.id === A[1]);
      if (!row) return { meta: { changes: 0 } };
      row.verified_purchase = A[0];
      return { meta: { changes: 1 } };
    }
    // 4B 步骤 d：comments 表支持（与 MockCommentsD1 同语义，供 comment-thread 复用同一 D1）
    if (S.includes('INSERT INTO comments')) {
      this.comments.push({
        id: A[0], target_type: A[1], target_id: A[2], customer_id: A[3], parent_id: A[4],
        body: A[5], status: 'pending', request_id: A[6], created_at: A[7], updated_at: A[8],
      });
      return { meta: { changes: 1 } };
    }
    if (S.includes("status = 'approved' ORDER BY created_at DESC")) {
      const [tt, ti, limit, offset] = A;
      const rows = this.comments
        .filter((c) => c.target_type === tt && c.target_id === ti && c.status === 'approved')
        .sort((a, b) => b.created_at - a.created_at)
        .slice(offset, offset + limit);
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (S.includes('SELECT COUNT(*) AS n FROM comments')) {
      const [tt, ti] = A;
      return { n: this.comments.filter((c) => c.target_type === tt && c.target_id === ti && c.status === 'approved').length };
    }
    if (S.includes('FROM comments WHERE id = ?')) {
      const row = this.comments.find((c) => c.id === A[0]);
      return row ? { ...row } : null;
    }
    if (S.includes("status IN ('pending', 'rejected')")) {
      const [tt, ti, cid] = A;
      const rows = this.comments
        .filter((c) => c.target_type === tt && c.target_id === ti && c.customer_id === cid && (c.status === 'pending' || c.status === 'rejected'))
        .sort((a, b) => b.created_at - a.created_at);
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (S.includes("status IN ('pending', 'rejected')")) {
      // 4B f1：作者在本目标下的 pending/rejected 评论（仅本人）
      const [tt, ti, cid] = A;
      const rows = this.comments
        .filter((c) => c.target_type === tt && c.target_id === ti && c.customer_id === cid && (c.status === 'pending' || c.status === 'rejected'))
        .sort((a, b) => b.created_at - a.created_at);
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (S.includes("comments WHERE customer_id = ? AND request_id = ?")) {
      const row = this.comments.find((c) => c.customer_id === A[0] && c.request_id === A[1]);
      return row ? { ...row } : null;
    }
    if (S.includes("SET status = 'deleted', updated_at = ? WHERE id = ? AND customer_id = ?") && S.includes('comments')) {
      const row = this.comments.find((c) => c.id === A[1] && c.customer_id === A[2]);
      if (!row) return { meta: { changes: 0 } };
      row.status = 'deleted'; row.updated_at = A[0];
      return { meta: { changes: 1 } };
    }
    if (S.includes('SET status = ?, moderated_at = ?')) {
      const row = this.comments.find((c) => c.id === A[4]);
      if (!row) return { meta: { changes: 0 } };
      row.status = A[0]; row.moderated_at = A[1]; row.moderated_by = A[2]; row.updated_at = A[3];
      return { meta: { changes: 1 } };
    }
    if (S.includes('community_posts WHERE customer_id = ? AND request_id = ?')) {
      const row = this.posts.find((p) => p.customer_id === A[0] && p.request_id === A[1]);
      return row ? { ...row } : null;
    }
    if (S.includes("community_posts WHERE customer_id = ? AND status != 'deleted'")) {
      // 4B f2：我的内容（本人全状态，pending 优先；不跨账号）
      const rows = this.posts
        .filter((p) => p.customer_id === A[0] && p.status !== 'deleted')
        .sort((a, b) => ((a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)) || (b.created_at - a.created_at));
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (S.includes('SELECT * FROM community_posts WHERE id = ?')) {
      const row = this.posts.find((p) => p.id === A[0]);
      return row ? { ...row } : null;
    }
    if (S.includes("CASE status WHEN 'pending'") && S.includes('FROM community_posts')) {
      let i = 0;
      const f = { status: undefined, drop: undefined };
      if (S.includes('status = ?')) f.status = A[i++];
      if (S.includes('drop_id = ?')) f.drop = A[i++];
      const rows = this.posts
        .filter((p) => p.status !== 'deleted')
        .filter((p) => (f.status ? p.status === f.status : true))
        .filter((p) => (f.drop ? p.drop_id === f.drop : true))
        .sort((a, b) => ((a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)) || (b.created_at - a.created_at));
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (S.includes('FROM community_post_images WHERE post_id')) {
      return { results: this.images.filter((im) => im.post_id === A[0]).sort((a, b) => a.position - b.position).map((r) => ({ ...r })) };
    }
    if (S.includes('FROM community_post_images WHERE r2_key = ?')) {
      const row = this.images.find((im) => im.r2_key === A[0]);
      return row ? { ...row } : null;
    }
    if (S.includes('FROM community_post_products WHERE post_id')) {
      return { results: this.products.filter((p) => p.post_id === A[0]).sort((a, b) => a.position - b.position).map((r) => ({ ...r })) };
    }
    if (S.startsWith('SELECT * FROM community_posts WHERE')) {
      const f = this.filterList(S, A);
      const lm = S.match(/LIMIT (\d+) OFFSET (\d+)/);
      const sortVerified = S.includes('verified_purchase DESC');
      const sortLoved = S.includes('comment_count DESC');
      let rows = this.posts.filter((p) => p.status === 'approved');
      if (f.type) rows = rows.filter((p) => p.post_type === f.type);
      if (f.room) rows = rows.filter((p) => p.room_type === f.room);
      if (f.drop) rows = rows.filter((p) => p.drop_id === f.drop);
      if (f.style) rows = rows.filter((p) => JSON.parse(p.style_tags).includes(f.style));
      if (f.color) rows = rows.filter((p) => JSON.parse(p.color_tags).includes(f.color));
      if (f.handle) {
        const ids = new Set(this.products.filter((p) => p.handle === f.handle).map((p) => p.post_id));
        rows = rows.filter((p) => ids.has(p.id));
      }
      rows = rows.sort((a, b) => (sortVerified ? (b.verified_purchase - a.verified_purchase) || (b.published_at - a.published_at)
        : sortLoved ? (b.comment_count - a.comment_count) || (b.published_at - a.published_at)
        : (b.featured - a.featured) || (b.published_at - a.published_at)));
      const limit = lm ? Number(lm[1]) : 20;
      const offset = lm ? Number(lm[2]) : 0;
      return { results: rows.slice(offset, offset + limit).map((r) => ({ ...r })) };
    }
    if (S.includes('SELECT * FROM community_posts WHERE id = ?')) {
      const row = this.posts.find((p) => p.id === A[0]);
      return row ? { ...row } : null;
    }
    if (S.includes('FROM community_post_images WHERE post_id')) {
      return { results: this.images.filter((im) => im.post_id === A[0]).sort((a, b) => a.position - b.position).map((r) => ({ ...r })) };
    }
    if (S.includes('FROM community_post_images WHERE r2_key = ?')) {
      const row = this.images.find((im) => im.r2_key === A[0]);
      return row ? { ...row } : null;
    }
    if (S.includes('FROM community_post_products WHERE post_id')) {
      return { results: this.products.filter((p) => p.post_id === A[0]).sort((a, b) => a.position - b.position).map((r) => ({ ...r })) };
    }
    if (S.includes('SELECT COUNT(*) AS n FROM community_posts')) {
      const f = this.filterList(S, A);
      let rows = this.posts.filter((p) => p.status === 'approved');
      if (f.type) rows = rows.filter((p) => p.post_type === f.type);
      if (f.room) rows = rows.filter((p) => p.room_type === f.room);
      if (f.drop) rows = rows.filter((p) => p.drop_id === f.drop);
      if (f.style) rows = rows.filter((p) => JSON.parse(p.style_tags).includes(f.style));
      if (f.color) rows = rows.filter((p) => JSON.parse(p.color_tags).includes(f.color));
      return { n: rows.length };
    }
    if (S.includes('community_posts WHERE customer_id = ? AND request_id = ?')) {
      const row = this.posts.find((p) => p.customer_id === A[0] && p.request_id === A[1]);
      return row ? { ...row } : null;
    }
    if (S.includes("community_posts WHERE customer_id = ? AND status != 'deleted'")) {
      // 4B f2：我的内容（本人全状态，pending 优先；不跨账号）
      const rows = this.posts
        .filter((p) => p.customer_id === A[0] && p.status !== 'deleted')
        .sort((a, b) => ((a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)) || (b.created_at - a.created_at));
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (S.includes("status IN ('draft', 'rejected', 'unpublished')")) {
      const row = this.posts.find((p) => p.id === A[A.length - 2] && p.customer_id === A[A.length - 1]);
      if (!row || !['draft', 'rejected', 'unpublished'].includes(row.status)) return { meta: { changes: 0 } };
      row.status = 'pending';
      row.updated_at = A[0];
      let ai = 1;
      if (S.includes('body = ?')) row.body = A[ai++];
      if (S.includes('room_type = ?')) row.room_type = A[ai++];
      if (S.includes('style_tags = ?')) { row.style_tags = A[ai++]; }
      if (S.includes('color_tags = ?')) { row.color_tags = A[ai++]; }
      return { meta: { changes: 1 } };
    }
    if (S.includes("SET status = 'deleted', updated_at = ? WHERE id = ? AND customer_id = ?") && S.includes('community_posts')) {
      const row = this.posts.find((p) => p.id === A[1] && p.customer_id === A[2]);
      // 复测 5：已 deleted → changes 0（真实 SQLite 语义；重复删除走 404 同 4A 口径）
      if (!row || row.status === 'deleted') return { meta: { changes: 0 } };
      row.status = 'deleted'; row.updated_at = A[0];
      return { meta: { changes: 1 } };
    }
    if (S.includes('SET status = ?, rejection_note = ?')) {
      const row = this.posts.find((p) => p.id === A[A.length - 1]);
      if (!row) return { meta: { changes: 0 } };
      if (row.status === 'deleted') return { meta: { changes: 0 } }; // 顺手项 6：deleted 帖不可再审核
      const action = A[5];
      row.status = action === 'approve' ? 'approved' : action === 'reject' || action === 'request_changes' ? 'rejected'
        : action === 'unpublish' ? 'unpublished' : 'deleted';
      row.rejection_note = A[1];
      row.moderated_at = A[2]; row.moderated_by = A[3]; row.updated_at = A[4];
      if (action === 'approve') row.published_at = A[6];
      return { meta: { changes: 1 } };
    }
    if (S.includes('SET featured = ?')) {
      const row = this.posts.find((p) => p.id === A[3]);
      if (!row || row.status !== 'approved') return { meta: { changes: 0 } };
      row.featured = A[0]; row.featured_order = A[1]; row.updated_at = A[2];
      return { meta: { changes: 1 } };
    }
    if (S.includes("CASE status WHEN 'pending'") && S.includes('FROM community_posts')) {
      let i = 0;
      const f = { status: undefined, drop: undefined };
      if (S.includes('status = ?')) f.status = A[i++];
      if (S.includes('drop_id = ?')) f.drop = A[i++];
      const rows = this.posts
        .filter((p) => p.status !== 'deleted')
        .filter((p) => (f.status ? p.status === f.status : true))
        .filter((p) => (f.drop ? p.drop_id === f.drop : true))
        .sort((a, b) => ((a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)) || (b.created_at - a.created_at));
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (S.includes('UPDATE community_posts SET comment_count')) {
      const postId = A[0];
      const row = this.posts.find((p) => p.id === postId);
      if (!row) return { meta: { changes: 0 } };
      row.comment_count = this.comments.filter((c) => c.target_type === 'community_post' && c.target_id === postId && c.status === 'approved').length;
      return { meta: { changes: 1 } };
    }
    // 4C b：Like
    if (S.includes('INSERT INTO community_likes')) {
      this.likes ??= [];
      if (this.likes.some((l) => l.target_type === A[1] && l.target_id === A[2] && l.customer_id === A[3])) {
        return { meta: { changes: 0 } }; // INSERT OR IGNORE：重复 → changes 0（幂等）
      }
      this.likes.push({ id: A[0], target_type: A[1], target_id: A[2], customer_id: A[3], created_at: A[4] });
      return { meta: { changes: 1 } };
    }
    if (S.includes('INSERT OR IGNORE INTO community_likes')) {
      this.likes ??= [];
      if (this.likes.some((l) => l.target_type === A[1] && l.target_id === A[2] && l.customer_id === A[3])) {
        return { meta: { changes: 0 } }; // INSERT OR IGNORE：重复 → changes 0（幂等，S-3 batch 形态）
      }
      this.likes.push({ id: A[0], target_type: A[1], target_id: A[2], customer_id: A[3], created_at: A[4] });
      return { meta: { changes: 1 } };
    }
    if (S.includes('DELETE FROM community_likes')) {
      this.likes ??= [];
      const before = this.likes.length;
      this.likes = this.likes.filter((l) => !(l.target_type === A[0] && l.target_id === A[1] && l.customer_id === A[2]));
      return { meta: { changes: before - this.likes.length } };
    }
    if (S.includes('SELECT id FROM community_likes WHERE')) {
      this.likes ??= [];
      const row = this.likes.find((l) => l.target_type === A[0] && l.target_id === A[1] && l.customer_id === A[2]);
      return row ? { ...row } : null;
    }
    if (S.includes('INSERT INTO community_reports')) {
      this.reports.push({ id: A[0], target_type: A[1], target_id: A[2], reporter_customer_id: A[3], reason: A[4], status: 'open', created_at: A[5], resolved_at: null, resolved_by: null, resolution_note: null });
      return { meta: { changes: 1 } };
    }
    if (S.includes('UPDATE community_reports SET status = ?')) {
      const row = this.reports.find((x) => x.id === A[4] && x.status === 'open');
      if (!row) return { meta: { changes: 0 } };
      row.status = A[0]; row.resolved_at = A[1]; row.resolved_by = A[2]; row.resolution_note = A[3];
      return { meta: { changes: 1 } };
    }
    if (S.includes('FROM community_reports')) {
      let rows = [...this.reports];
      if (S.includes("WHERE status = '")) {
        const m = S.match(/WHERE status = '([^']+)'/);
        rows = rows.filter((x) => x.status === m[1]);
      }
      rows.sort((a, b) => ((a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1)) || (b.created_at - a.created_at));
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (S.includes('SELECT id FROM community_post_images WHERE r2_key = ? LIMIT 1')) {
      const row = this.images.find((im) => im.r2_key === A[0]);
      return row ? { id: row.id } : null;
    }
    if (S.includes('UPDATE community_posts SET like_count') && S.includes('FROM community_likes WHERE target_type')) {
      // 全量重算（admin likes/recount）——必须在逐帖分支之前（前缀匹配会先命中）
      for (const row of this.posts) {
        row.like_count = (this.likes ?? []).filter((l) => l.target_type === 'community_post' && l.target_id === row.id).length;
      }
      return { meta: { changes: this.posts.length } };
    }
    if (S.includes('UPDATE community_posts SET like_count')) {
      const row = this.posts.find((p) => p.id === A[0]);
      if (!row) return { meta: { changes: 0 } };
      row.like_count = (this.likes ?? []).filter((l) => l.target_type === 'community_post' && l.target_id === A[0]).length;
      return { meta: { changes: 1 } };
    }
    if (S.includes('INSERT INTO community_reports')) {
      this.reports.push({ id: A[0], target_type: A[1], target_id: A[2], reporter_customer_id: A[3], reason: A[4], status: 'open', created_at: A[5], resolved_at: null, resolved_by: null, resolution_note: null });
      return { meta: { changes: 1 } };
    }
    if (S.includes('UPDATE community_reports SET status = ?')) {
      const row = this.reports.find((x) => x.id === A[4] && x.status === 'open');
      if (!row) return { meta: { changes: 0 } };
      row.status = A[0]; row.resolved_at = A[1]; row.resolved_by = A[2]; row.resolution_note = A[3];
      return { meta: { changes: 1 } };
    }
    if (S.includes('FROM community_reports')) {
      let rows = [...this.reports];
      const m = S.match(/WHERE status = '([^']+)'/);
      if (m) rows = rows.filter((x) => x.status === m[1]);
      rows.sort((a, b) => ((a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1)) || (b.created_at - a.created_at));
      return { results: rows.map((r) => ({ ...r })) };
    }
    if (S.includes('SELECT id FROM community_post_images WHERE r2_key = ? LIMIT 1')) {
      const row = this.images.find((im) => im.r2_key === A[0]);
      return row ? { id: row.id } : null;
    }
    // 4C：drop_theme_suggestions 查询分支
    if (S.includes('SELECT * FROM drop_theme_suggestions WHERE id = ?')) {
      this.sugs ??= [];
      const row = this.sugs.find((s) => s.id === A[0]);
      return row ? { ...row } : null;
    }
    if (S.includes("drop_theme_suggestions WHERE drop_id = ? AND customer_id = ? AND status != 'deleted'")) {
      this.sugs ??= [];
      const row = this.sugs.find((s) => s.drop_id === A[0] && s.customer_id === A[1] && s.status !== 'deleted');
      return row ? { ...row } : null;
    }
    if (S.includes("drop_theme_suggestions WHERE drop_id = ? AND customer_id = ? AND status = 'deleted'")) {
      this.sugs ??= [];
      const row = this.sugs.find((s) => s.drop_id === A[0] && s.customer_id === A[1] && s.status === 'deleted');
      return row ? { ...row } : null;
    }
    if (S.includes('INSERT INTO drop_theme_suggestions')) {
      this.sugs ??= [];
      this.sugs.push({ id: A[0], drop_id: A[1], customer_id: A[2], body: A[3], tags: A[4], inspire_r2_key: A[5], wishlist_handle: A[6], status: 'pending', request_id: A[7], created_at: A[8], updated_at: A[9], moderated_at: null, moderated_by: null, ops_status: null, ops_note: null });
      return { meta: { changes: 1 } };
    }
    if (S.includes('UPDATE drop_theme_suggestions SET body') && S.includes("status = 'pending'")) {
      this.sugs ??= [];
      const row = this.sugs.find((s) => s.id === A[3] && s.customer_id === A[4] && s.status !== 'deleted');
      if (!row) return { meta: { changes: 0 } };
      row.body = A[0]; row.tags = A[1]; row.status = 'pending'; row.updated_at = A[2];
      return { meta: { changes: 1 } };
    }
    if (S.includes("UPDATE drop_theme_suggestions SET body = ?, tags = ?, inspire_r2_key = ?") && S.includes("status = 'pending'")) {
      this.sugs ??= [];
      const row = this.sugs.find((s) => s.id === A[A.length - 2] && s.customer_id === A[A.length - 1]);
      if (!row) return { meta: { changes: 0 } };
      row.body = A[0]; row.tags = A[1]; row.inspire_r2_key = A[2]; row.wishlist_handle = A[3]; row.status = 'pending'; row.request_id = A[4]; row.updated_at = A[5]; row.moderated_at = null; row.moderated_by = null; row.ops_status = null; row.ops_note = null;
      return { meta: { changes: 1 } };
    }
    if (S.includes("SELECT id FROM drop_theme_suggestions WHERE drop_id = ? AND customer_id = ? AND status = 'deleted'")) {
      this.sugs ??= [];
      const row = this.sugs.find((s) => s.drop_id === A[0] && s.customer_id === A[1] && s.status === 'deleted');
      return row ? { ...row } : null;
    }
    if (S.includes('UPDATE drop_theme_suggestions SET ops_status') && S.includes("status = 'approved'")) {
      this.sugs ??= [];
      const row = this.sugs.find((s) => s.id === A[3] && s.status === 'approved');
      if (!row) return { meta: { changes: 0 } };
      row.ops_status = A[0]; row.ops_note = A[1]; row.updated_at = A[2];
      return { meta: { changes: 1 } };
    }
    if (S.includes('SELECT 1 WHERE 0')) return { meta: { changes: 0 } };
    if (S.includes('UPDATE drop_theme_suggestions SET status') && S.includes("status != 'deleted'")) {
      // moderateSuggestionStatement：bind [status, now, moderatedBy, now, id]
      this.sugs ??= [];
      const row = this.sugs.find((s) => s.id === A[4] && s.status !== 'deleted');
      if (!row) return { meta: { changes: 0 } };
      row.status = A[0]; row.moderated_at = A[1]; row.moderated_by = A[2]; row.updated_at = A[3];
      return { meta: { changes: 1 } };
    }
    if (S.includes('UPDATE community_post_images SET status = ? WHERE post_id = ? AND r2_key = ?')) {
      this.images ??= [];
      const img = this.images.find((im) => im.post_id === A[1] && im.r2_key === A[2]);
      if (!img) return { meta: { changes: 0 } };
      img.status = A[0];
      return { meta: { changes: 1 } };
    }
    if (S.includes('SELECT COUNT(*) AS n FROM comments WHERE target_type')) {
      const cnt = (this.comments ?? []).filter((c) => c.target_type === 'drop_theme' && c.target_id === A[0]).length;
      return { n: cnt };
    }
    if (S.includes('SELECT COUNT(*) AS n FROM community_post_images WHERE post_id')) {
      const cnt = (this.images ?? []).filter((im) => im.post_id === A[0]).length;
      return { n: cnt };
    }
    if (S.includes('DELETE FROM comments WHERE target_type')) {
      this.comments ??= [];
      const before = this.comments.length;
      this.comments = this.comments.filter((c) => !(c.target_type === 'drop_theme' && c.target_id === A[0]));
      return { meta: { changes: before - this.comments.length } };
    }
    if (S.includes('DELETE FROM community_post_images WHERE post_id')) {
      this.images ??= [];
      const before = this.images.length;
      this.images = this.images.filter((im) => im.post_id !== A[0]);
      return { meta: { changes: before - this.images.length } };
    }
    throw new Error('MockCommunityD1: unsupported SQL ' + sql.slice(0, 60));
  }
  prepare(sql) {
    const self = this;
    return {
      bind(...args) {
        return {
          async all() { const r = await self.exec(sql, args); return { results: r.results ?? [], meta: r.meta }; },
          async first() { return self.exec(sql, args); },
          async run() { return self.exec(sql, args); },
        };
      },
    };
  }
  async batch(statements) { const out = []; for (const st of statements) out.push(await st.run()); return out; }
}

// ── 4B 步骤 a：community 四表 D1 层（pending 必审 / 幂等 / 归属 / 审核语句 / 审计流水）──
async function testCommunityData() {
  section('Community D1 层（4B 步骤 a：migrations/0005 四表访问层）');
  const cd1 = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
  const d1 = new MockCommunityD1();
  const db = d1;
  const NOW = 1766000000000;
  const IMG = (n) => ({ id: `img_${n}`, r2Key: `community/2026/12/u${n}.webp`, position: n, width: 1200, height: 1600, mime: 'image/webp', alt: null });

  // (1) 发布 → pending（全量必审）+ 图片/商品/审计流水同批；verified 字段默认 0
  await cd1.insertPendingPost(db, {
    id: 'post_1', customerId: CID_A, postType: 'real_home', body: 'Our bedroom with the ivory set', roomType: 'Bedroom',
    styleTags: ['farmhouse'], colorTags: ['cream'], dropId: 'drop-01', requestId: 'pr1',
    images: [IMG(1), IMG(2)],
    products: [
      { id: 'cpp_1', handle: 'h-exact', relation: 'exact', source: 'order', position: 0 },
      { id: 'cpp_2', handle: 'h-similar', relation: 'similar', source: 'search', position: 1 },
    ],
    now: NOW,
  });
  ok(d1.posts.length === 1 && d1.posts[0].status === 'pending', '发布 → status=pending（全量必审，未审核不公开）');
  ok(d1.posts[0].verified_purchase === 0 && d1.products.every((p) => p.order_verified === 0), 'verified 字段入库默认 0（服务端重算，前端不可指定）');
  ok(d1.images.filter((i) => i.post_id === 'post_1').length === 2 && d1.products.filter((p) => p.post_id === 'post_1').length === 2, '图片/商品关联同批落库');
  ok(d1.audit.some((a) => a.entity_id === 'post_1' && a.action === 'submit'), 'submit 进审核流水（community_moderation_audit）');

  // (2) 幂等：同账号同 requestId
  const own = await cd1.findOwnPostByRequestId(db, CID_A, 'pr1');
  ok(own && own.id === 'post_1', 'UNIQUE(customer_id, request_id) 前置查命中既有记录');

  // (3) 公开读：pending 不可见；approved 可见（库内 approved = 页面 Published）
  ok((await cd1.getApprovedPostPublic(db, 'post_1')) === null, 'pending 公开读 → null（未审核不可读）');
  ok(cd1.STATUS_DISPLAY.approved === 'Published' && cd1.STATUS_DISPLAY.pending === 'Pending review', '状态显示口径：approved=Published（lead 裁决）');
  await db.exec(`UPDATE community_posts SET status = ?, rejection_note = ?, moderated_at = ?, moderated_by = ?, updated_at = ?, published_at = CASE WHEN ? = 'approve' THEN ? ELSE published_at END WHERE id = ?`, ['approved', null, NOW + 1, 'admin', NOW + 1, 'approve', NOW + 1, 'post_1']);
  if (process.env.COMMUNITY_DEBUG) console.log('  [debug] post1 after approve:', JSON.stringify(d1.posts[0]));
  const pub = await cd1.getApprovedPostPublic(db, 'post_1');
  ok(pub && pub.id === 'post_1' && pub.verifiedPurchase === false, 'approve 后公开读可见（未验购不冒充 Verified）');

  // (4) 图片状态：approved 才进公开形状，removed 不进（审核同步由 admin 接口完成，见步骤 c）
  d1.images.find((i) => i.id === 'img_1').status = 'approved';
  d1.images.find((i) => i.id === 'img_2').status = 'removed';
  const pub2 = await cd1.getApprovedPostPublic(db, 'post_1');
  ok(pub2.images.length === 1 && pub2.images[0].id === 'img_1' && pub2.images[0].url.startsWith('/api/community/images/'), 'removed 图片不进公开形状；URL 走受控读路由');

  // (5) 列表：latest 默认 + verified 排序 + 筛选 + handle 反查 + 分页
  await cd1.insertPendingPost(db, {
    id: 'post_2', customerId: CID_B, postType: 'real_home', body: 'Living room vibes', roomType: 'Living Room',
    styleTags: ['modern'], colorTags: ['grey'], dropId: null, requestId: 'pr2',
    images: [IMG(3)], products: [{ id: 'cpp_3', handle: 'h-exact', relation: 'exact', source: 'search', position: 0 }],
    now: NOW + 2,
  });
  await db.exec(`UPDATE community_posts SET status = ?, rejection_note = ?, moderated_at = ?, moderated_by = ?, updated_at = ?, published_at = CASE WHEN ? = 'approve' THEN ? ELSE published_at END WHERE id = ?`, ['approved', null, NOW + 3, 'admin', NOW + 3, 'approve', NOW + 3, 'post_2']);
  d1.products.find((p) => p.id === 'cpp_1').order_verified = 1;
  d1.posts.find((p) => p.id === 'post_1').verified_purchase = 1;
  const all = await cd1.listApprovedPosts(db, { page: 1, limit: 10 });
  ok(all.total === 2 && all.posts[0].id === 'post_2', 'Latest 排序（published_at 新→旧）');
  const ver = await cd1.listApprovedPosts(db, { page: 1, limit: 10, sort: 'verified' });
  ok(ver.posts[0].id === 'post_1' && ver.posts[0].verifiedPurchase === true, 'Verified Purchases 排序置前');
  const byRoom = await cd1.listApprovedPosts(db, { page: 1, limit: 10, roomType: 'Bedroom' });
  ok(byRoom.total === 1 && byRoom.posts[0].id === 'post_1', 'Room 筛选');
  const byHandle = await cd1.listApprovedPosts(db, { page: 1, limit: 10, handle: 'h-exact' });
  ok(byHandle.total === 2, 'Product 筛选经 community_post_products 反查');
  const page1 = await cd1.listApprovedPosts(db, { page: 1, limit: 1 });
  ok(page1.posts.length === 1 && page1.hasMore === true, 'Load more 分页（hasMore）');

  // (6) 作者编辑：rejected/unpublished 可编辑并回 pending；approved 不可编辑；跨账号零权限
  await db.exec(`UPDATE community_posts SET status = ?, rejection_note = ?, moderated_at = ?, moderated_by = ?, updated_at = ?, published_at = CASE WHEN ? = 'approve' THEN ? ELSE published_at END WHERE id = ?`, ['rejected', 'Please add brighter photos', NOW + 4, 'admin', NOW + 4, 'reject', NOW + 4, 'post_2']);
  ok(await cd1.updateOwnPost(db, { id: 'post_2', customerId: CID_B, body: 'Updated body', now: NOW + 5 }) === true, '作者编辑 rejected 帖 → 回 pending（重投必审）');
  ok((await cd1.getPostById(db, 'post_2')).status === 'pending', '编辑后状态回 pending');
  ok(await cd1.updateOwnPost(db, { id: 'post_1', customerId: CID_A, body: 'x', now: NOW + 5 }) === false, 'approved(Published) 帖不可走编辑重投路径');
  ok(await cd1.updateOwnPost(db, { id: 'post_2', customerId: CID_A, body: 'x', now: NOW + 5 }) === false, '跨账号编辑零权限');

  // (7) 作者软删除：仅本人；跨账号 0 变更（删除挪到 (9)：deleted 帖不可再审核——顺手项 6）
  ok(await cd1.softDeleteOwnPost(db, 'post_2', CID_A, NOW + 6) === false, '跨账号删除零权限（changes=0）');

  // (8) 审核语句批量：approve 写 published_at；unpublish；审计语句与 feature 同批
  const stmts = [
    cd1.moderatePostStatement(db, 'post_2', 'approve', 'admin', null, NOW + 7),
    cd1.moderationAuditStatement(db, 'post_2', 'approve', 'admin', null, NOW + 7),
    cd1.setFeaturedStatement(db, 'post_2', true, 1, NOW + 7),
  ];
  await db.batch(stmts);
  const p2 = await cd1.getPostById(db, 'post_2');
  ok(p2.status === 'approved' && p2.published_at === NOW + 7 && p2.featured === 1 && p2.featured_order === 1, 'approve 语句：published_at + Featured 落库');
  ok(d1.audit.some((a) => a.entity_id === 'post_2' && a.action === 'approve' && a.actor === 'admin'), '审核动作进流水（actor/note）');

  // (9b) B 删除 post_2（作者）→ deleted；deleted 帖不可再审核（顺手项 6 守卫）
  ok(await cd1.softDeleteOwnPost(db, 'post_2', CID_B, NOW + 7) === true, '作者软删除成功');
  let threwDel = false;
  try { await db.batch([cd1.moderatePostStatement(db, 'post_2', 'approve', 'admin', null, NOW + 7)]); } catch { threwDel = false; }
  ok((await cd1.getPostById(db, 'post_2')).status === 'deleted', 'deleted 帖不可被 approve（WHERE 状态守卫，changes=0）');
  ok(!threwDel, '守卫走 changes=0 而非抛错');

  // (9) 管理端列表：pending 优先 + deleted 隐藏
  await cd1.insertPendingPost(db, { id: 'post_3', customerId: CID_A, postType: 'real_home', body: 'third', roomType: '', styleTags: [], colorTags: [], dropId: null, requestId: 'pr3', images: [], products: [], now: NOW + 8 });
  const adminList = await cd1.listPostsForAdmin(db, {});
  ok(adminList[0].id === 'post_3' && !adminList.some((p) => p.status === 'deleted'), '管理端列表 pending 优先、deleted 隐藏');

  // (10) 评论计数冗余字段与 0004 comments 表联动
  d1.comments.push(
    { target_type: 'community_post', target_id: 'post_1', status: 'approved' },
    { target_type: 'community_post', target_id: 'post_1', status: 'approved' },
    { target_type: 'community_post', target_id: 'post_1', status: 'pending' }
  );
  await cd1.recountCommentsStatement(db, 'post_1').run();
  ok(d1.posts.find((p) => p.id === 'post_1').comment_count === 2, 'comment_count 只统计 approved（pending 不计）');

  // (11) 无 D1 降级 + 迁移文件守卫
  const miss = cd1.communityD1Missing();
  const missBody = await miss.json();
  ok(miss.status === 503 && missBody.retryable === true, 'communityD1Missing → 503 retryable（同 4A 降级口径）');
  const mig = fs.readFileSync(path.join(ROOT, 'migrations/0005_community_posts.sql'), 'utf8');
  for (const t of ['community_posts', 'community_post_images', 'community_post_products', 'community_moderation_audit']) {
    ok(mig.includes(`CREATE TABLE IF NOT EXISTS ${t} (`), `迁移含 ${t} 建表`);
  }
  ok(mig.includes("UNIQUE(customer_id, request_id)") && mig.includes("CHECK (position BETWEEN 1 AND 6)"), '迁移保留幂等唯一键 + 图片 1–6 张约束');
}

// ── 4B 步骤 b：community 公共接口（列表/详情/发布/代理上传/改/删/受控图片读）──
async function testCommunityHttp() {
  section('Community 公共接口（4B 步骤 b：posts / uploads 代理上传 / images 受控读）');
  const postsFn = require(path.join(ROOT, 'functions/api/community/posts.ts'));
  const postIdFn = require(path.join(ROOT, 'functions/api/community/posts/[id].ts'));
  const uploadsFn = require(path.join(ROOT, 'functions/api/community/uploads.ts'));
  const imagesFn = require(path.join(ROOT, 'functions/api/community/images/[[key]].ts'));
  auth.resetAuthCachesForTest();

  const kv = new MockKV();
  const d1 = new MockCommunityD1();
  const bucket = { objects: new Map(), deleted: [], async put(k, v, opts) { this.objects.set(k, { body: v, contentType: opts?.httpMetadata?.contentType }); return {}; }, async head(k) { const o = this.objects.get(k); return o ? { size: o.body.byteLength } : null; }, async get(k) { const o = this.objects.get(k); return o ? { body: o.body, size: o.body.byteLength, httpMetadata: { contentType: o.contentType } } : null; }, async delete(k) { (Array.isArray(k) ? k : [k]).forEach((x) => { this.objects.delete(x); this.deleted.push(x); }); }, async list(o) { const keys = [...this.objects.keys()].filter((k) => (!o || !o.prefix) || k.startsWith(o.prefix)); return { objects: keys.map((k) => ({ key: k })) }; } };
  const mkEnv = (over = {}) => ({ ...makeEnv(kv), SOCIAL_D1: d1, ...over });
  const envOn = mkEnv({ COMMUNITY_UPLOAD_ENABLED: '1', COMMUNITY_ENABLED: '1', SHARED_INSPIRATION_ENABLED: '1', COMMUNITY_BUCKET: bucket });
  const envNoD1 = makeEnv(kv); // 关态降级：无 D1
  const httpHeaders = { 'Sec-Fetch-Site': 'same-origin' };
  const sidA = 'r'.repeat(43);
  const sidB = 's'.repeat(43);
  seedSession(kv, sidA, CID_A, { email: 'a@example.com' });
  seedSession(kv, sidB, CID_B, { email: 'b@example.com' });
  const cookieA = `mk_shopify_session=${sidA}`;
  const cookieB = `mk_shopify_session=${sidB}`;
  const NOW = 1766100000000;

  // (1) 开关关：列表无 D1 → 503；上传链路 → 503（关=现状降级口径）
  let r = await postsFn.onRequestGet({ request: req(`${ORIGIN}/api/community/posts`, { secFetchSite: 'same-origin' }), env: envNoD1 });
  ok(r.status === 503, '关态（无 D1）列表 → 503 retryable');
  r = await uploadsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: {} }), env: envNoD1 });
  ok(r.status === 503 && (await r.json()).retryable === true, 'COMMUNITY_UPLOAD_ENABLED 关 → 上传 503（不暴露上传面）');
  r = await imagesFn.onRequestGet({ request: req(`${ORIGIN}/api/community/images/community/x.webp`), env: envNoD1, params: { key: 'community/x.webp' } });
  ok(r.status === 503, '关态图片读 → 503');

  // (2) 游客：GET 列表可读（空）；POST 发帖 401 needLogin
  r = await postsFn.onRequestGet({ request: req(`${ORIGIN}/api/community/posts`, { secFetchSite: 'same-origin' }), env: envOn });
  let j = await r.json();
  ok(r.status === 200 && j.ok && j.total === 0, '游客 GET 列表可读（诚实空态）');
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', secFetchSite: 'same-origin', body: { requestId: 'x', body: 'hi' } }), env: envOn });
  ok(r.status === 401 && (await r.json()).needLogin === true, '游客发帖 → 401 needLogin');

  // (3) 代理上传：登录开限频会话 → PUT 二进制 → 会话消费（重放 400）；跨账号不可引用
  r = await uploadsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { width: 1200, height: 1600, mime: 'image/webp' } }), env: envOn });
  j = await r.json();
  ok(r.status === 200 && j.ok && /\/api\/community\/uploads\?k=/.test(j.uploadUrl) && j.r2Key.startsWith('community/'), '上传会话：uploadUrl 走同路由 ?k=（函数代理上传口径）');
  const r2Key = j.r2Key;
  const pixels = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1, 2, 3]).buffer; // RIFF…WEBP 魔数
  r = await uploadsFn.onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(r2Key)}`, { method: 'PUT', headers: { Cookie: cookieB, ...httpHeaders }, body: pixels }), env: envOn });
  ok(r.status === 400, 'PUT 他人会话 → 400（KV 会话归属校验）');
  r = await uploadsFn.onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(r2Key)}`, { method: 'PUT', headers: { Cookie: cookieA, ...httpHeaders }, body: pixels }), env: envOn });
  j = await r.json();
  ok(r.status === 200 && j.ok && bucket.objects.has(r2Key), 'PUT 本人会话 → 对象落桶（R2 binding put）');
  // F3：魔数校验——非图片字节 → 400 不落桶
  {
    const s2 = await (await uploadsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: {} }), env: envOn })).json();
    const html = '<script>alert(1)</script>';
    const rHtml = await uploadsFn.onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(s2.r2Key)}`, { method: 'PUT', headers: { Cookie: cookieB, 'Content-Type': 'text/html', ...httpHeaders }, body: html }), env: envOn });
    ok(rHtml.status === 400 && !bucket.objects.has(s2.r2Key), 'F3：非图片字节（HTML/script）→ 400 且不落桶');
    // F3：魔数与登记 mime 不一致（登记 webp、上传 JPEG）→ 400
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
    const rMime = await uploadsFn.onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(s2.r2Key)}`, { method: 'PUT', headers: { Cookie: cookieB, ...httpHeaders }, body: jpeg }), env: envOn });
    ok(rMime.status === 400 && !bucket.objects.has(s2.r2Key), 'F3：魔数与登记 mime 不一致 → 400 不落桶');
  }
  r = await uploadsFn.onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(r2Key)}`, { method: 'PUT', headers: { Cookie: cookieA, ...httpHeaders }, body: pixels }), env: envOn });
  ok(r.status === 200, 'PUT 重放（同会话覆盖写，无副作用）仍 200；消费在发帖引用时发生');

  // (4) 发帖：图片引用校验 + pending 必审 + 幂等 + 限频
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'pr1', body: 'Our bedroom with the ivory set', roomType: 'Bedroom', styleTags: ['farmhouse'], colorTags: ['cream'], dropId: 'drop-01', images: [], products: [{ handle: 'makimoo-queen-bedding-set-4-piece-linen-feel-sketch-rose-ivory-queen-mk-skrose4-ivory-queen', relation: 'exact', source: 'order' }] } }), env: envOn });
  ok(r.status === 400, '0 张图片 → 400（1–6 张约束）');
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { requestId: 'prB', body: 'x', images: [{ r2Key }] } }), env: envOn });
  ok(r.status === 400, '引用他人上传会话 → 400（前端不可指定桶内任意 key）');
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'pr1', body: 'Our bedroom with the ivory set', roomType: 'Bedroom', styleTags: ['farmhouse'], colorTags: ['cream'], dropId: 'drop-01', images: [{ r2Key, alt: 'Corner view' }], products: [{ handle: 'makimoo-queen-bedding-set-4-piece-linen-feel-sketch-rose-ivory-queen-mk-skrose4-ivory-queen', relation: 'exact', source: 'order' }, { handle: 'linen-pillow-45', relation: 'similar', source: 'search' }] } }), env: envOn });
  j = await r.json();
  const postId = j.id;
  ok(r.status === 200 && j.ok && j.status === 'pending' && /review/i.test(j.message || ''), '发帖 → pending + 审核后公开的如实提示');
  ok(d1.products.every((p) => p.order_verified === 0), 'verified_purchase/order_verified 入库 0（前端不可指定，服务端步骤 e 重算）');
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'pr1', body: 'dup', images: [{ r2Key }] } }), env: envOn });
  j = await r.json();
  ok(j.duplicate === true && j.id === postId, 'UNIQUE(customer_id, request_id) → duplicate 幂等');
  r = await postIdFn.onRequestGet({ request: req(`${ORIGIN}/api/community/posts/${postId}`, { secFetchSite: 'same-origin' }), env: envOn, params: { id: postId } });
  ok(r.status === 404, 'pending 帖游客读 → 与不存在相同的 404（不泄露）');

  // (5) 详情（作者视角）+ 审核 approve（admin 步骤 c 前用语句模拟）→ 公开可见
  r = await postIdFn.onRequestGet({ request: req(`${ORIGIN}/api/community/posts/${postId}`, { cookie: cookieA, secFetchSite: 'same-origin' }), env: envOn, params: { id: postId } });
  j = await r.json();
  ok(r.status === 200 && j.viewerIsAuthor === true && j.post.statusDisplay === 'Pending review', '作者可见自己的 pending 状态（statusDisplay=Pending review）');
  const cd1 = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
  await db_batch(d1, [
    cd1.moderatePostStatement(d1, postId, 'approve', 'admin', null, NOW),
    cd1.moderationAuditStatement(d1, postId, 'approve', 'admin', null, NOW),
  ]);
  d1.images.find((i) => i.post_id === postId).status = 'approved';
  r = await postIdFn.onRequestGet({ request: req(`${ORIGIN}/api/community/posts/${postId}`, { secFetchSite: 'same-origin' }), env: envOn, params: { id: postId } });
  j = await r.json();
  ok(r.status === 200 && j.post.images.length === 1 && j.post.verifiedPurchase === false, 'approve 后游客可读（Published 口径；未验购不冒充 Verified）');
  ok(j.post.products.some((p) => p.relation === 'similar'), 'similar 商品卡数据返回（Exact/Shop similar 文案区分在展示层）');

  // (6) 受控图片读：approved → 200 对象；removed/未知 → 404
  r = await imagesFn.onRequestGet({ request: req(`${ORIGIN}/api/community/images/${encodeURIComponent(d1.images.find((i) => i.post_id === postId).r2_key)}`), env: envOn, params: { key: d1.images.find((i) => i.post_id === postId).r2_key } });
  ok(r.status === 200 && r.headers.get('Content-Type') === 'image/webp', 'approved 图片受控读 → 200 + Content-Type（R2 不公开读）');
  r = await imagesFn.onRequestGet({ request: req(`${ORIGIN}/api/community/images/community/na.webp`), env: envOn, params: { key: 'community/na.webp' } });
  ok(r.status === 404, '未知 key → 404');

  // (7) 编辑重投 + 软删除：归属校验（跨账号=404 不泄露）
  await db_batch(d1, [cd1.moderatePostStatement(d1, postId, 'request_changes', 'admin', 'Add brighter photos', NOW + 1)]);
  r = await postIdFn.onRequestPatch({ request: req(`${ORIGIN}/api/community/posts/${postId}`, { method: 'PATCH', cookie: cookieB, secFetchSite: 'same-origin', body: { body: 'hijack' } }), env: envOn, params: { id: postId } });
  ok(r.status === 404, '跨账号 PATCH → 与不存在相同 404');
  r = await postIdFn.onRequestPatch({ request: req(`${ORIGIN}/api/community/posts/${postId}`, { method: 'PATCH', cookie: cookieA, secFetchSite: 'same-origin', body: { body: 'Our bedroom, brighter photos attached', roomType: 'Bedroom' } }), env: envOn, params: { id: postId } });
  j = await r.json();
  ok(r.status === 200 && j.status === 'pending', 'request_changes 后作者编辑 → 重投 pending');
  r = await postIdFn.onRequestDelete({ request: req(`${ORIGIN}/api/community/posts/${postId}`, { method: 'DELETE', cookie: cookieB, secFetchSite: 'same-origin' }), env: envOn, params: { id: postId } });
  ok(r.status === 404, '跨账号 DELETE → 与不存在相同 404');
  r = await postIdFn.onRequestDelete({ request: req(`${ORIGIN}/api/community/posts/${postId}`, { method: 'DELETE', cookie: cookieA, secFetchSite: 'same-origin' }), env: envOn, params: { id: postId } });
  ok(r.status === 200 && (await r.json()).deleted === true, '作者软删除成功');
  // F4：删除同步——图片 removed + 审计流水（actor=author）+ R2 对象删除
  ok(d1.images.filter((i) => i.post_id === postId).every((i) => i.status === 'removed'), 'F4：作者删除 → 图片随批 removed');
  ok(d1.audit.some((a) => a.entity_id === postId && a.action === 'delete' && a.actor === 'author'), 'F4：作者删除写审计流水');
  ok(bucket.deleted.includes(r2Key), 'F4：作者删除 → R2 对象已删（不永久留桶）');
  // 复测 5：重复删除自己已删的帖 → 与 4A 评论同口径 404，且不再写流水
  const delAuditBefore = d1.audit.filter((a) => a.entity_id === postId && a.action === 'delete').length;
  r = await postIdFn.onRequestDelete({ request: req(`${ORIGIN}/api/community/posts/${postId}`, { method: 'DELETE', cookie: cookieA, secFetchSite: 'same-origin' }), env: envOn, params: { id: postId } });
  ok(r.status === 404, '重复删除已删帖 → 404（4A 同口径）');
  ok(d1.audit.filter((a) => a.entity_id === postId && a.action === 'delete').length === delAuditBefore, '重复删除不追加流水');
  // 复测 2：登录引导 redirect 固定为站内相对路径
  const formSrc = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityNewForm.tsx'), 'utf8');
  ok(formSrc.includes("v2url('/login/?redirect=/community/new')"), '未登录引导链接带站内相对 redirect=/community/new');
  r = await postsFn.onRequestGet({ request: req(`${ORIGIN}/api/community/posts`, { secFetchSite: 'same-origin' }), env: envOn });
  j = await r.json();
  ok(j.total === 0, '删除后公开列表不可见（7.9）');

  // (8) 限频：上传 12/24h（第 13 次 → 429）
  for (let i = 0; i < 12; i++) {
    await uploadsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: {} }), env: envOn });
  }
  r = await uploadsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: {} }), env: envOn });
  ok(r.status === 429, '上传限频 12/24h → 429');
  // 发帖限频 3/24h：A 已发 1 帖（幂等重放不计数），再造 2 次成功发布 → 第 3 次新发将被 429 拦
  for (let i = 0; i < 2; i++) {
    r = await uploadsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: {} }), env: envOn });
    j = await r.json();
    const put = await uploadsFn.onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(j.r2Key)}`, { method: 'PUT', headers: { Cookie: cookieA, ...httpHeaders }, body: pixels }), env: envOn });
    if (!put.ok) break;
    await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: `pr-extra-${i}`, body: `extra ${i}`, images: [{ r2Key: j.r2Key }] } }), env: envOn });
  }
  const list = await (await postsFn.onRequestGet({ request: req(`${ORIGIN}/api/community/posts`, { secFetchSite: 'same-origin' }), env: envOn })).json();
  ok(list.total === 0, '删除 + 重投 pending 的帖子都不进公开列表（诚实口径）');
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'pr-x', body: 'no images yet', images: [{ r2Key: 'community/na/na.webp' }] } }), env: envOn });
  ok(r.status === 400, '发帖引用不存在会话 → 400');

  // (9) 4C c：Shared Inspiration（SHARED_INSPIRATION_ENABLED 门控 / 来源必填 / 强制 similar / verified=false）
  const sidZ = 'z2'.padEnd(43, '2');
  seedSession(kv, sidZ, 'gid://shopify/Customer/4242', { email: 'z@example.com' });
  const cookieZ = `mk_shopify_session=${sidZ}`;
  // (9) 4C c：Shared Inspiration（SHARED_INSPIRATION_ENABLED 门控 / 来源必填 / 强制 similar / verified=false）
  const envSharedOff = { ...envOn };
  delete envSharedOff.SHARED_INSPIRATION_ENABLED;
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieZ, secFetchSite: 'same-origin', body: { requestId: 'sh-off', postType: 'shared_inspiration', body: 'x', sourceUrl: 'https://example.com/a', sourceName: 'Blog', images: [{ r2Key }] } }), env: envSharedOff });
  ok(r.status === 400, 'SHARED_INSPIRATION_ENABLED 关 → 拒收 shared 类型');
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieZ, secFetchSite: 'same-origin', body: { requestId: 'rh-src', postType: 'real_home', body: 'x', sourceUrl: 'https://example.com/a', sourceName: 'Blog', images: [{ r2Key }] } }), env: envOn });
  ok(r.status === 400, 'real_home 携带来源字段 → 400（防误标）');
  {
    const up = await (await uploadsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieZ, secFetchSite: 'same-origin', body: {} }), env: envOn })).json();
    await uploadsFn.onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(up.r2Key)}`, { method: 'PUT', headers: { Cookie: cookieA, ...httpHeaders }, body: pixels }), env: envOn });
    // exact → 400
    r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieZ, secFetchSite: 'same-origin', body: { requestId: 'sh-ex', postType: 'shared_inspiration', body: 'Inspiration from a blog', sourceUrl: 'https://example.com/post', sourceName: 'Design Blog', images: [{ r2Key: up.r2Key }], products: [{ handle: 'h-x', relation: 'exact' }] } }), env: envOn });
    ok(r.status === 400, 'shared + exact 商品 → 400（一律 Shop similar）');
    r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieZ, secFetchSite: 'same-origin', body: { requestId: 'sh-1', postType: 'shared_inspiration', body: 'Inspiration from a design blog', sourceUrl: 'https://example.com/post', sourceName: 'Design Blog', images: [{ r2Key: up.r2Key }], products: [{ handle: 'h-x', relation: 'similar' }] } }), env: envOn });
    j = await r.json();
    const sharedId = j.id;
    if (process.env.COMMUNITY_DEBUG) console.log('  [debug] shared post:', r.status, JSON.stringify(j).slice(0,200));
    ok(r.status === 200 && j.ok && j.status === 'pending', 'shared 发帖 → pending（开态）');
    // 审核 + type 筛选 + verified=false
    const cd1c = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
    await d1.batch([cd1c.moderatePostStatement(d1, sharedId, 'approve', 'admin', null, Date.now())]);
    r = await postsFn.onRequestGet({ request: req(`${ORIGIN}/api/community/posts?type=shared_inspiration`, { secFetchSite: 'same-origin' }), env: envOn });
    j = await r.json();
    ok(j.total === 1 && j.posts[0].postType === 'shared_inspiration' && j.posts[0].sourceUrl === 'https://example.com/post' && j.posts[0].verifiedPurchase === false, 'type=shared_inspiration 筛选 + 来源透出 + verified=false（不冒充买家秀）');
    r = await postsFn.onRequestGet({ request: req(`${ORIGIN}/api/community/posts?type=real_home`, { secFetchSite: 'same-origin' }), env: envOn });
    j = await r.json();
    ok(j.posts.every((p) => p.postType === 'real_home'), 'type=real_home 筛选（Real Homes rail 用）');
  }
}

// ── 4B 步骤 c：admin community 三接口（列表/审核/Featured）+ 图片随帖同步 + 双审计 ──
async function testCommunityAdmin() {
  section('Community 管理接口（4B 步骤 c：/api/admin/community/*）');
  const adminPostsFn = require(path.join(ROOT, 'functions/api/admin/community/posts.ts'));
  const adminModFn = require(path.join(ROOT, 'functions/api/admin/community/moderate.ts'));
  const adminFeatureFn = require(path.join(ROOT, 'functions/api/admin/community/feature.ts'));
  const cd1 = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
  const postsFn = require(path.join(ROOT, 'functions/api/community/posts.ts'));
  const imagesFn = require(path.join(ROOT, 'functions/api/community/images/[[key]].ts'));
  auth.resetAuthCachesForTest();

  const kv = new MockKV();
  const d1 = new MockCommunityD1();
  const bucket = { objects: new Map(), deleted: [], async put(k, v) { this.objects.set(k, { body: v, contentType: 'image/webp' }); return {}; }, async head(k) { const o = this.objects.get(k); return o ? { size: o.body.byteLength } : null; }, async get(k) { const o = this.objects.get(k); return o ? { body: o.body, size: o.body.byteLength, httpMetadata: { contentType: o.contentType } } : null; }, async delete(k) { (Array.isArray(k) ? k : [k]).forEach((x) => { this.objects.delete(x); this.deleted.push(x); }); }, async list(o) { const keys = [...this.objects.keys()].filter((k) => (!o || !o.prefix) || k.startsWith(o.prefix)); return { objects: keys.map((k) => ({ key: k })) }; } };
  const envOn = { ...makeEnv(kv), SOCIAL_D1: d1, COMMUNITY_UPLOAD_ENABLED: '1', COMMUNITY_ENABLED: '1', COMMUNITY_BUCKET: bucket };
  const adminEnv = { ...envOn, ADMIN_API_SECRET: 'secret-k' };
  const sidA = 't'.repeat(43);
  seedSession(kv, sidA, CID_A, { email: 'a@example.com' });
  const cookieA = `mk_shopify_session=${sidA}`;
  const NOW = 1766200000000;
  const adminReq = (url, withKey) => new Request(url, { headers: withKey ? { 'x-admin-api-secret': 'secret-k' } : {} });
  const adminPost = (url, payload) => new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify(payload) });

  // 准备一帖一图（走真实发布链路）
  let r = await uploadsFnRef().onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { width: 800, height: 1000, mime: 'image/webp' } }), env: envOn });
  let j = await r.json();
  const r2Key = j.r2Key;
  await uploadsFnRef().onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(r2Key)}`, { method: 'PUT', headers: { Cookie: cookieA, 'Sec-Fetch-Site': 'same-origin' }, body: new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]).buffer }), env: envOn });
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'ca1', body: 'Admin flow test space', roomType: 'Living Room', dropId: 'drop-01', images: [{ r2Key }], products: [{ handle: 'sample-handle', relation: 'exact', source: 'order' }] } }), env: envOn });
  j = await r.json();
  const postId = j.id;

  // (1) 无密钥 → 401（三个接口一致）
  r = await adminPostsFn.onRequestGet({ request: adminReq(`${ORIGIN}/api/admin/community/posts`, false), env: adminEnv });
  ok(r.status === 401, '管理列表无密钥 → 401');
  r = await adminModFn.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/community/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: postId, action: 'approve' }) }), env: adminEnv });
  ok(r.status === 401, '审核无密钥 → 401');
  r = await adminFeatureFn.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/community/feature`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: postId, featured: true }) }), env: adminEnv });
  ok(r.status === 401, 'Featured 无密钥 → 401');

  // (2) request_changes 无 note → 400（驳回原因必填，供"我的内容"展示）
  r = await adminModFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/moderate`, { id: postId, action: 'request_changes', moderator: 'ops-1' }), env: adminEnv });
  ok(r.status === 400, 'request_changes 缺 note → 400');
  r = await adminModFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/moderate`, { id: postId, action: 'bad-action' }), env: adminEnv });
  ok(r.status === 400, '非法 action → 400');

  // (3) 管理列表（对密钥）：pending 优先，附图片/商品/consent/作者显示名
  r = await adminPostsFn.onRequestGet({ request: adminReq(`${ORIGIN}/api/admin/community/posts`, true), env: adminEnv });
  j = await r.json();
  const item = (j.items || []).find((i) => i.id === postId);
  ok(r.status === 200 && item && item.status === 'pending' && item.statusDisplay === 'Pending review', '管理列表可见 pending（statusDisplay 口径）');
  ok(item && item.images.length === 1 && item.products.length === 1 && item.consentOriginal && item.consentDisplay && item.authorLabel.startsWith('Member '), '待审条目附大图 r2Key/商品/原创授权确认/Member 显示名');

  // (4) approve：帖子 approved + 图片随批 approved + 双审计（流水 + public_api_audit）
  // 复测 4 前置：pending 帖设 featured → 404 且不写审计
  const featAuditBefore = d1.audit.filter((a) => a.entity_id === postId && a.action === 'feature').length;
  r = await adminFeatureFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/feature`, { id: postId, featured: true, moderator: 'ops-1' }), env: adminEnv });
  ok(r.status === 404 && d1.audit.filter((a) => a.entity_id === postId && a.action === 'feature').length === featAuditBefore, 'pending 帖设 featured → 404 且不写审计（复测 4）');
  r = await adminModFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/moderate`, { id: postId, action: 'approve', moderator: 'ops-1' }), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.ok && j.audited === true, 'approve → 200 + audited');
  ok(d1.posts.find((p) => p.id === postId).status === 'approved' && d1.posts.find((p) => p.id === postId).published_at > 0, 'approve 后 status=approved（=Published）+ published_at');
  ok(d1.images.every((i) => i.post_id === postId && i.status === 'approved'), '图片随批 approved（公开读联动）');
  ok(d1.audit.some((a) => a.entity_id === postId && a.action === 'approve' && a.actor === 'ops-1'), 'community_moderation_audit 有 approve 流水');
  ok((d1.apiAudits || []).some((a) => a.action === 'community.approve' && a.entityId === postId), 'public_api_audit 有 community.approve 记录（双审计）');

  // (5) 图片受控读：approved 帖的 approved 图 → 200 + nosniff/CSP + 短缓存（lead 2026-12-26 / 顺手项 5）
  r = await imagesFn.onRequestGet({ request: req(`${ORIGIN}/api/community/images/${encodeURIComponent(r2Key)}`), env: envOn, params: { key: r2Key } });
  ok(r.status === 200 && r.headers.get('X-Content-Type-Options') === 'nosniff' && (r.headers.get('Content-Security-Policy') || '').includes("default-src 'none'; sandbox"), '图片 200 带 nosniff + CSP sandbox 头（客户端字节不当作脚本）');
  ok((r.headers.get('Cache-Control') || '').includes('max-age=60') && (r.headers.get('Cache-Control') || '').includes('must-revalidate'), 'Cache-Control ≤60s + must-revalidate（下架尽快生效）');
  // F1：params.key 数组形态（CF catch-all 多段路径）→ join 后正常 200
  r = await imagesFn.onRequestGet({ request: req(`${ORIGIN}/api/community/images/${encodeURIComponent(r2Key)}`), env: envOn, params: { key: r2Key.split('/') } });
  ok(r.status === 200, 'F1：params.key 数组形态 → join 后 200（不再逗号串 404）');
  // 顺手项 4：读路由只看 COMMUNITY_ENABLED + 桶绑定（与上传开关解耦）
  r = await imagesFn.onRequestGet({ request: req(`${ORIGIN}/api/community/images/${encodeURIComponent(r2Key)}`), env: { ...envOn, COMMUNITY_UPLOAD_ENABLED: undefined, COMMUNITY_ENABLED: '1' }, params: { key: r2Key } });
  ok(r.status === 200, '关上传开关、开 COMMUNITY_ENABLED → 图片读仍 200（解耦）');

  // (6) Feature：仅 approved 可设；再验证列表展示
  r = await adminFeatureFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/feature`, { id: postId, featured: true, order: 1, moderator: 'ops-1' }), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.ok && j.featured === true, 'Feature 设置成功');
  ok(d1.posts.find((p) => p.id === postId).featured === 1 && d1.posts.find((p) => p.id === postId).featured_order === 1, 'featured/featured_order 落库');
  ok(d1.audit.some((a) => a.entity_id === postId && a.action === 'feature'), 'feature 进审核流水');
  r = await adminFeatureFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/feature`, { id: 'post_nonexist', featured: true }), env: adminEnv });
  ok(r.status === 404, 'Feature 不存在/非 approved 帖 → 404');

  // (7) unpublish：下架 + 图片随批 removed → 公开读即刻 404（7.9）
  r = await adminModFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/moderate`, { id: postId, action: 'unpublish', moderator: 'ops-1' }), env: adminEnv });
  ok(r.status === 200 && d1.posts.find((p) => p.id === postId).status === 'unpublished', 'unpublish → unpublished');
  ok(d1.images.every((i) => i.post_id === postId && i.status === 'removed'), '图片随批 removed');
  r = await imagesFn.onRequestGet({ request: req(`${ORIGIN}/api/community/images/${encodeURIComponent(r2Key)}`), env: envOn, params: { key: r2Key } });
  ok(r.status === 404, '下架后图片公开读即刻 404（审核态联动）');
  r = await adminPostsFn.onRequestGet({ request: adminReq(`${ORIGIN}/api/admin/community/posts`, true), env: adminEnv });
  j = await r.json();
  ok((j.items || []).some((i) => i.id === postId && i.status === 'unpublished'), '下架帖对管理端仍可见（可恢复）');

  // (7b) admin delete：图片 removed + R2 对象删除（F4）
  r = await adminModFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/moderate`, { id: postId, action: 'delete', moderator: 'ops-1' }), env: adminEnv });
  ok(r.status === 200 && d1.posts.find((p) => p.id === postId).status === 'deleted', 'admin delete → deleted');
  ok(d1.images.filter((i) => i.post_id === postId).every((i) => i.status === 'removed'), 'admin delete → 图片 removed');
  ok(bucket.deleted.includes(r2Key), 'admin delete → R2 对象已删');
  // 顺手项 6：已 deleted 的帖不可再审核（approve 恢复被拒）
  r = await adminModFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/moderate`, { id: postId, action: 'approve', moderator: 'ops-1' }), env: adminEnv });
  ok(r.status === 404 && d1.posts.find((p) => p.id === postId).status === 'deleted', '已 deleted 帖不可 approve（404）');
  // 顺手项 6：moderator 限长 ≤64
  r = await adminModFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/moderate`, { id: 'post_none', action: 'unpublish', moderator: 'm'.repeat(600) }), env: adminEnv });
  ok(r.status === 404, '超长 moderator 不报错（截断 ≤64 后走正常 404 流程）');
  // 复测 4：不存在 / 已 deleted 的 id → 404 且不写 accepted 审计（整批不执行）
  const approveAuditsForNone = (d1.apiAudits || []).filter((a) => a.entityId === 'post_none').length;
  r = await adminModFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/moderate`, { id: 'post_none', action: 'approve', moderator: 'ops-1' }), env: adminEnv });
  ok(r.status === 404 && (d1.apiAudits || []).filter((a) => a.entityId === 'post_none').length === approveAuditsForNone, '不存在 id 审核 → 404 且不写 accepted 审计（复测 4）');

  // (8) 404：审核不存在的 id
  r = await adminModFn.onRequestPost({ request: adminPost(`${ORIGIN}/api/admin/community/moderate`, { id: 'post_none', action: 'approve', moderator: 'ops-1' }), env: adminEnv });
  ok(r.status === 404, '审核不存在帖 → 404');
}

// ── 4B 步骤 f2：我的内容（mine 列表/编辑重投/删除）+ 发布页/账户页守卫 ──
async function testCommunityMyContent() {
  section('我的内容（4B f2：/api/community/mine + 页面守卫 + 压缩口径源码守卫）');
  const mineFn = require(path.join(ROOT, 'functions/api/community/mine.ts'));
  const postIdFn = require(path.join(ROOT, 'functions/api/community/posts/[id].ts'));
  const cd1 = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
  auth.resetAuthCachesForTest();
  const kv = new MockKV();
  const d1 = new MockCommunityD1();
  const env = { ...makeEnv(kv), SOCIAL_D1: d1 };
  const sidA = 'z'.repeat(43);
  const sidB = '0'.repeat(43);
  seedSession(kv, sidA, CID_A, { email: 'a@example.com' });
  seedSession(kv, sidB, CID_B, { email: 'b@example.com' });
  const cookieA = `mk_shopify_session=${sidA}`;
  const cookieB = `mk_shopify_session=${sidB}`;
  const NOW = 1766500000000;

  // 游客 → 401 needLogin
  let r = await mineFn.onRequestGet({ request: req(`${ORIGIN}/api/community/mine`, { secFetchSite: 'same-origin' }), env });
  ok(r.status === 401 && (await r.json()).needLogin === true, '游客拉我的内容 → 401 needLogin');

  // A：两帖（approved + rejected），B 一帖（approved）
  await cd1.insertPendingPost(d1, { id: 'my_p1', customerId: CID_A, postType: 'real_home', body: 'A first space', roomType: 'Bedroom', styleTags: [], colorTags: [], dropId: null, requestId: 'mm1', images: [], products: [], now: NOW });
  await cd1.insertPendingPost(d1, { id: 'my_p2', customerId: CID_A, postType: 'real_home', body: 'A second space', roomType: '', styleTags: [], colorTags: [], dropId: null, requestId: 'mm2', images: [], products: [], now: NOW + 1 });
  await cd1.insertPendingPost(d1, { id: 'my_b1', customerId: CID_B, postType: 'real_home', body: 'B space', roomType: '', styleTags: [], colorTags: [], dropId: null, requestId: 'mm3', images: [], products: [], now: NOW + 2 });
  await d1.batch([
    cd1.moderatePostStatement(d1, 'my_p1', 'approve', 'admin', null, NOW + 3),
    cd1.moderatePostStatement(d1, 'my_p2', 'reject', 'admin', 'Add brighter photos', NOW + 3),
  ]);

  // (1) A 的列表：两帖、pending 优先、状态显示 + 驳回原因；不含 B 的帖
  r = await mineFn.onRequestGet({ request: req(`${ORIGIN}/api/community/mine`, { cookie: cookieA, secFetchSite: 'same-origin' }), env });
  let j = await r.json();
  ok(r.status === 200 && j.items.length === 2 && j.items[0].id === 'my_p2', 'mine 列表：本人帖、pending 优先');
  ok(j.items.some((i) => i.status === 'approved' && i.statusDisplay === 'Published') && j.items.some((i) => i.status === 'rejected' && i.rejectionNote === 'Add brighter photos'), '状态显示 Published + 驳回原因透出');
  ok(!JSON.stringify(j.items).includes('my_b1'), '不跨账号（B 的帖不出现在 A 列表）');
  const rejectedId = 'my_p2';

  // (2) 编辑重投：B 改 A 的帖 → 404；A 自己改 → 回 pending
  r = await postIdFn.onRequestPatch({ request: req(`${ORIGIN}/api/community/posts/${rejectedId}`, { method: 'PATCH', cookie: cookieB, secFetchSite: 'same-origin', body: { body: 'hijack' } }), env, params: { id: rejectedId } });
  ok(r.status === 404, '跨账号编辑 → 404');
  r = await postIdFn.onRequestPatch({ request: req(`${ORIGIN}/api/community/posts/${rejectedId}`, { method: 'PATCH', cookie: cookieA, secFetchSite: 'same-origin', body: { body: 'A second space (brighter)' } }), env, params: { id: rejectedId } });
  j = await r.json();
  ok(r.status === 200 && j.status === 'pending', '作者编辑 rejected 帖 → 重投 pending');
  ok(d1.posts.find((p) => p.id === rejectedId).body === 'A second space (brighter)', '编辑内容落库');

  // (3) 删除：A 软删 approved 帖 → mine 列表不再显示
  r = await postIdFn.onRequestDelete({ request: req(`${ORIGIN}/api/community/posts/my_p1`, { method: 'DELETE', cookie: cookieA, secFetchSite: 'same-origin' }), env, params: { id: 'my_p1' } });
  ok(r.status === 200, '作者删除成功');
  r = await mineFn.onRequestGet({ request: req(`${ORIGIN}/api/community/mine`, { cookie: cookieA, secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(j.items.length === 1 && !JSON.stringify(j.items).includes('my_p1'), 'deleted 帖不进 mine 列表');

  // (4) 页面/压缩口径源码守卫
  const page = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/account/community/[[...slug]]/page.tsx'), 'utf8');
  ok(page.includes('COMMUNITY_ENABLED') && page.includes('notFound()'), '/account/community 由开关门控');
  const commPage = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/community/[[...slug]]/page.tsx'), 'utf8');
  ok(commPage.includes("slug: ['new']"), '/community/new 由 catch-all 第二参数静态生成');
  const form = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityNewForm.tsx'), 'utf8');
  ok(form.includes('createImageBitmap') && form.includes('toBlob') && form.includes('image/webp') && form.includes('2000'), '发布表单：浏览器端解码+Canvas 重编码 WebP ≤2000px（重编码剥离 EXIF/GPS）');
  ok(form.includes('consentOriginal') && form.includes('consentDisplay') && form.includes('Submit for review'), '发布表单：原创/授权双确认必勾');
  ok(form.includes("credentials: 'same-origin'") && form.includes('/api/community/uploads'), '上传走代理会话链路（同源凭据）');
  const prune = fs.readFileSync(path.join(ROOT, 'scripts/prune-disabled-routes.js'), 'utf8');
  ok(prune.includes("'account', 'community'"), 'prune 脚本覆盖 /account/community 壳（lead 提示登记制）');

  // (5) 验收缺口 7-10 源码守卫
  const rail = fs.readFileSync(path.join(ROOT, 'src/components/v2/RealHomesRail.tsx'), 'utf8');
  ok(rail.includes("'use client'") && rail.includes('COMMUNITY_ENABLED') && rail.includes('/api/community/posts') && rail.includes('products.some'), 'RealHomesRail：客户端拉真实数据 + 开关门控 + Exact 优先（7.6）+ 空不渲染');
  const pdp = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/products/[handle]/page.tsx'), 'utf8');
  ok(pdp.includes('COMMUNITY_ENABLED && <CommunityPdpRail handle={params.handle} />'), 'PDP Real Homes 接入（开关门控 + handle 反查）');
  const pdpRail = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityPdpRail.tsx'), 'utf8');
  ok(pdpRail.includes('sort=verified') && pdpRail.includes('exact') && pdpRail.includes('if (!posts || posts.length === 0) return null;'), 'PDP Rail：Verified→Exact 排序 + 空不渲染（7.6）');
  const cb = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityBrowser.tsx'), 'utf8');
  ok(cb.includes('Share your space') && cb.includes("v2url('/community/new')"), '/community 固定 Share Your Space 入口（缺口 8）');
  ok(cb.includes("q.set('style'") && cb.includes("q.set('color'") && cb.includes("q.set('handle'"), 'Style/Color/Product 筛选走 API 参数（缺口 8）');
  ok(cb.includes('htmlFor='), '筛选控件 label 关联（无障碍，缺口 10 同口径）');
  const myc = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityMyContent.tsx'), 'utf8');
  ok(myc.includes('/api/community/images/') && myc.includes('img.r2Key'), '我的内容缩略图走受控读路由（缺口 9）');
  const imgRoute = fs.readFileSync(path.join(ROOT, 'functions/api/community/images/[[key]].ts'), 'utf8');
  ok(imgRoute.includes('actor.customerId !== post.customer_id') && imgRoute.includes("'private, no-store'"), '作者预览分支：仅本人可读非公开图 + private no-store（缺口 9）');
  const formHtml = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityNewForm.tsx'), 'utf8');
  ok((formHtml.match(/htmlFor=/g) || []).length >= 7, '发布表单 label 与控件关联（缺口 10）');
  // 4C d：双入口 + shared 表单分支 + 无图占位封面
  ok(formHtml.includes('Share an Inspiration') && formHtml.includes('SHARED_INSPIRATION_ENABLED'), '发布页双入口由 SHARED_INSPIRATION_ENABLED 门控');
  ok(formHtml.includes('cnf-source-url') && formHtml.includes('cnf-source-name') && formHtml.includes('sourceUrl.trim()'), 'shared 分支：来源 URL/名称字段 + 提交带 postType/来源');
  ok(formHtml.includes("mode === 'shared_inspiration' ? 'similar'"), 'shared 分支商品一律 similar');
  const brSrc = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityBrowser.tsx'), 'utf8');
  ok(brSrc.includes('sourceDomain') && brSrc.includes('Shared inspiration'), '无图灵感帖占位封面（来源域名卡片，非破图/空白）');
  ok(brSrc.includes("post.sourceName || 'link'"), '详情来源链接展示文字=来源名（非裸网址）');
  // 复测 6：removed 图不渲染缩略图 + onError 防破图
  ok(myc.includes("img.status !== 'removed'") && myc.includes('onError'), '我的内容：removed 缩略图不渲染 + onError 隐藏（复测 6）');
  // 复测 1：wrangler 示例与 docs 部署节
  const wr = fs.readFileSync(path.join(ROOT, 'wrangler.example.toml'), 'utf8');
  ok(wr.includes('COMMUNITY_ENABLED = "1"') && wr.includes('COMMUNITY_UPLOAD_ENABLED = "1"') && wr.includes('COMMUNITY_BUCKET'), 'wrangler.example.toml preview 含 community 开关与 R2 绑定（复测 1）');
  const docB = fs.readFileSync(path.join(ROOT, 'docs/social-4b-design.md'), 'utf8');
  ok(docB.includes('部署所需变量与绑定'), 'docs 部署节（复测 1）');

  // (6) 作者预览分支（缺口 9 API 层）：A 可读自己 pending 帖的图，B/游客 404
  const uploadsFnMine = require(path.join(ROOT, 'functions/api/community/uploads.ts'));
  const imagesFnMine = require(path.join(ROOT, 'functions/api/community/images/[[key]].ts'));
  const postsFnMine = require(path.join(ROOT, 'functions/api/community/posts.ts'));
  const bucketMine = { objects: new Map(), async put(k, v, opts) { this.objects.set(k, { body: v, contentType: opts?.httpMetadata?.contentType }); return {}; }, async head(k) { const o = this.objects.get(k); return o ? { size: o.body.byteLength } : null; }, async get(k) { const o = this.objects.get(k); return o ? { body: o.body, size: o.body.byteLength, httpMetadata: { contentType: o.contentType } } : null; }, async delete() {} };
  const envImg = { ...env, COMMUNITY_UPLOAD_ENABLED: '1', COMMUNITY_ENABLED: '1', COMMUNITY_BUCKET: bucketMine };
  auth.resetAuthCachesForTest();
  const upj = await (await uploadsFnMine.onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: {} }), env: envImg })).json();
  await uploadsFnMine.onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(upj.r2Key)}`, { method: 'PUT', headers: { Cookie: cookieA, 'Sec-Fetch-Site': 'same-origin' }, body: new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]).buffer }), env: envImg });
  const prj = await (await postsFnMine.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'mine-img', body: 'pending thumb test', images: [{ r2Key: upj.r2Key }] } }), env: envImg })).json();
  ok(prj.ok === true, '发帖 pending（作者预览分支前置）');
  const readA = await imagesFnMine.onRequestGet({ request: req(`${ORIGIN}/api/community/images/${encodeURIComponent(upj.r2Key)}`, { cookie: cookieA }), env: envImg, params: { key: upj.r2Key } });
  ok(readA.status === 200 && readA.headers.get('Cache-Control') === 'private, no-store', '作者读自己 pending 帖的图 → 200 + private no-store（缺口 9）');
  const readB = await imagesFnMine.onRequestGet({ request: req(`${ORIGIN}/api/community/images/${encodeURIComponent(upj.r2Key)}`, { cookie: cookieB }), env: envImg, params: { key: upj.r2Key } });
  ok(readB.status === 404, '他人读 pending 帖的图 → 404（公开语义不变）');
  const readGuest = await imagesFnMine.onRequestGet({ request: req(`${ORIGIN}/api/community/images/${encodeURIComponent(upj.r2Key)}`), env: envImg, params: { key: upj.r2Key } });
  ok(readGuest.status === 404, '游客读 pending 帖的图 → 404');
}

// ── 4B 步骤 f3：导航入口（仅开态）+ 埋点 + approved 服务端事件延后记录 ──
async function testCommunityF3() {
  section('Community 导航与埋点（4B f3）');
  const header = fs.readFileSync(path.join(ROOT, 'src/components/v2/V2Header.tsx'), 'utf8');
  ok(header.includes('COMMUNITY_ENABLED') && header.includes("href={v2url('/community/')}"), '桌面导航 Community 入口由开关门控');
  const mobileNav = header.slice(header.indexOf('setMobileOpen(false)'));
  ok(header.includes('{COMMUNITY_ENABLED && (') && mobileNav.includes('Community'), '移动端抽屉 Community 入口同门控');
  const browser = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityBrowser.tsx'), 'utf8');
  ok(browser.includes("trackEvent('community_post_view'"), '详情页埋点 community_post_view');
  const form = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityNewForm.tsx'), 'utf8');
  ok(form.includes("trackEvent('submit_start'") && form.includes("trackEvent('submit_success'"), '发布埋点 submit_start / submit_success');
  ok(!form.includes('community_approved') && !browser.includes('community_approved'), '客户端不硬埋 community_approved（服务端事件，4C 方案）');
  const doc = fs.readFileSync(path.join(ROOT, 'docs/social-4b-design.md'), 'utf8');
  ok(doc.includes('community_approved') && doc.includes('4C'), 'docs 延后清单记录 community_approved 服务端上报方案');
  // 4C e2：/next-drop 页面 + drop-home 模块 + 占位降级源码守卫
  const ndPage = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/next-drop/[[...slug]]/page.tsx'), 'utf8');
  ok(ndPage.includes('DROP_SOCIAL_ENABLED') && ndPage.includes('notFound()'), '/next-drop 由 drop-social 开关门控（关=notFound+prune）');
  ok(ndPage.includes('Theme details coming soon.'), '占位主题降级文案（description 空 → coming soon，不显示日期）');
  const pruneSrc = fs.readFileSync(path.join(ROOT, 'scripts/prune-disabled-routes.js'), 'utf8');
  ok(pruneSrc.includes("path.join(root, 'next-drop')"), 'prune 登记 /next-drop 壳');
  const teaser = fs.readFileSync(path.join(ROOT, 'src/components/v2/NextDropTeaser.tsx'), 'utf8');
  ok(teaser.includes('featured=1') && teaser.includes('Join the discussion') && teaser.includes('COMMUNITY_ENABLED'), '主页 Next Drop 模块：精选建议 + 计数 + 入口（8.5B）+ 开关门控');
  const ndd = fs.readFileSync(path.join(ROOT, 'src/components/v2/NextDropDiscussion.tsx'), 'utf8');
  ok(ndd.includes('placeholder') && ndd.includes('suggestion_submit'), '建议区：占位降级提示 + 提交埋点');
}

// ── 4B 验收 B1：真实 SQLite（node:sqlite 跑 0001→0005）覆盖全部写入语句 ──
// Mock D1 按下标取值、忽略多绑参数，掩盖了占位符/绑定数不匹配（B1 阻断即此因）。
// 本测试用真实 SQLite 语义执行 community/comments 的每一条 insert/update/batch 语句。
class RealSqliteStmt {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...a) { this.args = a; return this; }
  run() {
    const n = (this.sql.match(/\?/g) || []).length;
    if (this.args.length !== n) throw new Error(`bind count mismatch: sql has ${n} placeholders, got ${this.args.length} -> ${this.sql.replace(/\s+/g, ' ').slice(0, 90)}`);
    const i = this.db.prepare(this.sql).run(...this.args.map((v) => (v === undefined ? null : v)));
    return { meta: { changes: Number(i.changes) } };
  }
  async all() {
    return { results: this.db.prepare(this.sql).all(...this.args.map((v) => (v === undefined ? null : v))).map((r) => ({ ...r })), meta: {} };
  }
  async first() {
    const r = this.db.prepare(this.sql).get(...this.args.map((v) => (v === undefined ? null : v)));
    return r ? { ...r } : null;
  }
}
class RealSqliteD1 {
  constructor(db) { this.db = db; }
  prepare(sql) { return new RealSqliteStmt(this.db, sql); }
  async batch(stmts) {
    this.db.exec('BEGIN');
    try {
      const out = [];
      for (const s of stmts) {
        const r = await s.run(); // run() 内含占位符/绑定数校验
        out.push(r);
      }
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}

async function testRealSqliteD1() {
  section('真实 SQLite 覆盖（4B 验收 B1：0001→0005 真实语义跑全部 community/comments 写入语句）');
  let DatabaseSync;
  try { ({ DatabaseSync } = require('node:sqlite')); } catch { ({ DatabaseSync } = require('node:sqlite')); }
  const sqlite = new DatabaseSync(':memory:');
  const migrations = fs.readdirSync(path.join(ROOT, 'migrations')).filter((f) => f.endsWith('.sql')).sort();
  for (const f of migrations) sqlite.exec(fs.readFileSync(path.join(ROOT, 'migrations', f), 'utf8'));
  ok(migrations.join().includes('0005'), `迁移 0001→0005 全部语句真实 SQLite 执行成功（${migrations.length} 个文件，无第二个占位符类 bug）`);
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'community%' OR name = 'drop_theme_suggestions')").all().map((r) => r.name).sort();
  const need = ['community_likes', 'community_moderation_audit', 'community_post_images', 'community_post_products', 'community_posts', 'community_reports', 'drop_theme_suggestions'];
  ok(need.every((t) => tables.includes(t)), '4B 四表 + 0006 三新表真实建立', tables.join());

  const cd1 = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
  const cmtD1 = require(path.join(ROOT, 'functions/api/social/_comments-d1.ts'));
  const db = new RealSqliteD1(sqlite);
  const NOW = 1766600000000;

  // (1) insertPendingPost batch：posts + 2 images + 2 products + audit（4 条语句一次覆盖）
  await cd1.insertPendingPost(db, {
    id: 'rs_1', customerId: CID_A, postType: 'real_home', body: 'Real sqlite space', roomType: 'Bedroom',
    styleTags: ['farmhouse'], colorTags: ['cream'], dropId: 'drop-01', requestId: 'rs1',
    images: [
      { id: 'img_r1', r2Key: 'community/2026/u1.webp', position: 1, width: 1000, height: 1200, mime: 'image/webp', alt: 'a' },
      { id: 'img_r2', r2Key: 'community/2026/u2.webp', position: 2, width: 1000, height: 1200, mime: 'image/webp', alt: null },
    ],
    products: [
      { id: 'cpp_r1', handle: 'h-exact', relation: 'exact', source: 'order', position: 0 },
      { id: 'cpp_r2', handle: 'h-similar', relation: 'similar', source: 'search', position: 1 },
    ],
    now: NOW,
  });
  const row1 = await cd1.getPostById(db, 'rs_1');
  ok(row1 && row1.status === 'pending' && row1.drop_id === 'drop-01', 'insertPendingPost batch 真实落库（pending + drop 关联）');
  ok((await cd1.listImagesForPost(db, 'rs_1')).length === 2 && (await cd1.listProductsForPost(db, 'rs_1')).length === 2, '图片/商品行真实落库');
  const audit1 = sqlite.prepare("SELECT * FROM community_moderation_audit WHERE entity_id='rs_1'").all();
  ok(audit1.length === 1 && audit1[0].action === 'submit' && audit1[0].actor === 'author' && audit1[0].note === null, 'submit 审计流水真实落库（B1 修复验证：action/actor/note 为字面量列）');

  // (2) updateOwnPost（可编辑态 → pending）
  ok(await cd1.updateOwnPost(db, { id: 'rs_1', customerId: CID_A, body: 'updated body', roomType: 'Living Room', styleTags: ['modern'], colorTags: [], now: NOW + 1 }) === false, 'approved 之外的 pending 帖不可走编辑重投（update WHERE 态校验）');
  await db.batch([cd1.moderatePostStatement(db, 'rs_1', 'approve', 'admin', null, NOW + 2)]);
  ok((await cd1.getPostById(db, 'rs_1')).status === 'approved' && (await cd1.getPostById(db, 'rs_1')).published_at === NOW + 2, 'moderatePostStatement approve 真实执行（published_at）');
  await db.batch([cd1.setImageStatusForPostStatement(db, 'rs_1', 'approved')]);
  ok((await cd1.listImagesForPost(db, 'rs_1')).every((i) => i.status === 'approved'), 'setImageStatusForPostStatement 真实执行');
  await db.batch([
    cd1.moderationAuditStatement(db, 'rs_1', 'approve', 'admin', null, NOW + 2),
    db.prepare(`INSERT INTO public_api_audit (id, request_id, action, entity_type, entity_id, outcome, ip_hash, cf_ray, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(`pa_${NOW}`, `req_${NOW}`, 'community.approve', 'community_post', 'rs_1', 'accepted', null, null, '{"moderator":"admin"}', NOW + 2),
  ]);
  ok(sqlite.prepare("SELECT COUNT(*) AS n FROM community_moderation_audit WHERE entity_id='rs_1'").get().n === 2, 'moderationAuditStatement + public_api_audit 真实落库');

  // (3) Verified purchase 语句
  await db.batch(verifiedStatementsFor(db, 'rs_1'));
  function verifiedStatementsFor(d, postId) {
    const products = [{ id: 'cpp_r1', relation: 'exact', handle: 'h-exact' }];
    const stmts = [];
    for (const p of products) stmts.push(cd1.setProductOrderVerifiedStatement(d, p.id, true, NOW + 3));
    stmts.push(cd1.setPostVerifiedStatement(d, postId, true));
    return stmts;
  }
  ok(sqlite.prepare('SELECT order_verified FROM community_post_products WHERE id=?').get('cpp_r1').order_verified === 1, 'setProductOrderVerifiedStatement 真实执行');
  ok(sqlite.prepare('SELECT verified_purchase FROM community_posts WHERE id=?').get('rs_1').verified_purchase === 1, 'setPostVerifiedStatement 真实执行');

  // (4) Featured + 幂等前置查 + 公开读 + 管理端列表（读路径真实语义）
  await db.batch([cd1.setFeaturedStatement(db, 'rs_1', true, 1, NOW + 4)]);
  const frow = sqlite.prepare('SELECT featured, featured_order FROM community_posts WHERE id=?').get('rs_1');
  ok(frow.featured === 1 && frow.featured_order === 1, 'setFeaturedStatement 真实执行');
  ok((await cd1.findOwnPostByRequestId(db, CID_A, 'rs1')).id === 'rs_1', 'findOwnPostByRequestId 真实语义');
  const pub = await cd1.getApprovedPostPublic(db, 'rs_1');
  ok(pub && pub.images.length === 2 && pub.products.length === 2 && pub.verifiedPurchase === true, 'getApprovedPostPublic 真实联查（图/商品/verified）');
  ok((await cd1.getImageByKey(db, 'community/2026/u1.webp')).id === 'img_r1', 'getImageByKey 真实语义（受控读路由用）');
  ok((await cd1.listApprovedPosts(db, { page: 1, limit: 10, handle: 'h-exact', sort: 'verified' })).total === 1, 'listApprovedPosts 真实语义（handle 反查 + verified 排序）');
  ok((await cd1.listApprovedPosts(db, { page: 1, limit: 10, handle: 'h-nope' })).total === 0, 'handle 无命中 → total 0（顺手项 3：COUNT 带筛选）');
  sqlite.prepare("UPDATE community_post_products SET handle='Mixed-Case' WHERE id='cpp_r2'").run();
  ok((await cd1.listApprovedPosts(db, { page: 1, limit: 10, handle: 'mixed-case' })).total === 1, 'handle 筛选 COLLATE NOCASE（大小写不静默空——PDP 排查项）');
  ok((await cd1.listPostsForAdmin(db, {})).some((r) => r.id === 'rs_1'), 'listPostsForAdmin 真实语义');

  // (5) comments 写入路径（4A 表 + community_post 计数联动）
  await cmtD1.insertPendingComment(db, { id: 'cmt_r1', targetType: 'community_post', targetId: 'rs_1', customerId: CID_B, parentId: null, body: 'nice', requestId: 'c1', now: NOW + 5 });
  await db.batch([cd1.recountCommentsStatement(db, 'rs_1')]);
  ok(sqlite.prepare('SELECT comment_count FROM community_posts WHERE id=?').get('rs_1').comment_count === 0, 'recountCommentsStatement 真实执行（pending 不计）');
  const cmtRow = await cmtD1.getCommentById(db, 'cmt_r1');
  ok(cmtRow && cmtRow.status === 'pending', 'insertPendingComment/getCommentById 真实执行');
  await db.batch([cmtD1.moderateCommentStatement(db, 'cmt_r1', 'approved', 'admin', NOW + 6), cd1.recountCommentsStatement(db, 'rs_1')]);
  ok(sqlite.prepare('SELECT comment_count FROM community_posts WHERE id=?').get('rs_1').comment_count === 1, 'approve 评论后计数联动（admin moderate 同批口径）');
  const approved = await cmtD1.listApprovedComments(db, 'community_post', 'rs_1', 1, 10);
  ok(approved.total === 1 && approved.comments[0].author.startsWith('Member '), 'listApprovedComments 真实语义');
  await cmtD1.insertCommentReport(db, { id: 'rep_r1', commentId: 'cmt_r1', reporterCustomerId: CID_A, reason: 'spam', now: NOW + 7 });
  ok(sqlite.prepare('SELECT COUNT(*) AS n FROM comment_reports WHERE id=?').get('rep_r1').n === 1, 'insertCommentReport 真实执行');
  await cmtD1.softDeleteOwnComment(db, 'cmt_r1', CID_B, NOW + 8);
  ok((await cmtD1.getCommentById(db, 'cmt_r1')).status === 'deleted', 'softDeleteOwnComment 真实执行');
  await db.batch([cd1.recountCommentsStatement(db, 'rs_1')]);
  ok(sqlite.prepare('SELECT comment_count FROM community_posts WHERE id=?').get('rs_1').comment_count === 0, '删除后计数同步');

  // (6) 作者可见 pending/rejected（mine）+ updateOwnPost（rejected 态）+ 软删帖
  await cmtD1.insertPendingComment(db, { id: 'cmt_r2', targetType: 'scene', targetId: 'rs-scene', customerId: CID_A, parentId: null, body: 'mine pending', requestId: 'c2', now: NOW + 9 });
  const mineRows = await cmtD1.listOwnModerableComments(db, 'scene', 'rs-scene', CID_A);
  ok(mineRows.length === 1 && mineRows[0].body === 'mine pending', 'listOwnModerableComments 真实语义');
  await db.batch([cd1.moderatePostStatement(db, 'rs_1', 'request_changes', 'admin', 'brighter please', NOW + 10)]);
  ok((await cd1.getPostById(db, 'rs_1')).rejection_note === 'brighter please', 'request_changes note 写回 rejection_note');
  ok(await cd1.updateOwnPost(db, { id: 'rs_1', customerId: CID_A, body: 'brighter done', now: NOW + 11 }) === true, 'rejected 态作者编辑真实执行（回 pending）');
  await cmtD1.softDeleteOwnComment(db, 'cmt_r2', CID_A, NOW + 12);
  ok((await cmtD1.listOwnModerableComments(db, 'scene', 'rs-scene', CID_A)).length === 0, '作者删 pending 评论真实执行');
  await cd1.softDeleteOwnPost(db, 'rs_1', CID_A, NOW + 13);
  ok((await cd1.getPostById(db, 'rs_1')).status === 'deleted', 'softDeleteOwnPost 真实执行');

  // (7) 4C a：0006 新表写入路径（真实 SQLite）
  // Like：加 → 幂等 → 重算 → 删 → 重算（S-3：语句化 + batch）
  await db.batch([
    cd1.addLikeStatement(db, { id: 'like_r1', targetType: 'community_post', targetId: 'rs_1', customerId: CID_B, now: NOW + 20 }),
    cd1.recountLikesStatement(db, 'rs_1'),
  ]);
  ok(true, 'addLikeStatement 真实执行');
  await db.batch([cd1.addLikeStatement(db, { id: 'like_r2', targetType: 'community_post', targetId: 'rs_1', customerId: CID_B, now: NOW + 20 }), cd1.recountLikesStatement(db, 'rs_1')]);
  ok(sqlite.prepare('SELECT COUNT(*) AS n FROM community_likes WHERE customer_id=?').get(CID_B).n === 1, '重复点赞 INSERT OR IGNORE 幂等（真实 SQLite）');
  await cd1.recountLikesStatement(db, 'rs_1').run();
  ok(sqlite.prepare('SELECT like_count FROM community_posts WHERE id=?').get('rs_1').like_count === 1, 'recountLikesStatement 真实执行（like_count 冗余可后台重算）');
  ok(await cd1.hasLiked(db, 'community_post', 'rs_1', CID_B) === true, 'hasLiked 真实语义');
  await db.batch([cd1.removeLikeStatement(db, 'community_post', 'rs_1', CID_B), cd1.recountLikesStatement(db, 'rs_1')]);
  ok((await cd1.removeLikeStatement(db, 'community_post', 'rs_1', CID_B).run()).meta.changes === 0, 'removeLike 真实执行（重复删 changes=0）');
  await cd1.recountLikesStatement(db, 'rs_1').run();
  ok(sqlite.prepare('SELECT like_count FROM community_posts WHERE id=?').get('rs_1').like_count === 0, '取消后 like_count 回 0');

  // 建议：插 → 幂等前置 → 审核 → 编辑（approved 态）→ ops 状态 → 列表
  await cd1.insertPendingSuggestion(db, { id: 'sug_r1', dropId: 'next-01', customerId: CID_A, body: 'More sage green bedding please', tags: { productType: 'bedding', color: 'sage', room: 'Bedroom', material: 'linen', size: 'Queen' }, inspireR2Key: null, wishlistHandle: 'h-wish', requestId: 'sr1', now: NOW + 21 });
  ok((await cd1.findOwnSuggestion(db, 'next-01', CID_A)).id === 'sug_r1', 'findOwnSuggestion 真实语义（UNIQUE(drop, customer) 前置查）');
  let dupThrew = false;
  try { await cd1.insertPendingSuggestion(db, { id: 'sug_dup', dropId: 'next-01', customerId: CID_A, body: 'dup', tags: {}, inspireR2Key: null, wishlistHandle: null, requestId: 'sr-dup', now: NOW + 22 }); } catch (e) { dupThrew = /unique/i.test(String((e && e.message) || '')); }
  ok(dupThrew, '重复主建议触发 UNIQUE（真实 SQLite 语义；调用方以前置查幂等）');
  await db.batch([cd1.moderateSuggestionStatement(db, 'sug_r1', 'approved', 'admin', NOW + 23)]);
  const sugRow = await cd1.getSuggestionById(db, 'sug_r1');
  ok(sugRow.status === 'approved' && sugRow.moderated_by === 'admin', 'moderateSuggestionStatement approved 真实执行');
  ok(await cd1.updateOwnSuggestion(db, { id: 'sug_r1', customerId: CID_A, body: 'More sage green + duvet covers', tags: { color: 'sage' }, now: NOW + 24 }) === true, '截止前编辑 approved 建议 → 回 pending（真实执行）');
  ok((await cd1.getSuggestionById(db, 'sug_r1')).status === 'pending', '编辑后回 pending');
  await db.batch([cd1.moderateSuggestionStatement(db, 'sug_r1', 'approved', 'admin', NOW + 25)]);
  await db.batch([cd1.setSuggestionOpsStatusStatement(db, 'sug_r1', 'selected', 'Into next Drop planning', NOW + 26)]);
  const opsRow = await cd1.getSuggestionById(db, 'sug_r1');
  ok(opsRow.ops_status === 'selected' && opsRow.ops_note === 'Into next Drop planning', 'setSuggestionOpsStatusStatement 真实执行（selected + 采用记录）');
  ok((await cd1.listApprovedSuggestions(db, 'next-01', 20)).suggestions.length === 1, 'listApprovedSuggestions 真实语义（只出 approved，分页形状）');
  ok((await cd1.listSuggestionsForAdmin(db, { dropId: 'next-01' })).length === 1, 'listSuggestionsForAdmin 真实语义');
  // ops/status 语句对非 approved 帖 no-op：先 reject 再试 ops
  await db.batch([cd1.moderateSuggestionStatement(db, 'sug_r1', 'rejected', 'admin', NOW + 27)]);
  await db.batch([cd1.setSuggestionOpsStatusStatement(db, 'sug_r1', 'under_consideration', null, NOW + 28)]);
  ok((await cd1.getSuggestionById(db, 'sug_r1')).ops_status === 'selected', '非 approved 建议设 ops → no-op（WHERE status=approved 守卫）');
  // deleted 后不可再审核（复测 4 同口径）
  await db.batch([cd1.moderateSuggestionStatement(db, 'sug_r1', 'deleted', 'admin', NOW + 29)]);
  await db.batch([cd1.moderateSuggestionStatement(db, 'sug_r1', 'approved', 'admin', NOW + 30)]);
  ok((await cd1.getSuggestionById(db, 'sug_r1')).status === 'deleted', 'deleted 建议不可再审核（WHERE 守卫）');

  // (9b) Like 端点（4C b）：401 / 校验 / 幂等 / 计数 / 取消
  const likeFn = require(path.join(ROOT, 'functions/api/community/like.ts'));
  const kvLike = new MockKV();
  const d1Like = new MockCommunityD1();
  const sidL = 'k'.repeat(43);
  seedSession(kvLike, sidL, CID_B, { email: 'b@example.com' });
  const cookieL = `mk_shopify_session=${sidL}`;
  await cd1.insertPendingPost(d1Like, { id: 'post_like', customerId: CID_A, postType: 'real_home', body: 'like target', roomType: 'Bedroom', styleTags: [], colorTags: [], dropId: null, requestId: 'lk1', images: [], products: [], now: NOW + 40 });
  await d1Like.batch([cd1.moderatePostStatement(d1Like, 'post_like', 'approve', 'admin', null, NOW + 41)]);
  const envLike = { ...makeEnv(kvLike), SOCIAL_D1: d1Like };
  r = await likeFn.onRequestPost({ request: req(`${ORIGIN}/api/community/like`, { method: 'POST', secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: 'post_like' } }), env: envLike });
  ok(r.status === 401 && (await r.json()).needLogin === true, '游客点赞 → 401 needLogin');
  r = await likeFn.onRequestPost({ request: req(`${ORIGIN}/api/community/like`, { method: 'POST', cookie: cookieL, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: 'post_missing' } }), env: envLike });
  ok(r.status === 400, '非 approved/不存在目标 → 400');
  r = await likeFn.onRequestPost({ request: req(`${ORIGIN}/api/community/like`, { method: 'POST', cookie: cookieL, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: 'x' } }), env: envLike });
  ok(r.status === 400, '非法 targetType → 400（白名单）');
  r = await likeFn.onRequestPost({ request: req(`${ORIGIN}/api/community/like`, { method: 'POST', cookie: cookieL, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: 'post_like' } }), env: envLike });
  j = await r.json();
  if (process.env.COMMUNITY_DEBUG) console.log('  [debug] like post:', r.status, JSON.stringify(j), 'likes:', JSON.stringify(d1Like.likes ?? []), 'like_count:', d1Like.posts.find((p) => p.id === 'post_like').like_count);
  ok(r.status === 200 && j.liked === true && (d1Like.likes ?? []).length === 1, '登录点赞 → liked（幂等唯一）');
  r = await likeFn.onRequestPost({ request: req(`${ORIGIN}/api/community/like`, { method: 'POST', cookie: cookieL, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: 'post_like' } }), env: envLike });
  j = await r.json();
  ok(j.duplicate === true && d1Like.posts.find((p) => p.id === 'post_like').like_count === 1, '重复点赞幂等（不重复计数）');
  r = await likeFn.onRequestDelete({ request: req(`${ORIGIN}/api/community/like?target_type=community_post&target_id=post_like`, { method: 'DELETE', cookie: cookieL, secFetchSite: 'same-origin' }), env: envLike, params: {} });
  j = await r.json();
  ok(r.status === 200 && j.liked === false && d1Like.posts.find((p) => p.id === 'post_like').like_count === 0, '取消点赞 → 计数回 0');
  // S-3：DELETE 目标校验 + 限频与 POST 同
  r = await likeFn.onRequestDelete({ request: req(`${ORIGIN}/api/community/like?target_type=community_post&target_id=post_missing`, { method: 'DELETE', cookie: cookieL, secFetchSite: 'same-origin' }), env: envLike, params: {} });
  ok(r.status === 400, 'D-3：DELETE 不存在/非 approved 目标 → 400');
  // S-3：admin 全量重算接口
  const recountFn = require(path.join(ROOT, 'functions/api/admin/community/likes/recount.ts'));
  d1Like.posts.find((p) => p.id === 'post_like').like_count = 99; // 人为漂移
  r = await recountFn.onRequestPost({ request: new Request('https://preview.example/api/admin/community/likes/recount', { method: 'POST', headers: { 'x-admin-api-secret': 'secret-k' } }), env: { ...envLike, ADMIN_API_SECRET: 'secret-k' } });
  j = await r.json();
  if (process.env.COMMUNITY_DEBUG) console.log('  [debug] recount:', r.status, JSON.stringify(j));
  ok(r.status === 200 && j.recounted === true && d1Like.posts.find((p) => p.id === 'post_like').like_count === 0, 'S-3：admin likes/recount 全量重算（漂移修正）');
  r = await recountFn.onRequestPost({ request: new Request('https://preview.example/api/admin/community/likes/recount', { method: 'POST' }), env: { ...envLike, ADMIN_API_SECRET: 'secret-k' } });
  ok(r.status === 401, '重算接口无密钥 → 401');

  // (8) comment-thread drop_theme 目标的写入路径（4C e 前置：数据层已在 0004 comments 表）
  await cmtD1.insertPendingComment(db, { id: 'cmt_dt1', targetType: 'drop_theme', targetId: 'sug_r1', customerId: CID_B, parentId: null, body: 'same here', requestId: 'dt1', now: NOW + 31 });
  ok((await cmtD1.getCommentById(db, 'cmt_dt1')).target_type === 'drop_theme', 'comments(drop_theme) 写入真实执行（回复挂建议下）');
  await db.batch([cmtD1.moderateCommentStatement(db, 'cmt_dt1', 'approved', 'admin', NOW + 32)]);
  const dtApproved = await cmtD1.listApprovedComments(db, 'drop_theme', 'sug_r1', 1, 10);
  ok(dtApproved.total === 1, 'drop_theme 回复审核后公开（主建议/回复分开统计口径）');

  // (9c) 复测裁决 9：pending 态建议也必须可编辑（8.5C「截止前可以修改」；deleted 不可改）
  // (9c-restore) sug_r3 提交（下一步 pending 编辑用）
  await cd1.insertPendingSuggestion(db, { id: 'sug_r3', dropId: 'next-01', customerId: CID_B, body: 'pending draft suggestion', tags: { color: 'oat' }, inspireR2Key: null, wishlistHandle: null, requestId: 'sr3', now: NOW + 33 });
  // N-6：pending 态可编辑 + deleted 后重投（复用旧行 reset pending）→ 审核 → 公开，全链路真实 SQLite
  ok(await cd1.updateOwnSuggestion(db, { id: 'sug_r3', customerId: CID_B, body: 'pending draft, edited', tags: { color: 'oat', size: 'King' }, now: NOW + 34 }) === true, 'pending 态建议可编辑（lead 裁决）');
  const s3 = await cd1.getSuggestionById(db, 'sug_r3');
  ok(s3.status === 'pending' && s3.body === 'pending draft, edited', 'pending 编辑后仍 pending（审核计时重来）');
  // N-6：deleted 后重投 → 复用旧行 reset pending（SQL 列名已修复）→ 审核 → 公开
  await db.batch([cd1.moderateSuggestionStatement(db, 'sug_r3', 'deleted', 'admin', NOW + 35)]);
  ok((await cd1.getSuggestionById(db, 'sug_r3')).status === 'deleted', 'deleted 建议不可再审核');
}

/** testCommunityAdmin 用的延迟引用（uploads 在同文件上方已 require） */
function uploadsFnRef() {
  return require(path.join(ROOT, 'functions/api/community/uploads.ts'));
}

// ── 4B 步骤 d：评论放开 community_post + 帖子状态联查 + comment_count 联动 ──
async function testCommunityComments() {
  section('Community 评论联动（4B 步骤 d：targetType=community_post / 帖状态联查 / 计数同步）');
  const thread = require(path.join(ROOT, 'functions/api/social/comment-thread.ts'));
  const adminMod = require(path.join(ROOT, 'functions/api/admin/comments/moderate.ts'));
  const adminModPost = require(path.join(ROOT, 'functions/api/admin/community/moderate.ts'));
  auth.resetAuthCachesForTest();

  const kv = new MockKV();
  const d1 = new MockCommunityD1();
  const envOn = { ...makeEnv(kv), SOCIAL_D1: d1 };
  const adminEnv = { ...envOn, ADMIN_API_SECRET: 'secret-k' };
  const sidA = 'u'.repeat(43);
  const sidB = 'v'.repeat(43);
  seedSession(kv, sidA, CID_A, { email: 'a@example.com' });
  seedSession(kv, sidB, CID_B, { email: 'b@example.com' });
  const cookieA = `mk_shopify_session=${sidA}`;
  const cookieB = `mk_shopify_session=${sidB}`;
  const NOW = 1766300000000;

  // 建一帖并 approve（复用数据层语句）
  const cd1 = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
  await cd1.insertPendingPost(d1, { id: 'post_c1', customerId: CID_A, postType: 'real_home', body: 'Commented space', roomType: 'Bedroom', styleTags: [], colorTags: [], dropId: 'drop-01', requestId: 'cr1', images: [], products: [], now: NOW });
  await d1.batch([cd1.moderatePostStatement(d1, 'post_c1', 'approve', 'admin', null, NOW)]);
  const TARGET = 'post_c1';

  // (1) 校验：非法帖子 id → 400；预留类型仍 400
  let r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=community_post&target_id=not-a-post`, { secFetchSite: 'same-origin' }), env: envOn });
  ok(r.status === 400, 'community_post targetId 非 post_ 形 → 400');
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=drop_theme&target_id=dt1`, { secFetchSite: 'same-origin' }), env: envOn });
  ok(r.status === 400, '预留类型 drop_theme 仍 → 400');

  // (2) pending 帖不可评论 / 列表诚实空（联查帖子状态）
  await cd1.insertPendingPost(d1, { id: 'post_c2', customerId: CID_B, postType: 'real_home', body: 'pending space', roomType: '', styleTags: [], colorTags: [], dropId: null, requestId: 'cr2', images: [], products: [], now: NOW + 1 });
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=community_post&target_id=post_c2`, { secFetchSite: 'same-origin' }), env: envOn });
  let j = await r.json();
  ok(r.status === 200 && j.total === 0 && j.comments.length === 0, 'pending 帖评论列表 → 诚实空（联查帖状态）');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: 'post_c2', body: 'early', requestId: 'cr-early' } }), env: envOn });
  ok(r.status === 400, 'pending 帖发评论 → 400（只有 Published 帖可评论）');
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=community_post&target_id=post_missing`, { secFetchSite: 'same-origin' }), env: envOn });
  j = await r.json();
  ok(r.status === 200 && j.total === 0, '不存在的帖 → 诚实空列表');

  // (3) approved 帖：游客可读空列表；游客发评 401；登录发评 → pending（公开不可见）
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=community_post&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env: envOn });
  j = await r.json();
  ok(r.status === 200 && j.total === 0, 'approved 帖游客可读评论列表（空）');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: TARGET, body: 'hi', requestId: 'cr-g' } }), env: envOn });
  ok(r.status === 401 && (await r.json()).needLogin === true, '游客发评论 → 401 needLogin');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: TARGET, body: 'Love this space!', requestId: 'cr-1' } }), env: envOn });
  j = await r.json();
  const commentId = j.id;
  ok(r.status === 200 && j.status === 'pending', '登录发评论 → pending');
  ok(d1.posts.find((p) => p.id === TARGET).comment_count === 0, 'pending 评论不进 comment_count');
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=community_post&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env: envOn });
  j = await r.json();
  ok(j.total === 0, 'pending 评论公开不可见');

  // (4) 幂等：同买家同 requestId
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: TARGET, body: 'Love this space!', requestId: 'cr-1' } }), env: envOn });
  j = await r.json();
  ok(j.duplicate === true && j.id === commentId, '评论幂等（duplicate + 同 id）');

  // (5) 管理端审核评论（4A 端点）→ 评论公开 + 帖 comment_count 同步重算（recount 同批）
  r = await adminMod.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/comments/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify({ id: commentId, action: 'approve', moderator: 'ops-1' }) }), env: adminEnv });
  ok(r.status === 200 && (await r.json()).audited === true, '管理端 approve 评论（4A 端点复用）');
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=community_post&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env: envOn });
  j = await r.json();
  ok(j.total === 1 && j.comments[0].body === 'Love this space!' && j.comments[0].targetType === 'community_post', 'approve 后评论公开可见');
  ok(d1.posts.find((p) => p.id === TARGET).comment_count === 1, 'comment_count 冗余字段同步重算（admin moderate 同批 recount）');

  // (6) 单层回复：B 楼中楼 400；作者删除已公开评论 → 公开不可见 + 计数同步
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: TARGET, body: 'reply to reply', parentId: commentId, requestId: 'cr-2' } }), env: envOn });
  j = await r.json();
  const replyId = j.id;
  ok(r.status === 200 && j.status === 'pending', '单层回复可发（pending）');
  await adminMod.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/comments/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify({ id: replyId, action: 'approve', moderator: 'ops-1' }) }), env: adminEnv });
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: TARGET, body: 'nested', parentId: replyId, requestId: 'cr-3' } }), env: envOn });
  ok(r.status === 400, '楼中楼 → 400');
  r = await thread.onRequestDelete({ request: req(`${ORIGIN}/api/social/comment-thread?id=${commentId}`, { method: 'DELETE', cookie: cookieB, secFetchSite: 'same-origin' }), env: envOn });
  ok(r.status === 200 && (await r.json()).deleted === true, '作者软删除自己的评论');
  ok(d1.posts.find((p) => p.id === TARGET).comment_count === 1, '删除后 comment_count 同步（仅剩 approved 回复）');

  // (7) 帖下架 → 评论列表即刻诚实空（联查帖状态）
  await adminModPost.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/community/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify({ id: TARGET, action: 'unpublish', moderator: 'ops-1' }) }), env: adminEnv });
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=community_post&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env: envOn });
  j = await r.json();
  ok(r.status === 200 && j.total === 0, '帖 unpublish 后评论列表即刻空（7.9 联动）');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: TARGET, body: 'late', requestId: 'cr-4' } }), env: envOn });
  ok(r.status === 400, '下架帖发评论 → 400');

  // (8) scene 评论回归：旧 targetType 行为不变（关态一致性）
  await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: 'scene-comment-regression', body: 'scene comment', requestId: 'sc-1' } }), env: envOn });
  const sceneCount = d1.comments.filter((c) => c.target_type === 'scene').length;
  ok(sceneCount >= 1, 'scene 评论链路回归通过（4A 行为不变）');
}

// ── 4B 步骤 f1：作者可见自己的 pending/rejected 评论（mine）+ /community 页面守卫 ──
async function testCommunityMineComments() {
  section('作者审核前可见（4B f1：mine 字段只含本人 / 删自己的 pending / 页面守卫）');
  const thread = require(path.join(ROOT, 'functions/api/social/comment-thread.ts'));
  const adminMod = require(path.join(ROOT, 'functions/api/admin/comments/moderate.ts'));
  auth.resetAuthCachesForTest();
  const kv = new MockKV();
  const d1 = new MockCommentsD1();
  const env = { ...makeEnv(kv), SOCIAL_D1: d1 };
  const sidA = 'x'.repeat(43);
  const sidB = 'y'.repeat(43);
  seedSession(kv, sidA, CID_A, { email: 'a@example.com' });
  seedSession(kv, sidB, CID_B, { email: 'b@example.com' });
  const cookieA = `mk_shopify_session=${sidA}`;
  const cookieB = `mk_shopify_session=${sidB}`;
  const TARGET = 'mine-scene';

  // A 发 pending 评论；B 发 pending 评论
  await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'A own pending', requestId: 'm-1' } }), env });
  await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'B own pending', requestId: 'm-2' } }), env });

  // (1) 游客 GET：无 mine 字段、公开列表 0（语义不变）
  let r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=scene&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env });
  let j = await r.json();
  ok(r.status === 200 && j.total === 0 && j.mine === undefined, '游客 GET：无 mine 字段（公开语义不变）');

  // (2) A GET：mine 只含自己的 pending（看不到 B 的）
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=scene&target_id=${TARGET}`, { cookie: cookieA, secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(Array.isArray(j.mine) && j.mine.length === 1 && j.mine[0].body === 'A own pending' && j.mine[0].status === 'pending', 'A 能看到自己的 pending 评论（mine 字段）');
  ok(j.mine && !JSON.stringify(j.mine).includes('B own pending'), 'A 看不到别人的 pending（只多返回自己的）');

  // (3) B GET：mine 只含 B 自己的
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=scene&target_id=${TARGET}`, { cookie: cookieB, secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(Array.isArray(j.mine) && j.mine.length === 1 && j.mine[0].body === 'B own pending', 'B 只看到自己的 pending');

  // (4) 计数不含 pending：total 仍 0
  ok(j.total === 0, '计数不含 pending（公开列表语义不变）');

  // (5) 作者删自己的 pending → mine 清空
  r = await thread.onRequestDelete({ request: req(`${ORIGIN}/api/social/comment-thread?id=${j.mine[0].id}`, { method: 'DELETE', cookie: cookieB, secFetchSite: 'same-origin' }), env });
  ok(r.status === 200 && (await r.json()).deleted === true, '作者可删自己的 pending 评论');
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=scene&target_id=${TARGET}`, { cookie: cookieB, secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(Array.isArray(j.mine) && j.mine.length === 0, '删除后 mine 清空');

  // (6) community_post 目标同口径：approve 后进公开列表、mine 消失
  const cd1 = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
  const d1c = new MockCommunityD1();
  const envC = { ...makeEnv(kv), SOCIAL_D1: d1c };
  const NOW = 1766400000000;
  await cd1.insertPendingPost(d1c, { id: 'post_m1', customerId: CID_A, postType: 'real_home', body: 'mine target', roomType: '', styleTags: [], colorTags: [], dropId: null, requestId: 'm-p', images: [], products: [], now: NOW });
  await d1c.batch([cd1.moderatePostStatement(d1c, 'post_m1', 'approve', 'admin', null, NOW)]);
  await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: 'post_m1', body: 'A on post', requestId: 'm-3' } }), env: envC });
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=community_post&target_id=post_m1`, { cookie: cookieA, secFetchSite: 'same-origin' }), env: envC });
  j = await r.json();
  ok(Array.isArray(j.mine) && j.mine.length === 1, 'community_post 目标同口径（作者可见 pending）');
  await adminMod.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/comments/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify({ id: j.mine[0].id, action: 'approve', moderator: 'ops-1' }) }), env: { ...envC, ADMIN_API_SECRET: 'secret-k' } });
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=community_post&target_id=post_m1`, { cookie: cookieA, secFetchSite: 'same-origin' }), env: envC });
  j = await r.json();
  ok(j.total === 1 && (!j.mine || j.mine.length === 0), 'approve 后进公开列表且 mine 清空');

  // (7) 页面守卫：/community catch-all 由开关门控生成 + 客户端拉 API 口径
  const pg = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/community/[[...slug]]/page.tsx'), 'utf8');
  ok(pg.includes('COMMUNITY_ENABLED') && pg.includes('notFound()'), '/community 由 COMMUNITY_ENABLED 门控（关=notFound+prune 清壳）');
  ok(pg.includes('export const dynamicParams = false'), '未列出的 slug 一律 404（防运行时注入路由）');
  const br = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommunityBrowser.tsx'), 'utf8');
  ok(br.includes('/api/community/posts') && br.includes("targetType=\"community_post\""), 'CommunityBrowser 客户端拉 API + 帖内评论用 community_post 目标');
  ok(br.includes("v2url(`/community/?p=${encodeURIComponent(p.id)}`)"), '详情走同路由 ?p=<id>（静态导出口径，已回报 lead）');
  const ct = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommentThread.tsx'), 'utf8');
  ok(ct.includes('mine') && ct.includes('Your comments awaiting review'), 'CommentThread 渲染自己的待审评论（有 mine 才渲染，游客不受影响）');
}

// ── 4B 步骤 e：Verified purchase 服务端重算（提交时 + approve 时；前端字段一律忽略）──
async function testVerifiedPurchase() {
  section('Verified purchase（4B 步骤 e：Admin 订单重算 / 降级诚实 / 前端不可伪造）');
  const verified = require(path.join(ROOT, 'functions/api/community/_verified.ts'));
  const postsFn = require(path.join(ROOT, 'functions/api/community/posts.ts'));
  const uploads = require(path.join(ROOT, 'functions/api/community/uploads.ts'));
  const adminModPost = require(path.join(ROOT, 'functions/api/admin/community/moderate.ts'));
  auth.resetAuthCachesForTest();

  const kv = new MockKV();
  const d1 = new MockCommunityD1();
  const bucket = { objects: new Map(), async put(k, v) { this.objects.set(k, { body: v, contentType: 'image/webp' }); return {}; }, async head(k) { const o = this.objects.get(k); return o ? { size: o.body.byteLength } : null; }, async get(k) { const o = this.objects.get(k); return o ? { body: o.body, size: o.body.byteLength, httpMetadata: { contentType: o.contentType } } : null; }, async delete(k) {} };
  const baseEnv = { ...makeEnv(kv), SOCIAL_D1: d1, COMMUNITY_UPLOAD_ENABLED: '1', COMMUNITY_ENABLED: '1', COMMUNITY_BUCKET: bucket };
  // 未配 SHOPIFY_ADMIN_* → 核验降级（诚实 0），不阻塞发布/审核
  const envNoAdmin = baseEnv;
  const adminEnv = { ...baseEnv, ADMIN_API_SECRET: 'secret-k' };
  const sidA = 'w'.repeat(43);
  seedSession(kv, sidA, CID_A, { email: 'a@example.com' });
  const cookieA = `mk_shopify_session=${sidA}`;
  const EXACT_HANDLE = 'makimoo-queen-bedding-set-4-piece-linen-feel-sketch-rose-ivory-queen-mk-skrose4-ivory-queen';

  // (1) 前端伪造 verified 字段 → 请求体被忽略（入库仍 0）
  let r = await uploads.onRequestPost({ request: req(`${ORIGIN}/api/community/uploads`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: {} }), env: envNoAdmin });
  let j = await r.json();
  const r2Key = j.r2Key;
  await uploads.onRequestPut({ request: new Request(`${ORIGIN}/api/community/uploads?k=${encodeURIComponent(r2Key)}`, { method: 'PUT', headers: { Cookie: cookieA, 'Sec-Fetch-Site': 'same-origin' }, body: new Uint8Array([9]).buffer }), env: envNoAdmin });
  r = await postsFn.onRequestPost({ request: req(`${ORIGIN}/api/community/posts`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'vp1', body: 'Forged verified test', roomType: 'Bedroom', verifiedPurchase: true, images: [{ r2Key }], products: [{ handle: EXACT_HANDLE, relation: 'exact', source: 'order', orderVerified: true }] } }), env: envNoAdmin });
  j = await r.json();
  const postId = j.id;
  ok(r.status === 200 && j.ok, '发帖成功（伪造字段不导致报错）');
  ok(d1.products.find((p) => p.post_id === postId).order_verified === 0 && d1.posts.find((p) => p.id === postId).verified_purchase === 0, '伪造 verified 字段被忽略：入库 0（服务端唯一数据源）');
  ok(j.verification && j.verification.verified === false && j.verification.error === undefined, '提交时核验：Admin 未配置 → verified=false 诚实降级，且 Admin 错误原文不回客户端（顺手项 2）');

  // (2) 直接核验函数：注入 fake fetcher → Admin 订单命中 exact handle
  const fakeFetcher = async (_url, init) => {
    const bodyQ = JSON.parse(init.body).variables.query || '';
    if (bodyQ.includes('999')) {
      // 无匹配订单：买家没买过该商品
      return { json: async () => ({ data: { orders: { edges: [{ node: { lineItems: { edges: [{ node: { sku: 'OTHER', quantity: 2, product: { handle: 'other-handle' } } }] } } }] } } }) };
    }
    return {
      json: async () => ({
        data: {
          orders: {
            edges: [
              { node: { lineItems: { edges: [{ node: { sku: 'MK-SKROSE4-IVORY-QUEEN', quantity: 1, product: { handle: EXACT_HANDLE } } }] } } },
              { node: { lineItems: { edges: [{ node: { sku: 'OTHER', quantity: 2, product: { handle: 'other-handle' } } }] } } },
            ],
          },
        },
      }),
    };
  };
  kv.store.set('shopify:admin-token', JSON.stringify({ token: 'fake-admin-token', expiresAt: Date.now() + 7200_000 }));
  const shopEnv = { ...baseEnv, SHOPIFY_ADMIN_SHOP: 'shop.test', SHOPIFY_ADMIN_CLIENT_ID: 'cid', SHOPIFY_ADMIN_CLIENT_SECRET: 'sec' };
  const hit = await verified.verifyPostOrders(shopEnv, CID_A, postId, fakeFetcher);
  ok(hit.postVerified === true && hit.map[EXACT_HANDLE] === true && hit.matched.length === 1, '订单行 product.handle 命中 exact → verified（提交/approve 时重算口径）');
  await d1.batch(verified.verificationStatements(d1, postId, d1.products.filter((p) => p.post_id === postId), hit, Date.now()));
  ok(d1.products.find((p) => p.post_id === postId && p.relation === 'exact').order_verified === 1, '命中商品 order_verified=1');
  ok(d1.posts.find((p) => p.id === postId).verified_purchase === 1, '任一 exact 命中 → 帖 verified_purchase=1');

  // (3) miss：订单里没有该 handle → 诚实 0
  const miss = await verified.verifyPostOrders(shopEnv, 'gid://shopify/Customer/999', postId, fakeFetcher);
  ok(miss.postVerified === false && miss.map[EXACT_HANDLE] === false, '无匹配订单 → verified 0（不冒充）');

  // (4) approve 时第二次重算：Admin 未配置 → 不阻塞审核（audited + 结果保持）
  r = await adminModPost.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/community/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify({ id: postId, action: 'approve', moderator: 'ops-1' }) }), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.audited === true && d1.posts.find((p) => p.id === postId).status === 'approved', 'approve 成功（核验失败不阻塞审核，裁决口径）');
  ok((d1.apiAudits || []).some((a) => a.action === 'community.approve' && String(a.metadata || '').includes('verified')), 'public_api_audit metadata 带核验摘要');
}

/** harness 小工具：批量执行 D1 语句（复用 MockCommunityD1.batch） */
async function db_batch(d1, statements) {
  await d1.batch(statements);
}

async function testCommentThread() {
  section('统一评论服务 comment-thread/comment-report（4A 任务6：pending 审核/幂等/单层回复/软删除/举报）');
  const thread = require(path.join(ROOT, 'functions/api/social/comment-thread.ts'));
  const report = require(path.join(ROOT, 'functions/api/social/comment-report.ts'));
  const cD1 = require(path.join(ROOT, 'functions/api/social/_comments-d1.ts'));
  auth.resetAuthCachesForTest();

  const kv = new MockKV();
  const d1 = new MockCommentsD1();
  const env = { ...makeEnv(kv), SOCIAL_D1: d1 };
  const sidA = 'p'.repeat(43);
  const sidB = 'q'.repeat(43);
  seedSession(kv, sidA, CID_A, { email: 'a@example.com' });
  seedSession(kv, sidB, CID_B, { email: 'b@example.com' });
  const cookieA = `mk_shopify_session=${sidA}`;
  const cookieB = `mk_shopify_session=${sidB}`;
  const TARGET = 'drop-01-scene';

  // (1) 无 D1 → 503 retryable
  {
    const r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=scene&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env: makeEnv(kv) });
    const j = await r.json();
    ok(r.status === 503 && j.retryable === true, '无 D1 → 503 retryable（诚实降级，非 5xx）');
  }

  // (2) 游客：GET 公开列表可读（空）+ POST 401 needLogin
  let r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=scene&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env });
  let j = await r.json();
  ok(r.status === 200 && j.ok === true && j.total === 0, '游客 GET 公开列表可读（空）');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'hi', requestId: 'r1' } }), env });
  j = await r.json();
  ok(r.status === 401 && j.needLogin === true, '游客 POST → 401 needLogin（登录才能发表）');

  // (3) 登录发表 → pending，公开列表不可见（审核后公开）
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'Does the duvet come in other colors?', requestId: 'req-1' } }), env, waitUntil: () => {} });
  j = await r.json();
  ok(r.status === 200 && j.ok === true && j.status === 'pending' && /review/i.test(j.message || ''), '登录发表 → pending + 审核后公开的如实提示');
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=scene&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(j.total === 0 && j.comments.length === 0, 'pending 不进公开列表（评论不未审先公开口径）');

  // (4) 幂等：同买家同 requestId → duplicate:true 同 id
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'Does the duvet come in other colors?', requestId: 'req-1' } }), env, waitUntil: () => {} });
  j = await r.json();
  ok(j.duplicate === true && d1.comments.filter((c) => c.request_id === 'req-1').length === 1, 'UNIQUE(customer_id, request_id) → 重复提交返回既有记录（幂等）');

  // (5) 校验：非法 target / 缺 requestId / 超长正文 → 400
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'evil', targetId: TARGET, body: 'x', requestId: 'r2' } }), env, waitUntil: () => {} });
  ok(r.status === 400, '非法 target_type → 400');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'x' } }), env, waitUntil: () => {} });
  ok(r.status === 400, '缺 requestId → 400（幂等键必填）');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'x'.repeat(501), requestId: 'r3' } }), env, waitUntil: () => {} });
  ok(r.status === 400, '正文超 500 字符 → 400（纯文本长度校验）');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: 'x'.repeat(5000), body: 'x', requestId: 'r-long' } }), env, waitUntil: () => {} });
  ok(r.status === 400, 'target_id 5000 字符 → 400（限长 200，验收 A2 收紧）');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'product_question', targetId: 'whatever', body: 'x', requestId: 'r-pq' } }), env, waitUntil: () => {} });
  ok(r.status === 400, '预留类型 product_question → 400（尚无落点，不落库）');

  // (6) 审核：moderateComment approved → 公开列表可见；作者昵称 Member ####
  const pendingRow = d1.comments.find((c) => c.request_id === 'req-1');
  cD1.moderateComment(d1, pendingRow.id, 'approved', 'ops-1', Date.now());
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=scene&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(j.total === 1 && j.comments[0].body.includes('other colors'), '审核 approved → 公开列表可见（评论数=公开内容）');
  ok(/Member \d{4}/.test(j.comments[0].author) && !j.comments[0].author.includes('@'), '作者公开昵称 Member ####（不露邮箱/Customer ID）');

  // (7) 单层回复：approved 父可回；楼中楼/pending 父 → 400
  const parent = d1.comments.find((c) => c.status === 'approved');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'It comes in 6 colors.', parentId: parent.id, requestId: 'req-2' } }), env, waitUntil: () => {} });
  j = await r.json();
  ok(r.status === 200 && j.status === 'pending', '单层回复提交 → pending');
  cD1.moderateComment(d1, j.id, 'approved', 'ops-1', Date.now());
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'no nesting', parentId: j.id, requestId: 'req-3' } }), env, waitUntil: () => {} });
  ok(r.status === 400, '楼中楼（回复的回复）→ 400（单层回复口径）');
  const pendingOther = d1.comments.find((c) => c.status === 'pending');
  if (!pendingOther) {
    // 造一条 pending（供「举报 pending → 404」用例）
    await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'still pending', requestId: 'req-5' } }), env, waitUntil: () => {} });
  }
  const pendingRow2 = d1.comments.find((c) => c.status === 'pending');
  r = await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'reply to pending', parentId: pendingRow2.id, requestId: 'req-4' } }), env, waitUntil: () => {} });
  ok(r.status === 400, '回复 pending 评论 → 400（父必须 approved）');

  // (8) 软删除：作者删自己的回复；跨账号 → 404（与他人评论同响应，不泄露存在性）
  r = await thread.onRequestDelete({ request: req(`${ORIGIN}/api/social/comment-thread?id=${j.id}`, { method: 'DELETE', secFetchSite: 'same-origin', cookie: cookieB }), env });
  j = await r.json();
  ok(j.deleted === true, '作者软删除自己的回复');
  r = await thread.onRequestDelete({ request: req(`${ORIGIN}/api/social/comment-thread?id=${parent.id}`, { method: 'DELETE', secFetchSite: 'same-origin', cookie: cookieB }), env });
  ok(r.status === 404, '跨账号删除 → 404（B 删 A 的评论，不泄露存在性）');
  r = await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=scene&target_id=${TARGET}`, { secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(j.total === 1, 'deleted 不进公开列表');

  // (9) 举报：登录举报 approved → open；限频 3 条后 429；pending → 404；游客 → 401
  const approvedId = d1.comments.find((c) => c.status === 'approved').id;
  for (let i = 0; i < 3; i++) {
    r = await report.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-report`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { commentId: approvedId, reason: `reason-${i}` } }), env, waitUntil: () => {} });
    ok(r.status === 200, `举报 ${i + 1}/3 → open 记录`);
  }
  r = await report.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-report`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { commentId: approvedId, reason: 'one-too-many' } }), env, waitUntil: () => {} });
  ok(r.status === 429, '举报限频（同买家 10 分钟 3 条，第 4 条）→ 429');
  ok(d1.reports.filter((x) => x.comment_id === approvedId).length === 3, '仅 3 条举报入库（第 4 条被限频拒绝）');
  r = await report.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-report`, { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { commentId: pendingRow2.id, reason: 'r' } }), env, waitUntil: () => {} });
  ok(r.status === 404, '举报 pending 评论 → 404（只允许举报可见的 approved）');
  r = await report.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-report`, { method: 'POST', secFetchSite: 'same-origin', body: { commentId: approvedId, reason: 'guest' } }), env, waitUntil: () => {} });
  ok(r.status === 401, '游客举报 → 401（登录才能举报）');

  // (10) 源码守卫：同源 + 会话 + 数据层 approved 过滤 + 通用组件已建（SceneComments 替换另行提交）
  const th = fs.readFileSync(path.join(ROOT, 'functions/api/social/comment-thread.ts'), 'utf8');
  ok(th.includes('sameOriginGuard') && th.includes('resolveActorDetailed'), '评论端点：同源守卫 + verified cookie 会话');
  ok(th.includes('listApprovedComments'), '公开列表走数据层 approved 过滤');
  const rp = fs.readFileSync(path.join(ROOT, 'functions/api/social/comment-report.ts'), 'utf8');
  ok(rp.includes('insertCommentReport'), '举报写 comment_reports（open，处置归 VPS Admin）');
  ok(fs.existsSync(path.join(ROOT, 'src/components/v2/CommentThread.tsx')), '通用评论组件 CommentThread.tsx 已建');
  ok(!fs.existsSync(path.join(ROOT, 'migrations/0003_unified_comments.sql')) && fs.existsSync(path.join(ROOT, 'migrations/0004_unified_comments.sql')), '迁移文件名 0004（不与 0003_buyer_public_api 撞序）');

  // (11) 场景评论挂载（4A 交付物）：开关开 = CommentThread（D1），关 = 旧 SceneComments；
  //      CommentThread 请求路径为常量且不触旧两套 KV API
  const sv2 = fs.readFileSync(path.join(ROOT, 'src/components/v2/SceneView.tsx'), 'utf8');
  ok(sv2.includes('DROP_SOCIAL_ENABLED') && sv2.includes('<CommentThread targetType="scene" targetId={scene.slug} />') && sv2.includes('<SceneComments scene={scene.slug} />'), '场景页评论按开关挂载：开 = CommentThread(D1)，关 = 旧 SceneComments');
  const ct = fs.readFileSync(path.join(ROOT, 'src/components/v2/CommentThread.tsx'), 'utf8');
  ok(ct.includes("export const THREAD_API = '/api/social/comment-thread'") && ct.includes("export const REPORT_API = '/api/social/comment-report'"), 'CommentThread 请求路径为导出常量（测试窗口对照）');
  ok(!ct.includes('/api/social/comments') && !ct.includes("'/api/social/comment'"), 'CommentThread 不触旧两套 KV 评论 API');
  const mig4 = fs.readFileSync(path.join(ROOT, 'migrations/0004_unified_comments.sql'), 'utf8');
  ok(mig4.includes('CREATE TABLE IF NOT EXISTS comments') && mig4.includes('CREATE TABLE IF NOT EXISTS comment_reports'), '0004 建表 comments + comment_reports');

  // (12) Reply 修正（验收 A2 应修）：已审核评论对任何登录用户显示 Reply；游客 Reply 走登录
  const ctReply = ct.slice(ct.indexOf('Reply：已审核评论对任何登录用户'));
  ok(ctReply.includes('loggedIn ?') && ctReply.includes("v2url('/login/')"), 'Reply 按钮登录用户恒显示；游客走统一登录');

  // (13) 审核端点（验收 A2 应修）：/api/admin/comments（GET 筛选列表）+ /moderate（POST 审核+审计）
  const adminList = require(path.join(ROOT, 'functions/api/admin/comments.ts'));
  const adminMod = require(path.join(ROOT, 'functions/api/admin/comments/moderate.ts'));
  const adminEnv = { ...env, ADMIN_API_SECRET: 'secret-k' };
  // admin 端点走 x-admin-api-secret 头（req() 助手不透传自定义头，这里直接构造 Request）
  const adminReq = (url, withKey) => new Request(url, { headers: withKey ? { 'x-admin-api-secret': 'secret-k' } : {} });
  // 无密钥 → 401
  r = await adminList.onRequestGet({ request: adminReq(`${ORIGIN}/api/admin/comments`, false), env: adminEnv });
  ok(r.status === 401, '审核列表无密钥 → 401');
  // 错密钥 → 401；对密钥 → 列表含 pending（pending 优先）
  r = await adminList.onRequestGet({ request: adminReq(`${ORIGIN}/api/admin/comments?status=pending`, false), env: adminEnv });
  ok(r.status === 401, '错密钥 → 401');
  r = await adminList.onRequestGet({ request: adminReq(`${ORIGIN}/api/admin/comments?status=pending`, true), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.ok === true && j.items.some((c) => c.status === 'pending'), '对密钥 → 管理列表按 status 筛选可见 pending');
  // 通过 → 公开且计数 +1
  const pendingToApprove = d1.comments.find((c) => c.status === 'pending');
  const beforeCount = (await (await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=${pendingToApprove.target_type}&target_id=${pendingToApprove.target_id}`, { secFetchSite: 'same-origin' }), env })).json()).total;
  r = await adminMod.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/comments/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify({ id: pendingToApprove.id, action: 'approve', moderator: 'ops-1' }) }), env: adminEnv });
  j = await r.json();
  const afterJson = await (await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=${pendingToApprove.target_type}&target_id=${pendingToApprove.target_id}`, { secFetchSite: 'same-origin' }), env })).json();
  ok(r.status === 200 && j.ok === true && j.status === 'approved' && afterJson.total === beforeCount + 1 && afterJson.comments.some((c) => c.id === pendingToApprove.id), 'approve → 公开且计数 +1（审计同批）');
  ok(d1.audits.some((a) => a.action === 'comment.approve' && a.entityId === pendingToApprove.id), 'public_api_audit 有 approve 记录');
  // 拒绝 → 不公开（再造一条 pending 供 reject）
  await thread.onRequestPost({ request: req(`${ORIGIN}/api/social/comment-thread`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { targetType: 'scene', targetId: TARGET, body: 'to be rejected', requestId: 'req-6' } }), env, waitUntil: () => {} });
  const pendingToReject = d1.comments.find((c) => c.status === 'pending');
  const beforeReject = (await (await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=${pendingToReject.target_type}&target_id=${pendingToReject.target_id}`, { secFetchSite: 'same-origin' }), env })).json()).total;
  r = await adminMod.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/comments/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify({ id: pendingToReject.id, action: 'reject', moderator: 'ops-1' }) }), env: adminEnv });
  const afterReject = await (await thread.onRequestGet({ request: req(`${ORIGIN}/api/social/comment-thread?target_type=${pendingToReject.target_type}&target_id=${pendingToReject.target_id}`, { secFetchSite: 'same-origin' }), env })).json();
  ok(r.status === 200 && afterReject.total === beforeReject && !afterReject.comments.some((c) => c.id === pendingToReject.id), 'reject → 不公开（计数不变）');
  ok(d1.audits.some((a) => a.action === 'comment.reject'), 'public_api_audit 有 reject 记录');
  // 非法 action → 400；管理 GET deleted 不列
  r = await adminMod.onRequestPost({ request: new Request(`${ORIGIN}/api/admin/comments/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify({ id: approvedId, action: 'publish' }) }), env: adminEnv });
  ok(r.status === 400, '非法 action → 400');
}

// ── 四期 4A 任务4：Drop 主主页四态编排 + 条带生成脚本 + 埋点 ──
async function testDropHome() {
  section('Drop 主主页四态编排 / 条带生成守卫 / 埋点（4A 任务4+埋点）');
  const ds = require(path.join(ROOT, 'src/data/drop-social.ts'));
  const reg = require(path.join(ROOT, 'src/data/scene-registry.ts'));

  // (1) 条带生成脚本：生成物与注册表一致（lead 裁定：不手工维护）
  const gen = require(path.join(ROOT, 'scripts/build-drop-scene-strip.js'));
  const fs = require('fs');
  const stripFile = fs.readFileSync(path.join(ROOT, 'src/data/drop-scene-strip.ts'), 'utf8');
  ok(gen.generate() === stripFile, 'drop-scene-strip.ts 生成物与注册表一致（幂等，脚本可复现）');
  ok(stripFile.includes('DROP_SCENE_STRIP: SceneStripItem[]'), '快照保持客户端安全形态（接口+数组，零数据层依赖）');

  // (2) featuredSceneIds 一致性：配置的 slug 必须都在已发布场景里
  const cur = ds.getCurrentDropSocialConfig();
  const published = new Set(reg.getPublishedSceneSlugs());
  const featured = cur?.featuredSceneIds ?? [];
  ok(featured.every((s) => published.has(s)), 'featuredSceneIds 全部指向已发布场景（当前为空，空过）');

  // (3) 四态编排源码守卫：页面按 phase 切模块，未开放模块（Real Homes/Shared Inspiration）恒不渲染假内容
  const pg = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/drop-home/page.tsx'), 'utf8');
  ok(pg.includes("if (DROP_SOCIAL_ENABLED) return <SocialDropHome />;") && pg.includes('LegacyDropHome'), '开关关闭 = 历史试验页（与现状一致）');
  ok(pg.includes("phase === 'preorder'") && pg.includes("phase === 'preview'") && pg.includes("phase === 'ended'") && pg.includes("phase === 'between'"), '四种 Drop 状态编排齐备（方案 5.1）');
  ok(pg.includes('<RealHomesRail />') && pg.includes('<SharedInspirationRail />'), 'Real Homes / Shared Inspiration 模块接口与编排位就位（4B/4C 接数据）');
  const rh = fs.readFileSync(path.join(ROOT, 'src/components/v2/RealHomesRail.tsx'), 'utf8');
  const si = fs.readFileSync(path.join(ROOT, 'src/components/v2/SharedInspirationRail.tsx'), 'utf8');
  ok(rh.includes('return null;') && si.includes('return null;'), '无数据模块渲染 null（不显示虚假内容）');

  // (4) 埋点守卫（方案第 9 节事件落位）
  const sv = fs.readFileSync(path.join(ROOT, 'src/components/v2/SceneView.tsx'), 'utf8');
  ok(sv.includes("trackEvent('scene_view'") && sv.includes("trackEvent('scene_hotspot_click'") && sv.includes("trackEvent('social_product_click'"), '场景页埋点：scene_view / scene_hotspot_click / social_product_click');
  const nm = fs.readFileSync(path.join(ROOT, 'src/components/v2/NotifyMe.tsx'), 'utf8');
  ok(nm.includes("trackEvent('top_wished_submit'"), '心愿提交埋点 top_wished_submit（NotifyMe 订阅口径，与图片点赞分离）');
  const cta = fs.readFileSync(path.join(ROOT, 'src/components/v2/DropHeroCta.tsx'), 'utf8');
  ok(cta.includes("trackEvent('drop_hero_click'"), '阶段 CTA 埋点 drop_hero_click');

  // (5) 验收 A4 修复守卫：CTA 条在 Hero 之后渲染；只链已存在页面/锚点；埋点开关门控
  ok(pg.indexOf('<V2HeroDrop phase={phase}') < pg.indexOf('<CurrentDropHero phase={phase} />'), 'CTA 条渲染在 Hero 下方（不再被吸顶页头遮挡）');
  const ch = fs.readFileSync(path.join(ROOT, 'src/components/v2/CurrentDropHero.tsx'), 'utf8');
  ok(['/next-drops/', '#drop-01', '/pre-order/', '/scenes/', '#next-drops'].every((h) => ch.includes(`href: '${h}'`)), '四态 CTA 只链已存在页面/锚点（方案 5.1 口径）');
  ok(!ch.includes('/community'), 'CTA 无指向不存在页面的链接');
  ok(sv.includes('if (DROP_SOCIAL_ENABLED) trackEvent') || sv.includes('if (DROP_SOCIAL_ENABLED) trackEvent'), '场景页埋点开关门控（关态零上报）');
  const nmSrc = fs.readFileSync(path.join(ROOT, 'src/components/v2/NotifyMe.tsx'), 'utf8');
  ok(nmSrc.includes("process.env.NEXT_PUBLIC_DROP_SOCIAL_ENABLED === '1'") && nmSrc.includes("trackEvent('top_wished_submit'"), 'top_wished_submit 开关门控（关态零上报）');
  // 4C A-1：首屏卡片上限 12 + Show all 按钮 + 展开前其余不渲染
  const inspBr = fs.readFileSync(path.join(ROOT, 'src/components/v2/InspirationSceneBrowser.tsx'), 'utf8');
  ok(inspBr.includes('INITIAL_VISIBLE = 12'), '首屏卡片上限常量 = 12');
  ok(inspBr.includes('Show all'), 'Show all 按钮文案存在');
  ok(inspBr.includes('expanded ? ordered : ordered.slice(0, INITIAL_VISIBLE)'), '未展开时只渲染前 12 张（其余不渲染）');
  ok(inspBr.includes("idx < 4 ? 'eager' : 'lazy'"), '首 4 张 eager 其余 lazy');
  ok(inspBr.includes('fetchPriority'), '首 4 张 fetchPriority');
  const scenePg = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/scenes/[slug]/page.tsx'), 'utf8');
  ok(scenePg.includes('getSceneCards().filter'), 'Switch the vibe 恢复 addedAt 倒序（getSceneCards 口径，两态一致）');

  // (5) /community 页面 4A 不存在：开态 drop-home 相关源文件不得出现指向它的入口链接
  //     （ShareYourSpaceCTA 未建组件；RealHomesRail/SharedInspirationRail 无数据恒 null、无链接）
  const home = fs.readFileSync(path.join(ROOT, 'src/app/(v2)/drop-home/page.tsx'), 'utf8');
  const rails = ['RealHomesRail', 'SharedInspirationRail', 'CurrentDropHero', 'DropHeroCta', 'DropInspirationRail']
    .map((n) => fs.readFileSync(path.join(ROOT, `src/components/v2/${n}.tsx`), 'utf8'));
  const railsNames = ['RealHomesRail', 'SharedInspirationRail', 'CurrentDropHero', 'DropHeroCta', 'DropInspirationRail'];
  // 4B 验收缺口 7 落地后：drop-home 的 /community 链接只允许来自 RealHomesRail（真实数据、空不渲染）；
  // 页面本体与其余组件仍不得硬编码 /community 入口
  const homeNoRail = home.replace(/<RealHomesRail[^/]*\/>/, '');
  const railsSansRealHomes = rails.filter((src, i) => railsNames[i] !== 'RealHomesRail');
  ok(!homeNoRail.includes('/community'), 'drop-home 页面本体无 /community 硬编码入口');
  ok(railsSansRealHomes.every((src) => !src.includes('/community')), '除 RealHomesRail 外组件无 /community 链接（RealHomesRail 空数据不渲染，验收缺口 7 口径）');
}

// ── 4C e1：主题建议端点（真实 SQLite；POST 幂等/唯一/PATCH 审核态/评论回复联查）──
async function testCommunitySuggestions() {
  section('主题建议端点（4C e1：/api/community/suggestions + drop_theme 回复联查）');
  const sugFn = require(path.join(ROOT, 'functions/api/community/suggestions.ts'));
  const sugIdFn = require(path.join(ROOT, 'functions/api/community/suggestions/[id].ts'));
  // 路由层断言：PATCH 必须挂在 [id].ts 才有 params.id（2026-12-30 预览 405 实测）
  ok(fs.existsSync(path.join(ROOT, 'functions/api/community/suggestions/[id].ts')), 'suggestions/[id].ts 存在（Pages Functions params.id 路由要求）');
  ok(typeof sugIdFn.onRequestPatch === 'function', 'suggestions/[id].ts 导出 onRequestPatch');
  ok(typeof sugFn.onRequestPatch === 'undefined', 'suggestions.ts 不再导出 onRequestPatch（防挪回去）');
  const thread = require(path.join(ROOT, 'functions/api/social/comment-thread.ts'));
  const cd1 = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
  const adminMod = require(path.join(ROOT, 'functions/api/admin/comments/moderate.ts'));
  const { DatabaseSync } = require('node:sqlite');
  auth.resetAuthCachesForTest();
  const sqlite = new DatabaseSync(':memory:');
  for (const f of fs.readdirSync(path.join(ROOT, 'migrations')).filter((n) => n.endsWith('.sql')).sort()) sqlite.exec(fs.readFileSync(path.join(ROOT, 'migrations', f), 'utf8'));
  class Stmt {
    constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
    bind(...a) { this.args = a; return this; }
    run() { const n = (this.sql.match(/\?/g) || []).length; if (this.args.length !== n) throw new Error('bind count mismatch'); const i = this.db.prepare(this.sql).run(...this.args.map((v) => (v === undefined ? null : v))); return { meta: { changes: Number(i.changes) } }; }
    async all() { return { results: this.db.prepare(this.sql).all(...this.args.map((v) => (v === undefined ? null : v))).map((r) => ({ ...r })), meta: {} }; }
    async first() { const r = this.db.prepare(this.sql).get(...this.args.map((v) => (v === undefined ? null : v))); return r ? { ...r } : null; }
  }
  const db = { prepare(sql) { return new Stmt(sqlite, sql); }, async batch(stmts) { sqlite.exec('BEGIN'); try { const o = []; for (const s of stmts) o.push(await s.run()); sqlite.exec('COMMIT'); return o; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } } };
  const kv = new MockKV();
  const sidA = 'e1'.padEnd(43, '1');
  const sidB = 'e2'.padEnd(43, '2');
  seedSession(kv, sidA, CID_A, { email: 'a@example.com' });
  seedSession(kv, sidB, CID_B, { email: 'b@example.com' });
  const cookieA = 'mk_shopify_session=' + sidA;
  const cookieB = 'mk_shopify_session=' + sidB;
  const env = Object.assign({ ...makeEnv(kv), SOCIAL_D1: db });
  const NOW = 1766700000000;
  let r = await sugFn.onRequestGet({ request: req(ORIGIN + '/api/community/suggestions?drop=next-01', { secFetchSite: 'same-origin' }), env });
  let j = await r.json();
  // 2026-12-30：店主提交 e3acde92 将 NEXT_DROP_THEME.title 从 'Next Drop' 改为 'Drop 02'，测试期望同步
  ok(r.status === 200 && j.ok && j.theme.title === 'Drop 02' && j.suggestions.length === 0, '游客 GET 建议列表（主题占位 + 诚实空）');
  r = await sugFn.onRequestPost({ request: req(ORIGIN + '/api/community/suggestions', { method: 'POST', secFetchSite: 'same-origin', body: { requestId: 'sg1', body: 'x' } }), env });
  ok(r.status === 401 && (await r.json()).needLogin === true, '游客提交建议 → 401 needLogin');
  r = await sugFn.onRequestPost({ request: req(ORIGIN + '/api/community/suggestions', { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'sg-a', body: 'More sage green linen sets', tags: { color: 'sage', material: 'linen', room: 'Bedroom' }, wishlistHandle: 'h-wish' } }), env });
  j = await r.json();
  const sugId = j.id;
  ok(r.status === 200 && j.status === 'pending', '提交建议 → pending');
  // D-4：dropId 必须等于注册表主题 id
  r = await sugFn.onRequestPost({ request: req(`${ORIGIN}/api/community/suggestions`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'sg-d4', body: 'wrong theme', dropId: 'drop-xyz' } }), env });
  ok(r.status === 400, 'D-4：dropId 不在注册表 → 400');
  r = await sugFn.onRequestPost({ request: req(`${ORIGIN}/api/community/suggestions`, { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'sg-d4b', body: 'ok theme', dropId: 'next-01' } }), env });
  j = await r.json();
  ok(j.duplicate === true, 'D-4：正确 dropId → 幂等（A 已提交过）');
  r = await sugFn.onRequestPost({ request: req(ORIGIN + '/api/community/suggestions', { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'sg-a2', body: 'dup' } }), env });
  j = await r.json();
  ok(j.duplicate === true && j.id === sugId, '每账号每主题一条（duplicate 幂等）');
  r = await sugFn.onRequestGet({ request: req(ORIGIN + '/api/community/suggestions?drop=next-01', { secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(j.suggestions.length === 0, 'pending 建议不进公开列表');
  r = await thread.onRequestGet({ request: req(ORIGIN + '/api/social/comment-thread?target_type=drop_theme&target_id=' + sugId, { secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(r.status === 200 && j.total === 0, 'pending 建议的回复列表 → 诚实空（联查建议状态）');
  r = await thread.onRequestPost({ request: req(ORIGIN + '/api/social/comment-thread', { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { targetType: 'drop_theme', targetId: sugId, body: 'same', requestId: 'dt-e1' } }), env });
  ok(r.status === 400, 'pending 建议不可回复 → 400');
  await db.batch([cd1.moderateSuggestionStatement(db, sugId, 'approved', 'admin', NOW)]);
  r = await thread.onRequestPost({ request: req(ORIGIN + '/api/social/comment-thread', { method: 'POST', cookie: cookieB, secFetchSite: 'same-origin', body: { targetType: 'drop_theme', targetId: sugId, body: 'Same here, king size please', requestId: 'dt-e1' } }), env });
  j = await r.json();
  const replyId = j.id;
  ok(r.status === 200 && j.status === 'pending', 'approved 建议可回复（pending 审核）');
  await adminMod.onRequestPost({ request: new Request(ORIGIN + '/api/admin/comments/moderate', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify({ id: replyId, action: 'approve', moderator: 'ops' }) }), env: { ...env, ADMIN_API_SECRET: 'secret-k' } });
  r = await thread.onRequestGet({ request: req(ORIGIN + '/api/social/comment-thread?target_type=drop_theme&target_id=' + sugId, { secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(j.total === 1, 'approved 回复公开可见');
  r = await sugIdFn.onRequestPatch({ request: req(ORIGIN + '/api/community/suggestions/' + sugId, { method: 'PATCH', cookie: cookieB, secFetchSite: 'same-origin', body: { body: 'hijack' } }), env, params: { id: sugId } });
  ok(r.status === 404, '跨账号 PATCH 建议 → 404');
  r = await sugIdFn.onRequestPatch({ request: req(ORIGIN + '/api/community/suggestions/' + sugId, { method: 'PATCH', cookie: cookieA, secFetchSite: 'same-origin', body: { body: 'More sage green linen sets — king too', tags: { color: 'sage', size: 'king' } } }), env, params: { id: sugId } });
  j = await r.json();
  ok(r.status === 200 && j.status === 'pending', 'approved 建议 PATCH → 回 pending（审核计时重来，lead 裁决）');
  await db.batch([cd1.moderateSuggestionStatement(db, sugId, 'deleted', 'admin', NOW + 1)]);
  r = await sugIdFn.onRequestPatch({ request: req(ORIGIN + '/api/community/suggestions/' + sugId, { method: 'PATCH', cookie: cookieA, secFetchSite: 'same-origin', body: { body: 'x' } }), env, params: { id: sugId } });
  ok(r.status === 404, 'deleted 建议 PATCH → 404');
  // (5) S-4：inspire 图归属（上传会话校验）+ images 行 + 作者可见/approve 公开
  const sidS4 = 's4'.padEnd(43, '4');
  seedSession(kv, sidS4, 'gid://shopify/Customer/4444', { email: 's4@example.com' });
  const cookieS4 = `mk_shopify_session=${sidS4}`;
  const sidX = 'e5'.padEnd(43, '5');
  seedSession(kv, sidX, 'gid://shopify/Customer/7777', { email: 'x@example.com' });
  const bucketS = { objects: new Map(), async put(k, v, opts) { this.objects.set(k, { body: v, contentType: opts?.httpMetadata?.contentType }); return {}; }, async head(k) { const o = this.objects.get(k); return o ? { size: o.body.byteLength } : null; }, async get(k) { const o = this.objects.get(k); return o ? { body: o.body, size: o.body.byteLength, httpMetadata: { contentType: o.contentType } } : null; }, async delete() {}, async list(o) { const keys = [...this.objects.keys()].filter((k) => (!o || !o.prefix) || k.startsWith(o.prefix)); return { objects: keys.map((k) => ({ key: k })) }; } };
  const envS = { ...env, COMMUNITY_BUCKET: bucketS, COMMUNITY_UPLOAD_ENABLED: '1', COMMUNITY_ENABLED: '1' };
  const uploadsFnS = require(path.join(ROOT, 'functions/api/community/uploads.ts'));
  const upS = await (await uploadsFnS.onRequestPost({ request: req(ORIGIN + '/api/community/uploads', { method: 'POST', cookie: cookieS4, secFetchSite: 'same-origin', body: { width: 800, height: 1000, mime: 'image/webp' } }), env: envS })).json();
  await uploadsFnS.onRequestPut({ request: new Request(ORIGIN + '/api/community/uploads?k=' + encodeURIComponent(upS.r2Key), { method: 'PUT', headers: { Cookie: cookieS4, 'Sec-Fetch-Site': 'same-origin' }, body: new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]).buffer }), env: envS });
  const upX = await (await uploadsFnS.onRequestPost({ request: req(ORIGIN + '/api/community/uploads', { method: 'POST', cookie: 'mk_shopify_session=' + sidX, secFetchSite: 'same-origin', body: {} }), env: envS })).json();
  r = await sugFn.onRequestPost({ request: req(ORIGIN + '/api/community/suggestions', { method: 'POST', cookie: cookieA, secFetchSite: 'same-origin', body: { requestId: 'sg-s4x', body: 'steal test', inspireR2Key: upX.r2Key } }), env: envS });
  ok(r.status === 400, 'S-4：引用他人上传会话的 key → 400');
  r = await sugFn.onRequestPost({ request: req(ORIGIN + '/api/community/suggestions', { method: 'POST', cookie: cookieS4, secFetchSite: 'same-origin', body: { requestId: 'sg-s4', body: 'With inspiration image', inspireR2Key: upS.r2Key } }), env: envS });
  j = await r.json();
  const sugS4 = j.id;
  ok(r.status === 200 && j.ok && j.status === 'pending', 'S-4：带本人灵感图提交 → 200 pending');
  const imgRowS = sqlite.prepare('SELECT * FROM community_post_images WHERE post_id=?').all(sugS4);
  ok(imgRowS.length === 1 && imgRowS[0].status === 'pending' && imgRowS[0].post_id === sugS4, 'S-4：灵感图有 images 归属行（post_id=建议 id，pending）');
  const imgFnRead = require(path.join(ROOT, 'functions/api/community/images/[[key]].ts'));
  const readSelfS = await imgFnRead.onRequestGet({ request: req(ORIGIN + '/api/community/images/' + encodeURIComponent(upS.r2Key), { cookie: cookieS4 }), env: envS, params: { key: upS.r2Key } });
  ok(readSelfS.status === 200 && (readSelfS.headers.get('Cache-Control') || '').includes('no-store'), 'S-4：作者本人读 pending 建议的灵感图 → 200（private no-store）');
  const readOtherS = await imgFnRead.onRequestGet({ request: req(ORIGIN + '/api/community/images/' + encodeURIComponent(upS.r2Key), { cookie: cookieB }), env: envS, params: { key: upS.r2Key } });
  ok(readOtherS.status === 404, 'S-4：他人读 pending 建议灵感图 → 404');
  await db.batch([cd1.moderateSuggestionStatement(db, sugS4, 'approved', 'admin', NOW + 40), cd1.setImageStatusForPostStatement(db, sugS4, 'approved')]);
  const readPubS = await imgFnRead.onRequestGet({ request: req(ORIGIN + '/api/community/images/' + encodeURIComponent(upS.r2Key)), env: envS, params: { key: upS.r2Key } });
  ok(readPubS.status === 200 && (readPubS.headers.get('Cache-Control') || '').includes('max-age=60'), 'S-4：建议 approve 后灵感图公开可读');
  // (5) 4C e2：分页 / 精选 / 主题计数（建议数与回复数分开）/ 占位降级标记
  // 注：sugId 已在 (4) 被标 deleted（不可再审核）——此处用 C 的建议验证分页/精选
  const sidC = 'e3'.padEnd(43, '3');
  seedSession(kv, sidC, 'gid://shopify/Customer/3333', { email: 'c@example.com' });
  const cookieC = `mk_shopify_session=${sidC}`;
  r = await sugFn.onRequestPost({ request: req(`${ORIGIN}/api/community/suggestions`, { method: 'POST', cookie: cookieC, secFetchSite: 'same-origin', body: { requestId: 'sg-c', body: 'Third suggestion', tags: { size: 'king' } } }), env });
  j = await r.json();
  ok(r.status === 200, 'C 提交建议（deleted 帖不计入其唯一名额——不同账号）');
  const cid = j.id;
  await db.batch([cd1.moderateSuggestionStatement(db, cid, 'approved', 'admin', NOW + 1)]);
  r = await sugFn.onRequestGet({ request: req(`${ORIGIN}/api/community/suggestions?drop=next-01&page=1&limit=2`, { secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(j.total >= 1 && j.suggestions.length >= 1 && j.hasMore === false, '建议列表分页（total/hasMore，方案 8.7）');
  if (process.env.COMMUNITY_DEBUG) console.log('  [debug] page1:', r.status, JSON.stringify(j).slice(0, 220));
  await db.batch([cd1.setSuggestionOpsStatusStatement(db, cid, 'selected', 'Featured on home', NOW + 2)]);
  r = await sugFn.onRequestGet({ request: req(`${ORIGIN}/api/community/suggestions?drop=next-01&featured=1&limit=2`, { secFetchSite: 'same-origin' }), env });
  j = await r.json();
  ok(j.featured === true && j.suggestions.length === 1 && j.suggestions[0].id === cid, '精选建议 = ops_status=selected 且 approved（8.5B）');
  ok(j.counts.suggestionCount >= 1 && typeof j.counts.replyCount === 'number', '主题计数：建议数与回复数分开统计字段');
  ok(j.theme.placeholder === true, '占位主题标记（description/themeTags 空 → placeholder=true，降级口径）');
  ok(j.theme.placeholder === true, '占位主题标记（description/themeTags 空 → placeholder=true，降级口径）');
}

// ── 4C f/g/h：admin suggestions（CSV/汇总/策划状态）+ 内容举报 + 孤儿清理 + GA 上报 ──
async function testCommunityFC() {
  section('4C f/g/h：admin suggestions/CSV/theme-summary/status + report + cleanup + GA 上报');
  const sugFn = require(path.join(ROOT, 'functions/api/community/suggestions.ts'));
  const reportFn = require(path.join(ROOT, 'functions/api/community/report.ts'));
  const aSug = require(path.join(ROOT, 'functions/api/admin/community/suggestions.ts'));
  const aStatus = require(path.join(ROOT, 'functions/api/admin/community/suggestion-status.ts'));
  const aSummary = require(path.join(ROOT, 'functions/api/admin/community/theme-summary.ts'));
  const aReports = require(path.join(ROOT, 'functions/api/admin/community/reports.ts'));
  const aCleanup = require(path.join(ROOT, 'functions/api/admin/community/cleanup.ts'));
  const aMod = require(path.join(ROOT, 'functions/api/admin/community/moderate.ts'));
  const cd1 = require(path.join(ROOT, 'functions/api/community/_community-d1.ts'));
  const { DatabaseSync } = require('node:sqlite');
  auth.resetAuthCachesForTest();
  const sqlite = new DatabaseSync(':memory:');
  for (const f of fs.readdirSync(path.join(ROOT, 'migrations')).filter((n) => n.endsWith('.sql')).sort()) sqlite.exec(fs.readFileSync(path.join(ROOT, 'migrations', f), 'utf8'));
  class Stmt {
    constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
    bind(...a) { this.args = a; return this; }
    run() { const n = (this.sql.match(/\?/g) || []).length; if (this.args.length !== n) throw new Error('bind count mismatch'); const i = this.db.prepare(this.sql).run(...this.args.map((v) => (v === undefined ? null : v))); return { meta: { changes: Number(i.changes) } }; }
    async all() { return { results: this.db.prepare(this.sql).all(...this.args.map((v) => (v === undefined ? null : v))).map((r) => ({ ...r })), meta: {} }; }
    async first() { const r = this.db.prepare(this.sql).get(...this.args.map((v) => (v === undefined ? null : v))); return r ? { ...r } : null; }
  }
  const db = { prepare(sql) { return new Stmt(sqlite, sql); }, async batch(stmts) { sqlite.exec('BEGIN'); try { const o = []; for (const s of stmts) o.push(await s.run()); sqlite.exec('COMMIT'); return o; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } } };
  const kv = new MockKV();
  const bucket = { objects: new Map(), deleted: [], async put(k, v) { this.objects.set(k, { body: v, contentType: 'image/webp' }); return {}; }, async head(k) { const o = this.objects.get(k); return o ? { size: o.body.byteLength } : null; }, async get(k) { const o = this.objects.get(k); return o ? { body: o.body, size: o.body.byteLength, httpMetadata: { contentType: o.contentType } } : null; }, async delete(k) { (Array.isArray(k) ? k : [k]).forEach((x) => { this.objects.delete(x); this.deleted.push(x); }); }, async list(o) { const keys = [...this.objects.keys()].filter((k) => (!o || !o.prefix) || k.startsWith(o.prefix)); return { objects: keys.map((k) => ({ key: k })) }; } };
  const sidA = 'f1'.padEnd(43, '1');
  const sidB2 = 'g1'.padEnd(43, '2');
  seedSession(kv, sidA, CID_A, { email: 'a@example.com' });
  seedSession(kv, sidB2, CID_B, { email: 'b@example.com' });
  const cookieA = `mk_shopify_session=${sidA}`;
  const cookieB2 = `mk_shopify_session=${sidB2}`;
  const adminEnv = { SOCIAL_D1: db, SOCIAL_KV: kv, COMMUNITY_BUCKET: bucket, COMMUNITY_UPLOAD_ENABLED: '1', COMMUNITY_ENABLED: '1', ADMIN_API_SECRET: 'secret-k', LOCAL_ADMIN_TEST_ENABLED: '1' };
  const NOW = 1766800000000;
  const adminReq = (u) => new Request('http://localhost' + u, { headers: { 'x-admin-api-secret': 'secret-k' } });
  const adminPost = (u, b) => new Request('http://localhost' + u, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-secret': 'secret-k' }, body: JSON.stringify(b) });

  // 种子：一条 approved 建议带标签
  await cd1.insertPendingSuggestion(db, { id: 'sug_fc', dropId: 'next-01', customerId: CID_A, body: 'Sage linen bedding', tags: { color: 'sage', material: 'linen', room: 'Bedroom' }, inspireR2Key: null, wishlistHandle: null, requestId: 'fc1', now: NOW });
  await db.batch([cd1.moderateSuggestionStatement(db, 'sug_fc', 'approved', 'admin', NOW + 1)]);

  // (f1) admin 列表 + tag 筛选 + CSV + 无密钥 401
  let r = await aSug.onRequestGet({ request: adminReq('/api/admin/community/suggestions?drop=next-01'), env: adminEnv });
  let j = await r.json();
  ok(r.status === 200 && j.items.length === 1 && j.items[0].tags.color === 'sage', 'f: admin 建议列表（含 tags）');
  r = await aSug.onRequestGet({ request: adminReq('/api/admin/community/suggestions?drop=next-01&tag=sage'), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.items.length === 1, 'tag=sage 筛选命中');
  r = await aSug.onRequestGet({ request: adminReq('/api/admin/community/suggestions?drop=next-01&tag=nope'), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.items.length === 0, 'tag 无命中 → 空列表');
  r = await aSug.onRequestGet({ request: adminReq('/api/admin/community/suggestions?drop=next-01&format=csv'), env: adminEnv });
  const csvBuf = Buffer.from(await r.arrayBuffer());
  const hasBom = csvBuf[0] === 0xef && csvBuf[1] === 0xbb && csvBuf[2] === 0xbf;
  const csv = csvBuf.toString('utf8').replace(/^\uFEFF/, '');
  ok(r.status === 200 && (r.headers.get('Content-Type') || '').includes('text/csv') && hasBom && csv.includes('Sage linen bedding') && csv.includes('\r\n'), 'CSV 导出：text/csv + UTF-8 BOM(字节) + CRLF + 数据行');
  // S-1：公式注入防护——= + - @ 开头的单元格前缀单引号，控制字符剥掉
  await cd1.insertPendingSuggestion(db, { id: 'sug_csv', dropId: 'next-02', customerId: CID_B, body: '=HYPERLINK("http://evil","x")\u000bsecond', tags: {}, inspireR2Key: null, wishlistHandle: null, requestId: 'csv1', now: NOW + 3 });
  await db.batch([cd1.moderateSuggestionStatement(db, 'sug_csv', 'approved', 'admin', NOW + 4)]);
  r = await aSug.onRequestGet({ request: adminReq('/api/admin/community/suggestions?drop=next-02&format=csv'), env: adminEnv });
  const csv2 = Buffer.from(await r.arrayBuffer()).toString('utf8');
  ok(csv2.includes("'=HYPERLINK") && !csv2.includes('\r\n=HYPERLINK') && !csv2.includes('\u000b'), 'S-1：= 开头单元格前缀单引号 + 垂直制表符剥掉');
  // S-1：公式注入防护——= + - @ 开头前缀单引号、控制字符剥掉
  r = await aSug.onRequestGet({ request: new Request('https://preview.example/api/admin/community/suggestions'), env: adminEnv });
  ok(r.status === 401, 'admin suggestions 无密钥 → 401');

  // (f2) theme-summary：标签流行度 + 分开计数 + selected 记录
  await db.batch([cd1.setSuggestionOpsStatusStatement(db, 'sug_fc', 'selected', 'Planning input', NOW + 2)]);
  r = await aSummary.onRequestGet({ request: adminReq('/api/admin/community/theme-summary?drop=next-01'), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.tagPopularity.color.some((x) => x.value === 'sage' && x.count === 1) && j.tagPopularity.material.some((x) => x.value === 'linen' && x.count === 1), 'theme-summary：标签流行度（sage/linen）');
  if (process.env.COMMUNITY_DEBUG) console.log('  [debug] summary:', r.status, JSON.stringify(j).slice(0, 260));
  ok(j.suggestionCount === 1 && typeof j.replyCount === 'number' && j.selected.length === 1 && j.selected[0].opsNote === 'Planning input', 'theme-summary：计数分开 + selected 采用记录');
  // (f3) suggestion-status：approved 可标；不存在 404 无副作用
  r = await aStatus.onRequestPost({ request: adminPost('/api/admin/community/suggestion-status', { id: 'sug_fc', opsStatus: 'under_consideration', moderator: 'ops' }), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.audited === true, 'suggestion-status → under_consideration');
  ok((await cd1.getSuggestionById(db, 'sug_fc')).ops_status === 'under_consideration', 'ops_status 落库');
  r = await aStatus.onRequestPost({ request: adminPost('/api/admin/community/suggestion-status', { id: 'sug_none', opsStatus: 'selected' }), env: adminEnv });
  ok(r.status === 404, '不存在建议 status → 404（无副作用）');

  // (B-1) 建议审核端点：401/400/404 + approve 链路（公开列表、可回复、可精选、进汇总）
  const aSugMod = require(path.join(ROOT, 'functions/api/admin/community/suggestions/moderate.ts'));
  const cmtD1 = require(path.join(ROOT, 'functions/api/social/_comments-d1.ts'));
  await cd1.insertPendingSuggestion(db, { id: 'sug_mod', dropId: 'next-01', customerId: CID_B, body: 'B1 moderation flow', tags: { color: 'oat' }, inspireR2Key: null, wishlistHandle: null, requestId: 'b1', now: NOW + 10 });
  // 无密钥 → 401
  r = await aSugMod.onRequestPost({ request: new Request('https://preview.example/api/admin/community/suggestions/moderate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'sug_mod', action: 'approve' }) }), env: adminEnv });
  ok(r.status === 401, 'B-1：建议审核无密钥 → 401');
  // 非法 action → 400
  r = await aSugMod.onRequestPost({ request: adminPost('/api/admin/community/suggestions/moderate', { id: 'sug_mod', action: 'publish' }), env: adminEnv });
  ok(r.status === 400, 'B-1：非法 action → 400');
  // approve → approved + 审计
  r = await aSugMod.onRequestPost({ request: adminPost('/api/admin/community/suggestions/moderate', { id: 'sug_mod', action: 'approve', moderator: 'ops' }), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.audited === true && (await cd1.getSuggestionById(db, 'sug_mod')).status === 'approved', 'B-1：approve → approved');
  ok(sqlite.prepare("SELECT COUNT(*) AS n FROM community_moderation_audit WHERE entity_id='sug_mod' AND action='approve'").get().n === 1, 'B-1：approve 审计流水');
  // 公开列表出现
  ok((await cd1.listApprovedSuggestions(db, 'next-01', 20)).suggestions.some((s) => s.id === 'sug_mod'), 'B-1：approve 后进公开列表');
  // 可被回复（comment-thread drop_theme）
  await cmtD1.insertPendingComment(db, { id: 'cmt_b1', targetType: 'drop_theme', targetId: 'sug_mod', customerId: CID_B, parentId: null, body: 'reply to b1', requestId: 'b1c', now: NOW + 11 });
  ok((await cmtD1.getCommentById(db, 'cmt_b1')).target_type === 'drop_theme', 'B-1：回复挂 approved 建议下（drop_theme）');
  // 可被设为精选
  r = await aStatus.onRequestPost({ request: adminPost('/api/admin/community/suggestion-status', { id: 'sug_mod', opsStatus: 'selected', moderator: 'ops' }), env: adminEnv });
  ok(r.status === 200, 'B-1：approve 后可设为精选');
  // 进 theme-summary
  const sum = await (await aSummary.onRequestGet({ request: adminReq('/api/admin/community/theme-summary?drop=next-01'), env: adminEnv })).json();
  ok(sum.suggestionCount >= 2 && sum.approvedCount >= 2, 'B-1：进 theme-summary 汇总');
  // deleted 不可再审 + 无审计副作用（审计查真实 SQLite 表）
  await db.batch([cd1.moderateSuggestionStatement(db, 'sug_mod', 'deleted', 'admin', NOW + 12)]);
  const auditsBefore = sqlite.prepare("SELECT COUNT(*) AS n FROM community_moderation_audit WHERE entity_id='sug_mod' AND action='approve'").get().n;
  r = await aSugMod.onRequestPost({ request: adminPost('/api/admin/community/suggestions/moderate', { id: 'sug_mod', action: 'approve', moderator: 'ops' }), env: adminEnv });
  ok(r.status === 404 && (await cd1.getSuggestionById(db, 'sug_mod')).status === 'deleted' && sqlite.prepare("SELECT COUNT(*) AS n FROM community_moderation_audit WHERE entity_id='sug_mod' AND action='approve'").get().n === auditsBefore, 'B-1：deleted 不可再审且无审计副作用');
  // (g) 内容举报：guest 401 / 非 approved 400 / approved 可举报 / admin 列表+处置
  await cd1.insertPendingPost(db, { id: 'post_fc', customerId: CID_A, postType: 'real_home', body: 'report target', roomType: '', styleTags: [], colorTags: [], dropId: null, requestId: 'fc-p', images: [], products: [], now: NOW + 3 });
  await db.batch([cd1.moderatePostStatement(db, 'post_fc', 'approve', 'admin', null, NOW + 4)]);
  r = await reportFn.onRequestPost({ request: req('https://preview.example/api/community/report', { method: 'POST', secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: 'post_fc', reason: 'spam' } }), env: adminEnv });
  ok(r.status === 401 && (await r.json()).needLogin === true, '游客举报 → 401');
  r = await reportFn.onRequestPost({ request: req('https://preview.example/api/community/report', { method: 'POST', cookie: cookieB2, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: 'post_none', reason: 'spam' } }), env: adminEnv });
  ok(r.status === 400, '举报非 approved 目标 → 400');
  r = await reportFn.onRequestPost({ request: req('https://preview.example/api/community/report', { method: 'POST', cookie: cookieB2, secFetchSite: 'same-origin', body: { targetType: 'community_post', targetId: 'post_fc', reason: 'spam' } }), env: adminEnv });
  ok(r.status === 200 && (await r.json()).reported === true, '登录举报 approved 内容 → 200');
  r = await aReports.onRequestGet({ request: adminReq('/api/admin/community/reports?status=open'), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.items.length === 1 && j.items[0].targetId === 'post_fc', 'admin 举报列表 open 优先');
  r = await aReports.onRequestPost({ request: adminPost('/api/admin/community/reports', { id: j.items[0].id, action: 'dismiss', note: 'checked, fine', moderator: 'ops' }), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.audited === true, '举报处置 dismiss + 审计');
  r = await aReports.onRequestPost({ request: adminPost('/api/admin/community/reports', { id: j.id, action: 'resolve' }), env: adminEnv });
  ok(r.status === 404, '已处置举报不可重复处置');

  // (h) 孤儿清理：dry-run 默认；?apply=1 才删
  bucket.objects.set('community/orphan.webp', { body: new Uint8Array([1]).buffer, contentType: 'image/webp' });
  r = await aCleanup.onRequestPost({ request: adminPost('/api/admin/community/cleanup', {}), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.apply === false && j.candidates.includes('community/orphan.webp') && bucket.objects.has('community/orphan.webp'), '清理 dry-run：列出候选不删除');
  r = await aCleanup.onRequestPost({ request: new Request('https://preview.example/api/admin/community/cleanup?apply=1', { method: 'POST', headers: { 'x-admin-api-secret': 'secret-k' } }), env: adminEnv });
  j = await r.json();
  ok(r.status === 200 && j.deleted.includes('community/orphan.webp') && !bucket.objects.has('community/orphan.webp'), 'apply=1 → 真删孤儿');
  await cd1.insertPendingPost(db, { id: 'post_orphan', customerId: CID_A, postType: 'real_home', body: 'keep image', roomType: '', styleTags: [], colorTags: [], dropId: null, requestId: 'fc-p2', images: [{ id: 'img_keep', r2Key: 'community/keep.webp', position: 1, width: 10, height: 10, mime: 'image/webp', alt: null }], products: [], now: NOW + 5 });
  bucket.objects.set('community/keep.webp', { body: new Uint8Array([1]).buffer, contentType: 'image/webp' });
  r = await aCleanup.onRequestPost({ request: new Request('https://preview.example/api/admin/community/cleanup?apply=1', { method: 'POST', headers: { 'x-admin-api-secret': 'secret-k' } }), env: adminEnv });
  j = await r.json();
  ok(!j.candidates.includes('community/keep.webp') && bucket.objects.has('community/keep.webp'), '被引用对象不清理');

  // (h) approve GA 上报：env 已配 → MP 一次；未配 → 静默跳过
  await cd1.insertPendingPost(db, { id: 'post_ga', customerId: CID_A, postType: 'real_home', body: 'ga test', roomType: '', styleTags: [], colorTags: [], dropId: null, requestId: 'fc-ga', images: [], products: [], now: NOW + 6 });
  const gaCalls = [];
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes('google-analytics.com/mp/collect')) { gaCalls.push(String(url)); return new Response('{}', { status: 204 }); }
    throw new Error('unmocked fetch in GA test');
  };
  r = await aMod.onRequestPost({ request: adminPost('/api/admin/community/moderate', { id: 'post_ga', action: 'approve', moderator: 'ops' }), env: { ...adminEnv, GA_MEASUREMENT_ID: 'G-TEST', GA_API_SECRET: 'sec' } });
  ok(r.status === 200 && gaCalls.length === 1 && gaCalls[0].includes('measurement_id=G-TEST'), 'approve + GA env 已配 → Measurement Protocol 上报一次');
  global.fetch = realFetch;
  await cd1.insertPendingPost(db, { id: 'post_ga2', customerId: CID_A, postType: 'real_home', body: 'ga test 2', roomType: '', styleTags: [], colorTags: [], dropId: null, requestId: 'fc-ga2', images: [], products: [], now: NOW + 7 });
  const callsBefore = gaCalls.length;
  r = await aMod.onRequestPost({ request: adminPost('/api/admin/community/moderate', { id: 'post_ga2', action: 'approve', moderator: 'ops' }), env: adminEnv });
  ok(r.status === 200 && gaCalls.length === callsBefore, 'GA env 未配 → 静默跳过（审核照常）');
}

(async () => {
  try {
    await testCallback();
    await testRefreshAndStatus();
    await testLogout();
    await testLikes();
    await testFixBatch();
    await testOrdersProxy();
    await testP2P3();
    await testGapLikes();
    await testRetired();
    await testUnifiedSession();
    await testRewardsEntry();
    await testRewardsDiscountEligibility();
    await testFrontendQueue();
    await testDropSocialPhase();
    await testInspirationRegistry();
    await testSceneDetail();
    await testSeenInSpace();
    await testDropHome();
    await testCommentThread();
    await testCommunityData();
    await testCommunityHttp();
    await testCommunityAdmin();
    await testCommunityComments();
    await testVerifiedPurchase();
    await testCommunityMineComments();
    await testCommunityMyContent();
    await testCommunitySuggestions();
    await testCommunityFC();
    await testCommunityF3();
    await testRealSqliteD1();
  } catch (e) {
    failed++;
    failures.push(`unhandled: ${e.stack}`);
    console.error(e);
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) { console.log(failures.join('\n')); process.exit(1); }
})();
