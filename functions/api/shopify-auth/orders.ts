/**
 * GET /api/shopify-auth/orders —— 订单摘要代理（P1 2026-12-15，统一账号首页）。
 *
 * 身份口径照 P0：仅 verified Shopify 会话（resolveActorDetailed），无 caller-supplied
 * customerId；GraphQL endpoint 只来自 runtime discovery（无硬编码域名/版本兜底）；
 * 出站统一 OUTBOUND_UA。只读端点：不改任何状态。
 *
 * 降级口径照 P0（恒 200、诚实字段，绝不断 500 / 假数据）：
 * - 未配置（无 KV / 无 client id）→ { ok, configured:false, loggedIn:false }
 * - 游客/无会话                  → { ok, loggedIn:false }
 * - 会话存在但 refresh/KV 临时故障 → { ok, loggedIn:false, unavailable:true }（会话保留）
 * - GraphQL/网络/5xx 故障         → { ok, loggedIn:true, unavailable:true }（骨架可渲染）
 * - 正常                          → { ok, loggedIn:true, orders:[...] }（≤10 条摘要）
 *
 * 门户跳转链接（portalUrl）是导航链接（Shopify 托管账号门户），不属于 API 发现来源；
 * 可用 env SHOPIFY_ACCOUNT_PORTAL_URL 覆盖。每单附领导文档 7.2 节的 statusPageUrl
 * （订单状态页深链，仅 https）；字段不被当前 API 形态支持时自动降级查询一次，
 * 该单深链置 null，前端回退门户地址——摘要绝不因单字段整体不可用。
 */
import { corsJson, sameOriginGuard } from '../_cors';
import { shopifyDiscovery, OUTBOUND_UA, readShopifySessionDetailed, type ShopifyAuthEnv } from './_shopify-auth';

interface Env extends ShopifyAuthEnv {
  /** 可选：Shopify 账号门户导航地址（默认 https://account.makimoohome.com） */
  SHOPIFY_ACCOUNT_PORTAL_URL?: string;
}

const PORTAL_URL_DEFAULT = 'https://account.makimoohome.com';

export interface OrderSummary {
  id: string;
  name: string;
  processedAt: string | null;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  totalPrice: string | null;
  currencyCode: string | null;
  /** 订单状态页（领导文档 7.2 节字段）；仅接受 https://，其余置 null */
  statusPageUrl: string | null;
}

const ORDERS_QUERY =
  'query OrdersSummary($first: Int!) { customer { orders(first: $first, reverse: true) { nodes { id name processedAt financialStatus fulfillmentStatus statusPageUrl totalPrice { amount currencyCode } } } } }';

/** 兜底查询：旧 API 形态无 statusPageUrl 字段时使用（保证摘要不因单字段整体不可用） */
const ORDERS_QUERY_NO_STATUS =
  'query OrdersSummary($first: Int!) { customer { orders(first: $first, reverse: true) { nodes { id name processedAt financialStatus fulfillmentStatus totalPrice { amount currencyCode } } } } }';

function mapOrderNode(n: any): OrderSummary {
  const url = typeof n?.statusPageUrl === 'string' && n.statusPageUrl.startsWith('https://') ? n.statusPageUrl : null;
  return {
    id: String(n?.id || ''),
    name: n?.name ? String(n.name) : '',
    processedAt: typeof n?.processedAt === 'string' ? n.processedAt : null,
    financialStatus: n?.financialStatus ? String(n.financialStatus) : null,
    fulfillmentStatus: n?.fulfillmentStatus ? String(n.fulfillmentStatus) : null,
    totalPrice: n?.totalPrice?.amount != null ? String(n.totalPrice.amount) : null,
    currencyCode: n?.totalPrice?.currencyCode ? String(n.totalPrice.currencyCode) : null,
    statusPageUrl: url,
  };
}

export async function fetchOrderSummaries(
  graphqlApi: string,
  accessToken: string,
  first: number
): Promise<OrderSummary[]> {
  const res = await fetch(graphqlApi, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}`, 'User-Agent': OUTBOUND_UA },
    body: JSON.stringify({ query: ORDERS_QUERY, variables: { first } }),
  });
  let data = (await res.json().catch(() => null)) as any;
  // 兜底：statusPageUrl 字段不被当前 API 形态支持 → 用不含该字段的查询重试一次
  const errMsgs: string[] = Array.isArray(data?.errors)
    ? data.errors.map((e: any) => String(e?.message || ''))
    : [];
  if (!res.ok || errMsgs.some((m) => m.includes('statusPageUrl'))) {
    const res2 = await fetch(graphqlApi, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}`, 'User-Agent': OUTBOUND_UA },
      body: JSON.stringify({ query: ORDERS_QUERY_NO_STATUS, variables: { first } }),
    });
    data = (await res2.json().catch(() => null)) as any;
    if (!res2.ok || !data) throw new Error(`orders query failed (${res2.status})`);
  } else if (!res.ok || !data) {
    throw new Error(`orders query failed (${res.status})`);
  }
  const nodes = data?.data?.customer?.orders?.nodes;
  if (!Array.isArray(nodes)) throw new Error(`orders query failed (${res.status})`);
  return nodes.map(mapOrderNode).filter((o: OrderSummary) => !!o.id);
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const portalUrl = (env.SHOPIFY_ACCOUNT_PORTAL_URL || PORTAL_URL_DEFAULT).replace(/\/+$/, '');
  const base = { ok: true, portalUrl } as Record<string, unknown>;

  if (!env.SOCIAL_KV || !env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID) {
    return corsJson({ ...base, loggedIn: false, configured: false });
  }
  const r = await readShopifySessionDetailed(request, env, { refresh: true });
  if (r.status === 'degraded') {
    return corsJson({ ...base, loggedIn: false, unavailable: true });
  }
  if (r.status !== 'ok') {
    return corsJson({ ...base, loggedIn: false });
  }
  let disc;
  try {
    disc = await shopifyDiscovery(env);
  } catch {
    return corsJson({ ...base, loggedIn: true, unavailable: true });
  }
  try {
    const orders = await fetchOrderSummaries(disc.graphql_api, r.sess.accessToken, 10);
    return corsJson({ ...base, loggedIn: true, orders });
  } catch {
    // GraphQL/网络/5xx：骨架可渲染 + 诚实不可用；不返假数据、不断 500
    return corsJson({ ...base, loggedIn: true, unavailable: true });
  }
};

// 只读端点：非 GET 一律 405，不做任何状态变更
export const onRequestPost: PagesFunction<Env> = async () =>
  corsJson({ ok: false, error: 'Read-only endpoint' }, { status: 405 });
