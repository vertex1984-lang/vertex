/**
 * Shopify Customer Accounts 统一登录 —— 共享服务端工具（P0，2026-12-15 起）。
 *
 * 安全口径（lead 2026-12-15 拍板，全部强制）：
 * - 会话 = 随机 32 字节 opaque sessionId（base64url 43 字符）+ KV 服务端记录；
 *   cookie 只存 sid，Shopify access/refresh token 只存 KV，绝不进浏览器存储/页面。
 * - 旧 mk_session HS256 JWT 不再通过任何鉴权：含 '.' 的 JWT 被格式校验直接拒绝；
 *   OTP 邮箱验证码登录整体退役（P0 起唯一入口 = Shopify Customer Accounts）。
 * - customerId 一律来自服务端会话（Customer Account API customer.id），
 *   绝不接受前端传入的身份参数。
 * - OAuth：Authorization Code + PKCE(S256)，state 同时落 KV（10 分钟、单次消费）
 *   与 HttpOnly cookie 双绑定（防 login CSRF / session swapping）；
 *   returnTo 只允许站内路径（防 open redirect）；id_token 走 JWKS 验签
 *   （iss/aud/exp/nonce），customerId 仍经 Customer Account API 获取。
 * - 登录态写接口必须过 sameOriginGuard（_cors.ts）；本目录响应不带
 *   Access-Control-Allow-Origin:*（同源专用，authJson）。
 * - 唯一买家身份 = verified Shopify customerId。旧 OTP/legacy uid 会话一律拒绝
 *   并清理，不作为 authenticated fallback；旧数据只在 P3 经审核迁移。
 *
 * 留空降级：SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID / SOCIAL_KV / discovery 缺失时，
 * start/callback 302 回 /account/?auth=unconfigured|unavailable，status 恒 200
 * loggedIn:false，绝不裸 500。
 */
import type { SocialEnv } from '../social/_shared';

/** 全站统一 UA（discovery/token/GraphQL/JWKS 所有出站 fetch；不记录任何 token） */
export const OUTBOUND_UA = 'MakimooCustomerAccounts/1.0 (+https://makimoohome.com)';

export interface ShopifyAuthEnv extends SocialEnv {
  SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID?: string;
  /** 例：shop.makimoohome.com（不带协议） */
  SHOPIFY_SHOP_DOMAIN?: string;
  /** 仅本地自测：覆盖 discovery URL（mock Shopify）。生产不配置。 */
  SHOPIFY_DISCOVERY_URL?: string;
  SHOPIFY_CA_DISCOVERY_URL?: string;
}

export const SHOPIFY_SESSION_COOKIE = 'mk_shopify_session';
export const OAUTH_STATE_COOKIE = 'mk_oauth_state';
export const SESSION_TTL_SEC = 30 * 24 * 3600;
export const STATE_TTL_SEC = 600;
const OAUTH_STATE_PREFIX = 'oauth:';
const SHOPIFY_SESSION_PREFIX = 'shsess:';
/** customerId ↔ email 映射 + 登录审计（P3 迁移依据；只增不删） */
const AUTHMAP_PREFIX = 'authmap:';

export interface ShopifySession {
  customerId: string;
  email: string;
  displayName?: string;
  accessToken: string;
  refreshToken?: string;
  /** 最新 id_token：仅 KV 服务端保存，logout 时作 id_token_hint（Shopify 官方 required）。
   *  绝不进 localStorage/日志/分析；refresh 返回新 id_token 时同步更新。 */
  idToken?: string;
  /** epoch ms；提前 60s 视为过期并刷新 */
  expiresAt: number;
  createdAt: string;
}

/** 统一操作者：仅 Shopify Customer Accounts 会话；id = customerId，即 KV 归属 key */
export interface Actor {
  provider: 'shopify';
  /** Shopify customerId（gid 原样，来自 Customer Account API customer.id） */
  id: string;
  customerId: string;
  email: string;
}

// ── 随机 / PKCE ──

export function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomId(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return base64url(arr);
}

export async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomId(64); // 86 字符，符合 RFC 7636 43–128
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
}

/** 站内路径白名单：仅允许以单个 '/' 开头的相对路径，防 open redirect */
export function sanitizeReturnTo(raw: string | null | undefined): string {
  const fallback = '/account/';
  if (!raw) return fallback;
  const v = raw.trim();
  if (v.length > 200) return fallback;
  if (!v.startsWith('/') || v.startsWith('//')) return fallback;
  if (v.includes('\\') || v.includes('://') || /[\r\n]/.test(v)) return fallback;
  return v;
}

// ── 同源 JSON（本目录专用，不带 ACAO:*）──

export function authJson(
  data: unknown,
  init: { status?: number; headers?: Record<string, string>; setCookies?: string[] } = {}
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(init.headers || {}),
  });
  for (const c of init.setCookies || []) headers.append('Set-Cookie', c);
  return new Response(JSON.stringify(data), { status: init.status ?? 200, headers });
}

export function redirect(location: string, setCookies: string[] = [], status = 302): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const c of setCookies) headers.append('Set-Cookie', c);
  return new Response(null, { status, headers });
}

// ── Discovery（openid-configuration + customer-account-api，isolate 级缓存 10 分钟）──

export interface ShopifyDiscovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  end_session_endpoint?: string;
  jwks_uri: string;
  graphql_api: string;
  /** OIDC discovery 声明支持 iss 授权响应参数时，callback 必须校验 iss 查询参数（mix-up 防护） */
  authorization_response_iss_parameter_supported?: boolean;
}

let discoveryCache: { at: number; cacheKey: string; data: ShopifyDiscovery } | null = null;
let jwksCache: { at: number; uri: string; keys: JsonWebKey[] } | null = null;

/** 仅本地自测：清空 isolate 级 discovery/JWKS 缓存，避免 mock/配置串用 */
export function resetAuthCachesForTest(): void {
  discoveryCache = null;
  jwksCache = null;
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': OUTBOUND_UA } });
  if (!res.ok) throw new Error(`discovery ${res.status}`);
  return res.json();
}

export async function shopifyDiscovery(env: ShopifyAuthEnv): Promise<ShopifyDiscovery> {
  const shop = (env.SHOPIFY_SHOP_DOMAIN || 'shop.makimoohome.com').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const oidcUrl = env.SHOPIFY_DISCOVERY_URL || `https://${shop}/.well-known/openid-configuration`;
  const caUrl = env.SHOPIFY_CA_DISCOVERY_URL || `https://${shop}/.well-known/customer-account-api`;
  const cacheKey = `${oidcUrl}|${caUrl}`;
  if (discoveryCache && discoveryCache.cacheKey === cacheKey && Date.now() - discoveryCache.at < 10 * 60 * 1000) {
    return discoveryCache.data;
  }
  // 两个 discovery 都必须运行时成功：CA discovery 失败/缺 graphql_api 即抛错 →
  // start/callback 走 unavailable 可重试降级，绝不硬编码猜测 API 域名/版本。
  const [oidc, ca] = await Promise.all([fetchJson(oidcUrl), fetchJson(caUrl)]);
  if (!oidc.authorization_endpoint || !oidc.token_endpoint || !oidc.issuer || !oidc.jwks_uri) throw new Error('discovery incomplete');
  const graphql = ca.graphql_api || ca.graphqlApi;
  if (!graphql) throw new Error('customer-account-api discovery incomplete');
  const data: ShopifyDiscovery = {
    issuer: oidc.issuer,
    authorization_endpoint: oidc.authorization_endpoint,
    token_endpoint: oidc.token_endpoint,
    end_session_endpoint: oidc.end_session_endpoint,
    jwks_uri: oidc.jwks_uri,
    graphql_api: graphql,
    authorization_response_iss_parameter_supported:
      oidc.authorization_response_iss_parameter_supported === true,
  };
  discoveryCache = { at: Date.now(), cacheKey, data };
  return data;
}

// ── Cookie ──

export function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== name) continue;
    // 畸形值（如坏百分号序列）按 cookie 缺失处理：绝不抛 URI malformed（=500）
    try {
      return decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

/** opaque sid 格式：base64url(32B)=43 字符；旧 JWT 含 '.' 必然不匹配 → 自动失效 */
export function isOpaqueSid(v: string | null): v is string {
  return !!v && /^[A-Za-z0-9_-]{43}$/.test(v);
}

export function shopifySessionCookieHeader(sid: string): string {
  return `${SHOPIFY_SESSION_COOKIE}=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL_SEC}`;
}

export function clearShopifySessionCookieHeader(): string {
  return `${SHOPIFY_SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function oauthStateCookieHeader(state: string): string {
  return `${OAUTH_STATE_COOKIE}=${state}; Path=/api/shopify-auth; HttpOnly; Secure; SameSite=Lax; Max-Age=${STATE_TTL_SEC}`;
}

export function clearOauthStateCookieHeader(): string {
  return `${OAUTH_STATE_COOKIE}=; Path=/api/shopify-auth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

// ── OAuth state（KV 10 分钟 + 单次消费）──

export interface OauthStateRecord {
  verifier: string;
  nonce: string;
  returnTo: string;
  createdAt: number;
  origin: string;
}

export async function saveOauthState(env: ShopifyAuthEnv, state: string, rec: OauthStateRecord): Promise<void> {
  await env.SOCIAL_KV!.put(`${OAUTH_STATE_PREFIX}${state}`, JSON.stringify(rec), { expirationTtl: STATE_TTL_SEC });
}

/** 校验并立即消费（单次）；任何不匹配/过期/重放 → null（调用方 400 拒绝） */
export async function consumeOauthState(request: Request, env: ShopifyAuthEnv, state: string): Promise<OauthStateRecord | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(state)) return null;
  if (readCookie(request, OAUTH_STATE_COOKIE) !== state) return null;
  const key = `${OAUTH_STATE_PREFIX}${state}`;
  const rec = await env.SOCIAL_KV!.get<OauthStateRecord>(key, 'json');
  if (!rec) return null; // 不存在 / TTL 过期 / 已消费（重放）
  await env.SOCIAL_KV!.delete(key);
  if (Date.now() - rec.createdAt > STATE_TTL_SEC * 1000) return null;
  return rec;
}

// ── ID token 验签（discovery JWKS；iss/aud/exp/nonce 全校验，绝不只 decode）──
// jwksCache 统一在上方 Discovery 区声明（按实际 jwks_uri 缓存，10 分钟 TTL）

async function fetchJwks(uri: string): Promise<JsonWebKey[]> {
  if (jwksCache && jwksCache.uri === uri && Date.now() - jwksCache.at < 10 * 60 * 1000) return jwksCache.keys;
  const data = await fetchJson(uri);
  if (!Array.isArray(data?.keys)) throw new Error('jwks invalid');
  jwksCache = { at: Date.now(), uri, keys: data.keys };
  return data.keys;
}

function decodeJwtPart(part: string): any {
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

/**
 * 校验 id_token：RS256/ES256 签名（JWKS kid 匹配）+ iss/aud/exp/iat/nonce。
 * customerId 不取 id_token claims——仍按交接经 Customer Account API customer.id 获取；
 * id_token 验签用于确认本次 code 交换确属本客户端发起的登录事务。
 */
export async function verifyIdToken(
  env: ShopifyAuthEnv,
  disc: ShopifyDiscovery,
  idToken: string | undefined,
  expectedNonce: string
): Promise<void> {
  if (!idToken) throw new Error('id_token missing');
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('id_token malformed');
  const header = decodeJwtPart(parts[0]);
  const payload = decodeJwtPart(parts[1]);
  if (header.alg !== 'RS256' && header.alg !== 'ES256') throw new Error('id_token alg rejected');
  const keys = await fetchJwks(disc.jwks_uri);
  const jwk = keys.find((k: any) => k.kid === header.kid && k.kty);
  if (!jwk) throw new Error('id_token kid not found');
  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    header.alg === 'RS256'
      ? { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
      : { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify']
  );
  const sigB64 = parts[2].replace(/-/g, '+').replace(/_/g, '/');
  const sigBin = atob(sigB64 + '='.repeat((4 - (sigB64.length % 4)) % 4));
  const sig = Uint8Array.from(sigBin, (c) => c.charCodeAt(0));
  const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const sigValid =
    header.alg === 'RS256'
      ? await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, data)
      : await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, data);
  if (!sigValid) throw new Error('id_token signature invalid');
  const now = Math.floor(Date.now() / 1000);
  const issuer = disc.issuer.replace(/\/+$/, '');
  if (typeof payload.iss !== 'string' || payload.iss.replace(/\/+$/, '') !== issuer) {
    throw new Error('id_token issuer mismatch');
  }
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID)) throw new Error('id_token audience mismatch');
  if (typeof payload.exp !== 'number' || payload.exp < now - 30) throw new Error('id_token expired');
  if (typeof payload.iat === 'number' && payload.iat > now + 300) throw new Error('id_token iat in future');
  if (!expectedNonce || payload.nonce !== expectedNonce) throw new Error('id_token nonce mismatch');
}

// ── Shopify 会话（KV；token 刷新）──

export async function createShopifySession(env: ShopifyAuthEnv, sess: ShopifySession): Promise<string> {
  const sid = randomId(32);
  await env.SOCIAL_KV!.put(`${SHOPIFY_SESSION_PREFIX}${sid}`, JSON.stringify(sess), { expirationTtl: SESSION_TTL_SEC });
  return sid;
}

export async function deleteShopifySession(request: Request, env: ShopifyAuthEnv): Promise<void> {
  const sid = readCookie(request, SHOPIFY_SESSION_COOKIE);
  if (isOpaqueSid(sid) && env.SOCIAL_KV) await env.SOCIAL_KV.delete(`${SHOPIFY_SESSION_PREFIX}${sid}`);
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  error?: string;
}

export async function shopifyTokenRequest(env: ShopifyAuthEnv, tokenEndpoint: string, params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': OUTBOUND_UA },
    body: new URLSearchParams({
      client_id: env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID || '',
      ...params,
    }).toString(),
  });
  const data = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !data.access_token) {
    const err = new Error(`token exchange failed (${res.status})`) as Error & {
      oauthError?: string;
      httpStatus?: number;
    };
    err.oauthError = typeof data.error === 'string' ? data.error : undefined;
    err.httpStatus = res.status;
    throw err;
  }
  return data;
}

/** 会话读取结果：ok=有效；none=无/无效/已撤销；degraded=临时故障（会话保留，可重试） */
export type ShopifySessionRead =
  | { status: 'ok'; sid: string; sess: ShopifySession }
  | { status: 'none' }
  | { status: 'degraded' };

/**
 * 读会话；临期/过期用 refresh_token 刷新（public client：client_id 即可）。
 * 错误分型（lead 2026-12-15 硬口径）：
 * - 仅 token endpoint 明确 invalid_grant / invalid_token / revoked（永久失效）才删会话；
 * - fetch 抛错、5xx、discovery 失败、KV put 失败等临时故障 → degraded，保留会话可重试；
 * - 旋转保护：refresh 失败判永久前重读 KV——若记录已被并发请求旋转
 *   （refreshToken 改变），采用最新记录而不是误删；refresh 成功写回前同样重读，
 *   不覆盖更新的并发结果。KV 无原子 CAS，此为重读收敛而非锁，文档明示。
 */
export async function readShopifySessionDetailed(
  request: Request,
  env: ShopifyAuthEnv,
  opts: { refresh?: boolean } = {}
): Promise<ShopifySessionRead> {
  if (!env.SOCIAL_KV) return { status: 'none' };
  const sid = readCookie(request, SHOPIFY_SESSION_COOKIE);
  if (!isOpaqueSid(sid)) return { status: 'none' };
  const key = `${SHOPIFY_SESSION_PREFIX}${sid}`;
  let sess: ShopifySession | null;
  try {
    sess = await env.SOCIAL_KV.get<ShopifySession>(key, 'json');
  } catch {
    return { status: 'degraded' }; // KV 读故障：不清 cookie、按可重试降级
  }
  if (!sess || !sess.customerId || !sess.accessToken) return { status: 'none' };
  if (opts.refresh === false || sess.expiresAt - Date.now() > 60_000) {
    return { status: 'ok', sid, sess };
  }
  if (!sess.refreshToken) {
    await env.SOCIAL_KV.delete(key).catch(() => undefined);
    return { status: 'none' };
  }
  let tok: TokenResponse;
  try {
    const disc = await shopifyDiscovery(env);
    tok = await shopifyTokenRequest(env, disc.token_endpoint, {
      grant_type: 'refresh_token',
      refresh_token: sess.refreshToken,
    });
  } catch (e) {
    const err = e as Error & { oauthError?: string; httpStatus?: number };
    const permanent =
      err.httpStatus === 400 &&
      !!err.oauthError &&
      ['invalid_grant', 'invalid_token', 'revoked'].includes(err.oauthError);
    if (!permanent) return { status: 'degraded' }; // 网络/5xx/discovery：保留会话
    // 永久失效判定后重读：并发请求可能已用同一旧 token 成功旋转
    const fresh = await env.SOCIAL_KV.get<ShopifySession>(key, 'json').catch(() => null);
    if (fresh && fresh.refreshToken && fresh.refreshToken !== sess.refreshToken) {
      return { status: 'ok', sid, sess: fresh }; // 收敛到并发刷新结果
    }
    await env.SOCIAL_KV.delete(key).catch(() => undefined);
    return { status: 'none' };
  }
  const next: ShopifySession = {
    ...sess,
    accessToken: tok.access_token!,
    refreshToken: tok.refresh_token || sess.refreshToken,
    idToken: tok.id_token || sess.idToken, // 旋转出的新 id_token 同步更新（logout hint 用最新）
    expiresAt: Date.now() + (tok.expires_in || 7200) * 1000,
  };
  // 写回前重读：若并发已旋转（refreshToken 变化），保留更新记录，不覆盖
  const current = await env.SOCIAL_KV.get<ShopifySession>(key, 'json').catch(() => null);
  if (current && current.refreshToken && current.refreshToken !== sess.refreshToken) {
    return { status: 'ok', sid, sess: current };
  }
  try {
    await env.SOCIAL_KV.put(key, JSON.stringify(next), { expirationTtl: SESSION_TTL_SEC });
  } catch {
    return { status: 'degraded' }; // KV 写失败：旧会话仍在，按可重试降级
  }
  return { status: 'ok', sid, sess: next };
}

/** 兼容包装：只关心有效会话的调用方（logout 等）；degraded/none 都视为无可用会话 */
export async function readShopifySession(
  request: Request,
  env: ShopifyAuthEnv,
  opts: { refresh?: boolean } = {}
): Promise<{ sid: string; sess: ShopifySession } | null> {
  const r = await readShopifySessionDetailed(request, env, opts);
  return r.status === 'ok' ? { sid: r.sid, sess: r.sess } : null;
}

// ── Customer Account API（服务端持有 accessToken）──

export interface ShopifyCustomer {
  id: string;
  email: string;
  displayName?: string;
}

export async function fetchShopifyCustomer(graphqlApi: string, accessToken: string): Promise<ShopifyCustomer> {
  const res = await fetch(graphqlApi, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}`, 'User-Agent': OUTBOUND_UA },
    body: JSON.stringify({
      query: 'query { customer { id displayName firstName lastName emailAddress { emailAddress } } }',
    }),
  });
  const data = (await res.json().catch(() => null)) as any;
  const c = data?.data?.customer;
  if (!res.ok || !c?.id) throw new Error(`customer query failed (${res.status})`);
  return {
    id: String(c.id),
    email: String(c.emailAddress?.emailAddress || ''),
    displayName: c.displayName ? String(c.displayName) : undefined,
  };
}

// ── customerId 映射 / 登录审计（P3 迁移依据；只更新不删除）──

export async function recordAuthMap(env: ShopifyAuthEnv, customerId: string, email: string): Promise<void> {
  if (!env.SOCIAL_KV) return;
  const key = `${AUTHMAP_PREFIX}${customerId}`;
  const prev = await env.SOCIAL_KV.get<{ firstLoginAt?: string }>(key, 'json').catch(() => null);
  await env.SOCIAL_KV.put(key, JSON.stringify({
    customerId,
    email,
    firstLoginAt: prev?.firstLoginAt || new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
    provider: 'shopify-customer-accounts',
  }));
}

// ── 统一 actor：仅 verified Shopify customerId（lead 2026-12-15 最终口径）──
// 旧 OTP/legacy uid 会话一律拒绝、由 me/status 清理 cookie；绝不作为鉴权 fallback。

export interface ActorResolution {
  actor: Actor | null;
  /** true = 会话存在但临时故障（refresh/KV），调用方应返回 503 可重试而非 401 */
  degraded: boolean;
}

export async function resolveActorDetailed(request: Request, env: ShopifyAuthEnv): Promise<ActorResolution> {
  const r = await readShopifySessionDetailed(request, env);
  if (r.status === 'degraded') return { actor: null, degraded: true };
  if (r.status !== 'ok') return { actor: null, degraded: false };
  return {
    actor: {
      provider: 'shopify',
      id: r.sess.customerId,
      customerId: r.sess.customerId,
      email: r.sess.email,
    },
    degraded: false,
  };
}

export async function resolveActor(request: Request, env: ShopifyAuthEnv): Promise<Actor | null> {
  return (await resolveActorDetailed(request, env)).actor;
}
