/**
 * Shopify Admin API 客户端（2026-12-11 积分兑换批）：client credentials 换 token（缓存至过期前 1h）
 * + 折扣码生成（固定金额 / 免邮；组合全关=每单限一种积分权益不叠加；appliesOncePerCustomer=每人 1 次）。
 *
 * 凭证来源 env（不进仓库）：SHOPIFY_ADMIN_SHOP / SHOPIFY_ADMIN_CLIENT_ID / SHOPIFY_ADMIN_CLIENT_SECRET。
 * 未配置 → 友好降级（调用方返回「功能配置中」口径，绝不 500）。
 * 权限：write_discounts（已验证）。折扣码命名统一 MKPTS- 前缀，便于后台识别/清理。
 */
import { corsJson } from '../_cors';

interface TokenCache {
  token: string;
  expiresAt: number;
}

// 模块级缓存（单 isolate 内复用）；跨 isolate 用 KV 兜底（optional，写入失败静默）
let tokenCache: TokenCache | null = null;

export interface ShopifyEnv {
  SHOPIFY_ADMIN_SHOP?: string;
  SHOPIFY_ADMIN_CLIENT_ID?: string;
  SHOPIFY_ADMIN_CLIENT_SECRET?: string;
  SOCIAL_KV?: KVNamespace;
}

function shopifyConfigured(env: ShopifyEnv): boolean {
  return Boolean(env.SHOPIFY_ADMIN_SHOP && env.SHOPIFY_ADMIN_CLIENT_ID && env.SHOPIFY_ADMIN_CLIENT_SECRET);
}

/** 获取（并缓存）Admin API access_token；失败返回 null（调用方降级） */
export async function getAdminToken(env: ShopifyEnv, kv?: KVNamespace): Promise<string | null> {
  if (!shopifyConfigured(env)) return null;
  const now = Date.now();
  if (tokenCache && tokenCache.expiresAt > now + 3600 * 1000) return tokenCache.token;

  // KV 缓存兜底（跨 isolate）
  if (kv) {
    const cached = await kv.get('shopify:admin-token');
    if (cached) {
      try {
        const rec = JSON.parse(cached) as TokenCache;
        if (rec.expiresAt > now + 3600 * 1000) {
          tokenCache = rec;
          return rec.token;
        }
      } catch {
        // 缓存坏 → 重新获取
      }
    }
  }

  try {
    const res = await fetch(`https://${env.SHOPIFY_ADMIN_SHOP}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'client_credentials',
        client_id: env.SHOPIFY_ADMIN_CLIENT_ID,
        client_secret: env.SHOPIFY_ADMIN_CLIENT_SECRET,
      }),
    });
    if (!res.ok) {
      console.error('[points] Shopify token 获取失败', res.status, (await res.text().catch(() => '')).slice(0, 300));
      return null;
    }
    const j = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!j.access_token) return null;
    const expiresIn = j.expires_in && j.expires_in > 0 ? j.expires_in : 24 * 3600;
    tokenCache = { token: j.access_token, expiresAt: now + expiresIn * 1000 };
    if (kv) {
      await kv.put('shopify:admin-token', JSON.stringify(tokenCache)).catch(() => {});
    }
    return tokenCache.token;
  } catch (e) {
    console.error('[points] Shopify token 请求异常', (e as Error).message);
    return null;
  }
}

async function adminGraphQL(env: ShopifyEnv, query: string, variables: unknown): Promise<{ ok: boolean; data?: unknown; errors?: string[] }> {
  const token = await getAdminToken(env, env.SOCIAL_KV);
  if (!token) return { ok: false, errors: ['Shopify Admin API 未配置或凭证失效'] };
  try {
    const res = await fetch(`https://${env.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query, variables }),
    });
    const j = (await res.json().catch(() => ({}))) as { data?: unknown; errors?: Array<{ message: string }> };
    if (!res.ok || j.errors) {
      return { ok: false, errors: j.errors?.map((e) => e.message) ?? [`HTTP ${res.status}`] };
    }
    return { ok: true, data: j.data };
  } catch (e) {
    return { ok: false, errors: [(e as Error).message] };
  }
}

function currencyAmount(v: number): string {
  return v.toFixed(2);
}

export interface DiscountResult {
  code: string;
  kind: 'coupon' | 'freeship';
  nodeId: string;
}

/** 生成固定金额折扣码（仅限兑换买家、minSpent 门槛、组合全关、每人 1 次、90 天有效期） */
export async function createFixedDiscountCode(
  env: ShopifyEnv,
  opts: { code: string; amount: number; minSpent?: string; title: string; customerId: string }
): Promise<{ ok: boolean; errors?: string[]; result?: DiscountResult }> {
  const startsAt = new Date();
  const endsAt = new Date(Date.now() + 90 * 24 * 3600 * 1000);
  const query = `
    mutation discountCodeBasicCreate($basicCodeDiscount: DiscountCodeBasicInput!) {
      discountCodeBasicCreate(basicCodeDiscount: $basicCodeDiscount) {
        codeDiscountNode { id }
        userErrors { field message }
      }
    }`;
  const variables = {
    basicCodeDiscount: {
      title: opts.title,
      code: opts.code,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      combinesWith: { productDiscounts: false, orderDiscounts: false, shippingDiscounts: false },
      ...(opts.minSpent
        ? { minimumRequirement: { subtotal: { greaterThanOrEqualToSubtotal: currencyAmount(parseFloat(opts.minSpent)) } } }
        : {}),
      customerGets: {
        value: { discountAmount: { amount: opts.amount, appliesOnEachItem: false } },
        items: { all: true },
      },
      context: { customers: { add: [opts.customerId] } },
      appliesOncePerCustomer: true,
      usageLimit: 1,
    },
  };
  const r = await adminGraphQL(env, query, variables);
  if (!r.ok) return { ok: false, errors: r.errors };
  const data = r.data as {
    discountCodeBasicCreate?: { codeDiscountNode?: { id: string } | null; userErrors?: Array<{ field: string[]; message: string }> };
  };
  const errs = data.discountCodeBasicCreate?.userErrors?.map((e) => e.message) ?? [];
  if (errs.length > 0 || !data.discountCodeBasicCreate?.codeDiscountNode) {
    return { ok: false, errors: errs.length > 0 ? errs : ['discountCodeBasicCreate 返回空'] };
  }
  return { ok: true, result: { code: opts.code, kind: 'coupon', nodeId: data.discountCodeBasicCreate.codeDiscountNode.id } };
}

/** 生成免邮折扣码（仅限兑换买家、组合全关、每人 1 次、90 天有效期） */
export async function createFreeShippingCode(
  env: ShopifyEnv,
  opts: { code: string; title: string; customerId: string }
): Promise<{ ok: boolean; errors?: string[]; result?: DiscountResult }> {
  const startsAt = new Date();
  const endsAt = new Date(Date.now() + 90 * 24 * 3600 * 1000);
  const query = `
    mutation discountCodeFreeShippingCreate($freeShippingCodeDiscount: DiscountCodeFreeShippingInput!) {
      discountCodeFreeShippingCreate(freeShippingCodeDiscount: $freeShippingCodeDiscount) {
        codeDiscountNode { id }
        userErrors { field message }
      }
    }`;
  const variables = {
    freeShippingCodeDiscount: {
      title: opts.title,
      code: opts.code,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      combinesWith: { productDiscounts: false, orderDiscounts: false, shippingDiscounts: false },
      destination: { all: true },
      context: { customers: { add: [opts.customerId] } },
      appliesOncePerCustomer: true,
      usageLimit: 1,
    },
  };
  const r = await adminGraphQL(env, query, variables);
  if (!r.ok) return { ok: false, errors: r.errors };
  const data = r.data as {
    discountCodeFreeShippingCreate?: { codeDiscountNode?: { id: string } | null; userErrors?: Array<{ field: string[]; message: string }> };
  };
  const errs = data.discountCodeFreeShippingCreate?.userErrors?.map((e) => e.message) ?? [];
  if (errs.length > 0 || !data.discountCodeFreeShippingCreate?.codeDiscountNode) {
    return { ok: false, errors: errs.length > 0 ? errs : ['discountCodeFreeShippingCreate 返回空'] };
  }
  return { ok: true, result: { code: opts.code, kind: 'freeship', nodeId: data.discountCodeFreeShippingCreate.codeDiscountNode.id } };
}

/** 删除折扣码（按 DiscountCodeNode id；本地自测清理用） */
export async function deleteDiscountCode(env: ShopifyEnv, id: string): Promise<{ ok: boolean; errors?: string[] }> {
  const r = await adminGraphQL(
    env,
    `mutation($id: ID!) { discountCodeDelete(id: $id) { deletedCodeDiscountId userErrors { field message } } }`,
    { id }
  );
  if (!r.ok) return { ok: false, errors: r.errors };
  const data = r.data as { discountCodeDelete?: { deletedCodeDiscountId?: string; userErrors?: Array<{ message: string }> } };
  const errs = data.discountCodeDelete?.userErrors?.map((e) => e.message) ?? [];
  return errs.length > 0 ? { ok: false, errors: errs } : { ok: true };
}

export async function deactivateDiscountCode(env: ShopifyEnv, id: string): Promise<{ ok: boolean; errors?: string[] }> {
  const r = await adminGraphQL(
    env,
    `mutation($id: ID!) { discountCodeDeactivate(id: $id) { codeDiscountNode { id } userErrors { field message } } }`,
    { id }
  );
  if (!r.ok) return { ok: false, errors: r.errors };
  const data = r.data as { discountCodeDeactivate?: { codeDiscountNode?: { id: string } | null; userErrors?: Array<{ message: string }> } };
  const errors = data.discountCodeDeactivate?.userErrors?.map((entry) => entry.message) ?? [];
  if (errors.length > 0 || !data.discountCodeDeactivate?.codeDiscountNode) {
    return { ok: false, errors: errors.length > 0 ? errors : ['discountCodeDeactivate returned no node'] };
  }
  return { ok: true };
}

/** 按 code 查折扣码节点 id（本地自测清理用） */
export async function findDiscountNodeIdByCode(env: ShopifyEnv, code: string): Promise<string | null> {
  const r = await adminGraphQL(
    env,
    `query($code: String!) { discountNodes(first: 5, query: $code) { nodes { id } } }`,
    { code }
  );
  if (!r.ok) return null;
  const data = r.data as { discountNodes?: { nodes?: Array<{ id: string }> } };
  return data.discountNodes?.nodes?.[0]?.id ?? null;
}

/** 未配置时的统一降级响应（友好提示，绝不 500） */
export function shopifyUnavailable(): Response {
  return corsJson({ ok: false, error: 'Redeem is being set up — please try again soon', missing: 'SHOPIFY_ADMIN_*' }, { status: 200 });
}
