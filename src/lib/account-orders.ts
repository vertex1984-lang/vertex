'use client';

/**
 * P1（2026-12-15）：订单摘要客户端。只调同源代理 /api/shopify-auth/orders
 * （服务端 verified Shopify 会话 + runtime discovery），绝不传 caller-supplied
 * customerId。降级口径：unavailable → 页面骨架保留 + 诚实提示，不假数据、不死循环。
 */

export interface AccountOrder {
  id: string;
  name: string;
  processedAt: string | null;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  totalPrice: string | null;
  currencyCode: string | null;
  /** 订单状态页深链（仅 https）；null → 前端回退门户地址 */
  statusPageUrl: string | null;
}

export interface AccountOrdersResult {
  loggedIn: boolean;
  configured?: boolean;
  unavailable?: boolean;
  orders?: AccountOrder[];
  portalUrl?: string;
}

export const ACCOUNT_PORTAL_URL = 'https://account.makimoohome.com';

export async function getAccountOrders(): Promise<AccountOrdersResult | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const r = await fetch('/api/shopify-auth/orders', {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    if (!r.ok) return null; // 403/405 等：按不可用处理，页面骨架保留
    return (await r.json()) as AccountOrdersResult;
  } catch {
    return null;
  }
}

/** 订单日期展示（processedAt ISO → 本地日期；无效值返回原样不抛错） */
export function orderDateLabel(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

/** 金额展示：Shopify amount 是字符串（如 "46.98"），非数字时原样展示，不造数 */
export function orderTotalLabel(amount: string | null, currency: string | null): string {
  if (amount == null) return '';
  const n = Number(amount);
  const value = Number.isFinite(n) ? n.toFixed(2) : amount;
  return currency ? `${currency} ${value}` : value;
}
