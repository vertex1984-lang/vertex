/**
 * 订单认领（2026-12-13 收口批 R3 兜底）：历史订单邮箱对不上时手动收编。
 *
 * POST /api/social/order-claim  { orderTail, email, code }
 *   流程：该 email 收 OTP（复用 auth-request）→ 本接口校验 code → 在 Shopify 按 email 查订单
 *   → 命中尾 4 位 = 挂到当前 uid（claim:{uid}:{orderId} 唯一防重复；订单数据不落 KV，仅认领关系 + email）
 *   → 查询时按认领邮箱聚合。错误组合 → 通用文案（不泄露订单存在性）。
 * 防遍历：每账号每月认领 ≤ 5 次（claimrate:{uid}:{yyyymm}）。
 * mock 模式（MOCK_ORDERS=1）：尾 4 位命中 mock 单即认领成功（本地闭环）。
 */
import { corsJson, corsPreflight } from '../_cors';
import { emailToUid, verifySessionCookie, type SocialEnv } from './_shared';
import { getAdminToken, type ShopifyEnv } from './_shopify';

interface Env extends SocialEnv, ShopifyEnv {
  MOCK_ORDERS?: string;
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

const GENERIC = 'Order not found — please check the order number and the email used for the order.';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env);
  if (!session) return corsJson({ ok: false, error: 'Sign in required', needLogin: true }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { orderTail?: unknown; email?: unknown; code?: unknown } | null;
  const tail = String(body?.orderTail || '').trim();
  const email = String(body?.email || '').trim().toLowerCase();
  const code = String(body?.code || '').trim();
  if (!/^\d{4}$/.test(tail)) return corsJson({ ok: false, error: 'Enter the last 4 digits of the order number' }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return corsJson({ ok: false, error: GENERIC }, { status: 400 });

  const mkey = `${new Date().getUTCFullYear()}${String(new Date().getUTCMonth() + 1).padStart(2, '0')}`;
  const claimed = Number((await kv.get(`claimrate:${session.uid}:${mkey}`)) || 0);
  if (claimed >= 5) return corsJson({ ok: false, error: 'Monthly claim limit reached (5/month)' }, { status: 200 });

  // OTP（防遍历：验证后才查单）
  const emailUid = await emailToUid(email);
  const raw = await kv.get<{ code: string; exp: number; used: boolean }>(`otp:${emailUid}`, 'json');
  if (!raw || raw.used || Date.now() > raw.exp || raw.code !== code) return corsJson({ ok: false, error: GENERIC }, { status: 200 });

  // 查单（mock 或真环境）
  let matched: { orderId: string; name: string } | null = null;
  if (env.MOCK_ORDERS === '1') {
    const mockTail = tail; // mock 单尾 4 位与输入直接比对（本地构造 mock-XXXX）
    matched = { orderId: `mock-claim-${mockTail}-${emailUid.slice(0, 6)}`, name: `#${mockTail}` };
  } else {
    const token = await getAdminToken(env, env.SOCIAL_KV);
    if (!token) return corsJson({ ok: false, error: GENERIC }, { status: 200 });
    try {
      const q = `query($query: String!) { customers(first: 5, query: $query) { nodes { orders(first: 50, reverse: true) { nodes { id name createdAt } } } } }`;
      const res = await fetch(`https://${env.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
        body: JSON.stringify({ query: q, variables: { query: `email:${email}` } }),
      });
      const j = (await res.json().catch(() => ({}))) as { data?: { customers?: { nodes?: Array<{ orders?: { nodes?: Array<{ id: string; name: string }> } }> } } };
      for (const c of j.data?.customers?.nodes ?? []) {
        for (const o of c.orders?.nodes ?? []) {
          const digits = (o.name || '').replace(/\D/g, '');
          if (digits.endsWith(tail)) matched = { orderId: o.id, name: o.name };
        }
      }
    } catch {
      return corsJson({ ok: false, error: GENERIC }, { status: 200 });
    }
  }
  if (!matched) return corsJson({ ok: false, error: GENERIC }, { status: 200 });

  // 防重复认领（任意账号）：claim-idx:{orderId}
  const idx = await kv.get(`claim-idx:${matched.orderId}`);
  if (idx) return corsJson({ ok: false, error: GENERIC }, { status: 200 });

  const claimKey = `claim:${session.uid}:${matched.orderId}`;
  await kv.put(claimKey, JSON.stringify({ orderId: matched.orderId, name: matched.name, email, claimedAt: new Date().toISOString() }));
  await kv.put(`claim-idx:${matched.orderId}`, session.uid);
  await kv.put(`claimrate:${session.uid}:${mkey}`, String(claimed + 1));
  await kv.delete(`otp:${emailUid}`);
  return corsJson({ ok: true, orderId: matched.orderId, name: matched.name, monthClaimed: claimed + 1 });
};
