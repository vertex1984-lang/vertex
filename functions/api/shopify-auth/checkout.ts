/**
 * POST /api/shopify-auth/checkout —— P2 Checkout buyerIdentity（2026-12-15）。
 *
 * 设计决定（工作单授权 build 定方案并记录理由）：
 * - **结账时点服务端绑定**（而非每次购物车 mutation 代理）：游客购物车路径保持与
 *   P0 逐字节一致（client public token 直连 Storefront），登录买家在跳转结账前
 *   经本端点由服务端用会话 accessToken 设置 buyerIdentity 并重取 checkoutUrl。
 *   token 刷新/旋转后的同步由「每次结账都用当前会话 token 重设」天然覆盖。
 * - **token 绝不落浏览器**：accessToken 只在服务端函数内使用；响应只含 checkoutUrl
 *   与布尔字段，绝不回传 token/customerId。
 * - **API 形态差异（如实记录，不硬编码绕过）**：交接文档口径为 Storefront Cart
 *   buyerIdentity.customerAccessToken；该字段接受的是经典 Storefront customer
 *   access token，而 P0 买家 token 是 Customer Account API token——真实环境下
 *   Shopify 可能以 userErrors 拒绝。本端点诚实透出 userErrors
 *   （buyerIdentityApplied:false），前端照常以重取的 checkoutUrl 游客结账兜底；
 *   差异的最终实测属 H 阶段（真实凭证）。
 * - Storefront endpoint = `https://{shop}/api/{version}/graphql.json`：
 *   shop 优先取 `SHOPIFY_SHOP_DOMAIN`，未配置时复用现有
 *   `NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN`；Storefront token 同样兼容服务端与现有
 *   `NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN` 两种 env 名。
 *   版本 env `SHOPIFY_API_VERSION` 可覆盖
 *   （默认 2025-07，Cart buyerIdentity 字段完整；2026-12-17 与店主统一为同一 env，
 *   店主不要重复配置）。
 * - 游客/降级：200 + loggedIn:false / degraded，绝不 500、绝不死循环；游客结账完整保留。
 */
import { corsJson, sameOriginGuard } from '../_cors';
import { OUTBOUND_UA, readShopifySessionDetailed, type ShopifyAuthEnv } from './_shopify-auth';

interface Env extends ShopifyAuthEnv {
  SHOPIFY_STOREFRONT_ACCESS_TOKEN?: string; // Storefront public token（服务端持有）
  NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN?: string;
  NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN?: string;
  SHOPIFY_API_VERSION?: string; // 与店主共用同一 env 名（2026-12-17 统一）
}

const DEFAULT_STOREFRONT_VERSION = '2025-07';

function shopDomain(env: Env): string {
  return (env.SHOPIFY_SHOP_DOMAIN || env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

function storefrontToken(env: Env): string {
  return env.SHOPIFY_STOREFRONT_ACCESS_TOKEN || env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN || '';
}

interface StorefrontCart {
  checkoutUrl?: string;
}

async function storefrontGraphQL(env: Env, query: string, variables: Record<string, unknown>): Promise<any> {
  const version = env.SHOPIFY_API_VERSION || DEFAULT_STOREFRONT_VERSION;
  const url = `https://${shopDomain(env)}/api/${version}/graphql.json`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': storefrontToken(env),
      'User-Agent': OUTBOUND_UA,
    },
    body: JSON.stringify({ query, variables }),
  });
  const data = (await res.json().catch(() => null)) as any;
  if (!res.ok || !data) throw new Error(`storefront failed (${res.status})`);
  return data;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const body = (await request.json().catch(() => null)) as { cartId?: unknown } | null;
  const cartId = String(body?.cartId || '').trim().slice(0, 200);
  if (!cartId) return corsJson({ ok: false, error: 'Missing cartId' }, { status: 400 });

  // 游客：游客结账完整保留——前端直接使用现有 checkoutUrl，无需本端点
  if (!env.SOCIAL_KV || !env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID || !shopDomain(env)) {
    return corsJson({ ok: true, loggedIn: false, configured: false });
  }
  const r = await readShopifySessionDetailed(request, env, { refresh: true });
  if (r.status === 'degraded') {
    return corsJson({ ok: true, loggedIn: false, degraded: true }); // 身份降级：购物车/结账照常（游客兜底）
  }
  if (r.status !== 'ok') return corsJson({ ok: true, loggedIn: false });
  if (!storefrontToken(env)) {
    // Storefront token 未配置：身份降级不阻断结账，回退现有 checkoutUrl
    return corsJson({ ok: true, loggedIn: true, buyerIdentityApplied: false, degraded: true, reason: 'storefront-unconfigured' });
  }

  try {
    // 1) 服务端设置 buyerIdentity（当前会话 accessToken；旋转后重设 = 刷新同步）
    const mut = await storefrontGraphQL(
      env,
      `mutation CartIdentity($cartId: ID!, $token: String!) {
        cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: { customerAccessToken: $token }) {
          cart { id checkoutUrl }
          userErrors { field message code }
        }
      }`,
      { cartId, token: r.sess.accessToken }
    );
    const payload = mut?.data?.cartBuyerIdentityUpdate;
    const userErrors = Array.isArray(payload?.userErrors) ? payload.userErrors : [];
    const buyerIdentityApplied = !!payload?.cart && userErrors.length === 0;

    // 2) 重取 checkoutUrl（防陈旧；即使 identity 被拒也给最新 URL，游客兜底）
    const q = await storefrontGraphQL(
      env,
      `query CartUrl($cartId: ID!) { cart(id: $cartId) { id checkoutUrl } }`,
      { cartId }
    );
    const cart: StorefrontCart | null = q?.data?.cart || null;
    if (!cart?.checkoutUrl) {
      return corsJson({ ok: false, error: 'Cart not found or expired', reason: 'cart-invalid', loggedIn: true });
    }
    return corsJson({
      ok: true,
      loggedIn: true,
      checkoutUrl: cart.checkoutUrl,
      buyerIdentityApplied,
      // API 形态差异如实透出（H 阶段实测）；不回传 token/customerId
      ...(userErrors.length > 0 ? { buyerIdentityErrors: userErrors.map((e: any) => String(e?.code || e?.message || 'error')).slice(0, 5) } : {}),
    });
  } catch {
    return corsJson({ ok: true, loggedIn: true, buyerIdentityApplied: false, degraded: true, reason: 'storefront-unavailable' });
  }
};

export const onRequestGet: PagesFunction<Env> = async () =>
  corsJson({ ok: false, error: 'Use POST with cartId' }, { status: 405 });
