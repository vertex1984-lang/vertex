/**
 * Verified purchase 服务端重算（4B 步骤 e；lead 裁决：提交时 + approve 时各一次，
 * 退款/取消不自动摘除，周期重算延后 4C）。前端不可指定——请求体里的任何 verified
 * 字段一律忽略，唯一数据源是 Shopify Admin 订单。
 *
 * 口径（docs/social-4b-design.md §4）：
 * - 只核 exact 商品（similar 不参与订单核验，文案严格区分）；
 * - 读订单复用 /api/social/orders 同一通道（Admin GraphQL 2025-01 + getAdminToken）；
 * - 行项目 product.handle 命中 exact handle 且 quantity > 0 → order_verified=1；
 * - 任一 exact 命中 → community_posts.verified_purchase=1；
 * - Admin API 未配置/失败 → 结果保持原值 + error 标注（不阻塞发布/审核，降级诚实）。
 */

import { getAdminToken, type ShopifyEnv } from '../social/_shopify';
import type { CommunityEnv } from './_http';
import { listProductsForPost, setPostVerifiedStatement, setProductOrderVerifiedStatement, type CommunityPostProductRow } from './_community-d1';

export interface VerificationResult {
  /** handle → 是否命中订单（只含 exact 商品） */
  map: Record<string, boolean>;
  /** 任一 exact 命中 → true */
  postVerified: boolean;
  /** Admin API 未配置/网络失败时的原因标注（不阻塞主流程） */
  error?: string;
  /** 命中的行项目摘要（审计 metadata 用） */
  matched: Array<{ handle: string; sku?: string | null; quantity: number }>;
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ json(): Promise<unknown> }>;

interface AdminOrdersResponse {
  data?: {
    orders?: {
      edges?: Array<{
        node?: {
          lineItems?: {
            edges?: Array<{
              node?: { sku?: string | null; quantity?: number; product?: { handle?: string | null } | null };
            }>;
          };
        };
      }>;
    };
  };
  errors?: Array<{ message?: string }>;
}

/** 核一帖：exact 商品逐个对照该买家的 Shopify 订单行项目 */
export async function verifyPostOrders(
  env: CommunityEnv & ShopifyEnv,
  customerId: string,
  postId: string,
  fetcher: FetchLike = fetch as unknown as FetchLike
): Promise<VerificationResult> {
  const db = env.SOCIAL_D1!;
  const products = await listProductsForPost(db, postId);
  const exact = products.filter((p: CommunityPostProductRow) => p.relation === 'exact');
  const result: VerificationResult = { map: {}, postVerified: false, matched: [] };
  for (const p of exact) result.map[p.handle] = false;
  if (exact.length === 0) return result;

  const token = await getAdminToken(env, env.SOCIAL_KV);
  if (!token || !env.SHOPIFY_ADMIN_SHOP) {
    result.error = 'admin-not-configured';
    return result;
  }
  const numericId = customerId.replace(/\D/g, '');
  const q = `
    query($query: String!) {
      orders(first: 25, query: $query) {
        edges {
          node {
            lineItems(first: 100) {
              edges {
                node { sku quantity product { handle } }
              }
            }
          }
        }
      }
    }`;
  try {
    const res = await fetcher(`https://${env.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query: q, variables: { query: `customer_id:${numericId}` } }),
    });
    const j = (await res.json()) as AdminOrdersResponse;
    if (j.errors?.length) {
      result.error = j.errors.map((e) => e.message || '').join('; ').slice(0, 300) || 'admin-query-error';
      return result;
    }
    const handleSet = new Set(exact.map((p) => p.handle));
    for (const o of j.data?.orders?.edges ?? []) {
      for (const li of o.node?.lineItems?.edges ?? []) {
        const node = li.node;
        const handle = node?.product?.handle;
        const quantity = Number(node?.quantity ?? 0);
        if (!handle || !handleSet.has(handle) || quantity <= 0) continue;
        if (!result.map[handle]) {
          result.map[handle] = true;
          result.matched.push({ handle, sku: node?.sku ?? null, quantity });
        }
      }
    }
    result.postVerified = Object.values(result.map).some(Boolean);
    return result;
  } catch (e) {
    result.error = (e as Error).message.slice(0, 300) || 'admin-fetch-failed';
    return result;
  }
}

/** 核验结果落库语句组（product 行 + post 冗余位；调用方并入提交/审核同批） */
export function verificationStatements(
  db: D1Database,
  postId: string,
  products: CommunityPostProductRow[],
  result: VerificationResult,
  now: number
): D1PreparedStatement[] {
  const statements: D1PreparedStatement[] = [];
  for (const p of products) {
    if (p.relation !== 'exact') continue;
    const verified = result.map[p.handle] === true;
    statements.push(setProductOrderVerifiedStatement(db, p.id, verified, now));
  }
  statements.push(setPostVerifiedStatement(db, postId, result.postVerified));
  return statements;
}
