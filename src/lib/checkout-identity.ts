'use client';

import { hasShopifySessionHint } from '@/lib/shopify-auth';

/**
 * P2（2026-12-15）：结账前服务端 buyerIdentity 绑定 + checkoutUrl 重取。
 *
 * - 调用方（cart 页 / MiniCart）在 validateCheckout 的 getCart 回调外包一层本函数：
 *   取到有效 cart 后，若存在 Shopify 会话迹象（展示级 hint，非鉴权），经同源端点
 *   由服务端用会话 accessToken 设置 buyerIdentity 并重取 checkoutUrl（防陈旧）。
 * - 游客（无 hint）：零额外请求，路径与 P0 完全一致。
 * - 降级诚实口径：端点失败/未登录/未应用 → 保留客户端现有 checkoutUrl 兜底，
 *   绝不死循环、绝不阻断购物车/结账；token 绝不落浏览器（服务端持有）。
 */
interface CheckoutCartLike {
  checkoutUrl?: string;
  id?: string;
}

interface RefreshResult {
  ok?: boolean;
  loggedIn?: boolean;
  checkoutUrl?: string;
  buyerIdentityApplied?: boolean;
  degraded?: boolean;
  reason?: string;
}

async function refreshCheckoutServer(cartId: string): Promise<RefreshResult | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const r = await fetch('/api/shopify-auth/checkout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cartId }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    if (!r.ok) return null;
    return (await r.json()) as RefreshResult;
  } catch {
    return null; // 网络故障：保留现有 checkoutUrl 兜底
  }
}

export async function getCheckoutCart<T extends CheckoutCartLike>(getCart: () => Promise<T | null>): Promise<T | null> {
  const cart = await getCart();
  if (!cart?.checkoutUrl || !cart.id) return cart;
  // 展示级 hint（非鉴权）：false 时必然游客，跳过调用保持 P0 游客路径零改动
  if (!hasShopifySessionHint()) return cart;
  const r = await refreshCheckoutServer(String(cart.id));
  if (r && r.loggedIn && r.ok && typeof r.checkoutUrl === 'string' && r.checkoutUrl.startsWith('https://')) {
    return { ...cart, checkoutUrl: r.checkoutUrl };
  }
  return cart; // 降级/未登录/未应用：现有 checkoutUrl 兜底（游客结账保留）
}
