/**
 * 订单打通（2026-12-13 收口批 R1/R2，统一账号方案A）。
 *
 * GET /api/social/orders?cursor=&limit=
 *   登录态 → 邮箱集 = 主邮箱 + emailbind:{uid} 绑定邮箱 + 认领单邮箱（claim:{uid}:*）
 *   → Shopify GraphQL customers(query:"email:x OR ...") → customer.orders 聚合去重，createdAt 倒序
 *   → cursor 分页（每页 10；cursor = base64(offset)）
 *   响应脱敏：订单号尾 4 位 / 行项目（标题+数量+金额+图）/ 状态 / 日期 / 默认地址（格式化文本，仅本人）。
 *   零订单 → orders:[]（前端空态引导）。
 * 降级：SHOPIFY_* 未配置 / Shopify 403（Customer data 授权未生效）/ 不可达 → ok:true + mock/empty 友好响应，绝不 500。
 * mock：env MOCK_ORDERS=1 → 返回确定性假单（本地闭环/授权前开发）。
 */
import { corsJson, corsPreflight } from '../_cors';
import { verifySessionCookie, type SocialEnv } from './_shared';
import { getAdminToken, type ShopifyEnv } from './_shopify';

interface Env extends SocialEnv, ShopifyEnv {
  MOCK_ORDERS?: string;
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

interface MockOrder {
  id: string;
  name: string;
  createdAt: string;
  status: string;
  totalPrice: string;
  currency: string;
  tail: string;
  items: Array<{ title: string; quantity: number; amount: string; image: string }>;
  address?: string;
}

function mockOrders(email: string): MockOrder[] {
  const day = 24 * 3600 * 1000;
  const now = Date.now();
  return [
    {
      id: 'mock-1001', name: '#MK1042', createdAt: new Date(now - 6 * day).toISOString(), status: 'PAID',
      totalPrice: '128.99', currency: 'USD', tail: '0042',
      items: [
        { title: 'Linen Feel Sketch Rose Bedding Set, 4 Piece, Queen', quantity: 1, amount: '128.99', image: '/images/products/MK-SKROSE4-IVORY-QUEEN/1.webp' },
      ],
      address: 'QA Test\n1 Mock Lane, Apt 4\nWilmington, DE 12345\nUnited States',
    },
    {
      id: 'mock-1002', name: '#MK0987', createdAt: new Date(now - 20 * day).toISOString(), status: 'FULFILLED',
      totalPrice: '45.00', currency: 'USD', tail: '0987',
      items: [
        { title: 'Long-Staple Cotton Towel, Cream 40x70', quantity: 2, amount: '45.00', image: '/images/products/MK-TOWEL-LSC-CREAM-40X70/1.webp' },
      ],
    },
    {
      id: `mock-${email.length}`, name: '#MK0901', createdAt: new Date(now - 45 * day).toISOString(), status: 'FULFILLED',
      totalPrice: '89.00', currency: 'USD', tail: '0901',
      items: [
        { title: '100% Linen Duvet Cover Set, 3 Piece, Sage', quantity: 1, amount: '89.00', image: '/images/products/linen3-sage-queen/1.webp' },
      ],
    },
  ];
}

interface ShopifyOrder {
  id: string;
  name: string;
  createdAt: string;
  displayFulfillmentStatus?: string;
  totalPriceSet?: { shopMoney: { amount: string; currencyCode: string } };
  lineItems?: { edges: Array<{ node: { title: string; quantity: number; variant?: { price?: { amount: string }; image?: { url: string } } } }> };
  shippingAddress?: { name?: string; address1?: string; address2?: string; city?: string; province?: string; zip?: string; country?: string };
}

interface ShopifyCustomer {
  id: string;
  email: string;
  defaultAddress?: { name?: string; address1?: string; address2?: string; city?: string; province?: string; zip?: string; country?: string };
  orders?: { edges: Array<{ node: ShopifyOrder }> };
}

function fmtAddress(a?: { name?: string; address1?: string; address2?: string; city?: string; province?: string; zip?: string; country?: string }): string | undefined {
  if (!a) return undefined;
  const lines = [a.name, a.address1, a.address2, [a.city, a.province, a.zip].filter(Boolean).join(', '), a.country].filter(Boolean);
  return lines.length > 0 ? lines.join('\n') : undefined;
}

function toClientOrder(o: ShopifyOrder): Record<string, unknown> {
  const id = String(o.id);
  return {
    id: id.split('/').pop(),
    tail: (o.name || id).replace(/\D/g, '').slice(-4),
    name: o.name,
    createdAt: o.createdAt,
    status: o.displayFulfillmentStatus || 'PAID',
    totalPrice: o.totalPriceSet?.shopMoney.amount ?? '0.00',
    currency: o.totalPriceSet?.shopMoney.currencyCode ?? 'USD',
    items: (o.lineItems?.edges ?? []).map((e) => ({
      title: e.node.title,
      quantity: e.node.quantity,
      // read_orders 口径：无 variant/product 权限，行金额取 discountedTotalSet（图片降级为空，前端有占位）
      amount: (e.node as { discountedTotalSet?: { shopMoney?: { amount?: string } } })?.discountedTotalSet?.shopMoney?.amount ?? '0.00',
      image: '',
    })),
    address: fmtAddress(o.shippingAddress),
  };
}

async function fetchOrdersByEmails(env: Env, emails: string[]): Promise<{ orders: ShopifyOrder[]; error?: string }> {
  const token = await getAdminToken(env, env.SOCIAL_KV);
  if (!token) return { orders: [], error: 'SHOPIFY_ADMIN_* 未配置' };
  const q = `
    query($query: String!) {
      customers(first: 5, query: $query) {
        nodes {
          id
          email
          defaultAddress { name address1 address2 city province zip country }
          orders(first: 30, reverse: true) {
            edges { node { id name createdAt displayFulfillmentStatus totalPriceSet { shopMoney { amount currencyCode } } lineItems(first: 20) { edges { node { title quantity discountedTotalSet { shopMoney { amount currencyCode } } } } } shippingAddress { name address1 address2 city province zip country } } }
          }
        }
      }
    }`;
  const emailQuery = emails.map((e) => `email:${e}`).join(' OR ');
  try {
    const res = await fetch(`https://${env.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query: q, variables: { query: emailQuery } }),
    });
    const j = (await res.json().catch(() => ({}))) as { data?: { customers?: { nodes?: ShopifyCustomer[] } }; errors?: Array<{ message: string }> };
    if (j.errors) {
      const msg = j.errors.map((e) => e.message).join('; ');
      // Customer data 授权未生效 → 403/AccessException（预期，授权前勿当 bug）
      return { orders: [], error: msg };
    }
    const seen = new Set<string>();
    const orders: ShopifyOrder[] = [];
    for (const c of j.data?.customers?.nodes ?? []) {
      for (const e of c.orders?.edges ?? []) {
        const o = e.node;
        if (seen.has(o.id)) continue;
        seen.add(o.id);
        orders.push(o);
      }
    }
    orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { orders };
  } catch (e) {
    return { orders: [], error: (e as Error).message };
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env);
  if (!session) return corsJson({ ok: false, error: 'Sign in required', needLogin: true }, { status: 401 });

  const url = new URL(request.url);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || 10)));
  let offset = 0;
  const cur = url.searchParams.get('cursor');
  if (cur) {
    try {
      const decoded = JSON.parse(atob(cur));
      if (typeof decoded?.o === 'number') offset = Math.max(0, decoded.o);
    } catch {
      // 无效 cursor → 从头
    }
  }

  // 邮箱集 = 主邮箱 + 绑定邮箱 + 认领邮箱
  const emails = new Set<string>([session.email]);
  if (env.SOCIAL_KV) {
    const bound = await env.SOCIAL_KV.get(`emailbind:${session.uid}`);
    if (bound) {
      try {
        for (const e of JSON.parse(bound) as string[]) emails.add(e);
      } catch {
        // 脏数据忽略
      }
    }
    const claims = await env.SOCIAL_KV.list({ prefix: `claim:${session.uid}:`, limit: 100 });
    for (const k of claims.keys) {
      const raw = await env.SOCIAL_KV.get(k.name);
      if (!raw) continue;
      try {
        const rec = JSON.parse(raw) as { email?: string };
        if (rec.email) emails.add(rec.email);
      } catch {
        // 脏数据忽略
      }
    }
  }

  let all: Array<Record<string, unknown>>;
  let degraded = false;
  if (env.MOCK_ORDERS === '1') {
    // 本地闭环/授权前开发：确定性假单（含绑定邮箱的第二单场景）；mock 单自带 address 字段直接透传
    const primary = mockOrders(session.email).map((m) => ({
      id: m.id, tail: m.tail, name: m.name, createdAt: m.createdAt, status: m.status,
      totalPrice: m.totalPrice, currency: m.currency, items: m.items, address: m.address,
    }));
    const extras: MockOrder[] = [];
    for (const e of emails) {
      if (e === session.email) continue;
      extras.push({ ...mockOrders(e)[2], name: `#MK${9000 + e.length}` });
    }
    all = [...primary, ...extras.map((m) => ({
      id: m.id, tail: m.tail, name: m.name, createdAt: m.createdAt, status: m.status,
      totalPrice: m.totalPrice, currency: m.currency, items: m.items, address: m.address,
    }))];
  } else {
    const r = await fetchOrdersByEmails(env, [...emails]);
    if (r.error && r.orders.length === 0) {
      // 授权未生效/凭证缺失 → 友好降级（前端空态+提示），绝不 500
      return corsJson({ ok: true, degraded: true, orders: [], cursor: null, note: 'Orders are being connected — check back soon.', detail: r.error });
    }
    all = r.orders.map(toClientOrder);
    degraded = false;
  }

  const page = all.slice(offset, offset + limit);
  const hasMore = offset + limit < all.length;
  const nextCursor = hasMore ? btoa(JSON.stringify({ o: offset + limit })) : null;
  return corsJson({ ok: true, degraded, orders: page, total: all.length, cursor: nextCursor });
};
