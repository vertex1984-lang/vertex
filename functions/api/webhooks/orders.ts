import { emailToUid, type SocialEnv } from '../social/_shared';
import { getRulesConfig, pointsEnabled } from '../social/_points';
import {
  finalizeRevocation,
  markOrderAftersaleFailed,
  moneyToCents,
  processOrderAftersale,
  processOrderPaid,
} from '../social/_orders-d1';
import { deactivateDiscountCode } from '../social/_shopify';

interface Env extends SocialEnv {
  SHOPIFY_WEBHOOK_SECRET?: string;
  ORDER_WEBHOOKS_ENABLED?: string;
  ORDER_WEBHOOK_REVOCATION_ENABLED?: string;
}

interface OrderPayload {
  id?: number | string;
  order_id?: number | string;
  email?: string;
  name?: string;
  current_total_price?: string;
  total_price?: string;
  currency?: string;
  financial_status?: string;
  display_fulfillment_status?: string;
  fulfillment_status?: string;
  created_at?: string;
  discount_codes?: Array<{ code?: string }>;
  current_total_price_set?: { shopMoney?: { amount?: string; currencyCode?: string } };
  refunds?: Array<{
    transactions?: Array<{ id?: number | string; kind?: string; amount?: string }>;
  }>;
  transactions?: Array<{ id?: number | string; kind?: string; amount?: string }>;
}

async function hmacOk(request: Request, raw: string, env: Env): Promise<boolean> {
  if (!env.SHOPIFY_WEBHOOK_SECRET) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SHOPIFY_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw));
  const expected = btoa(String.fromCharCode(...new Uint8Array(signature)));
  const actual = request.headers.get('x-shopify-hmac-sha256') || '';
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  return diff === 0;
}

async function payloadHash(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function uidForEmail(kv: KVNamespace | undefined, email: string): Promise<string | null> {
  if (!kv || !email) return null;
  const uid = await emailToUid(email);
  if (await kv.get(`acct:${uid}`)) return uid;
  return kv.get(`emailbind-idx:${email}`);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const raw = await request.text();
  if (!(await hmacOk(request, raw, env))) return new Response('Unauthorized', { status: 401 });
  if (!pointsEnabled(env) || env.ORDER_WEBHOOKS_ENABLED !== '1' || !env.SOCIAL_D1) return new Response('ok');

  const shopifyTopic = request.headers.get('x-shopify-topic') || '';
  const topic = shopifyTopic === 'refunds/create' ? 'orders/refunded' : shopifyTopic;
  if (!['orders/paid', 'orders/cancelled', 'orders/refunded'].includes(topic)) return new Response('ok');
  if (topic !== 'orders/paid' && env.ORDER_WEBHOOK_REVOCATION_ENABLED !== '1') return new Response('ok');

  let body: OrderPayload;
  try {
    body = JSON.parse(raw) as OrderPayload;
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  const eventId = request.headers.get('x-shopify-webhook-id') || '';
  if (!eventId) return new Response('Missing X-Shopify-Webhook-Id', { status: 400 });
  const orderId = String(shopifyTopic === 'refunds/create' ? body.order_id || '' : body.id || '');
  if (!orderId) return new Response('Missing order ID', { status: 400 });

  const existingOrder = shopifyTopic === 'refunds/create'
    ? await env.SOCIAL_D1.prepare('SELECT * FROM shop_orders WHERE id = ?').bind(orderId).first<{
        customer_id: string | null;
        order_name: string | null;
        total_cents: number;
        refunded_cents: number;
        currency_code: string;
        financial_status: string | null;
        fulfillment_status: string | null;
      }>()
    : undefined;
  const existingEvent = shopifyTopic === 'refunds/create'
    ? await env.SOCIAL_D1.prepare('SELECT id FROM webhook_events WHERE id = ?').bind(eventId).first()
    : undefined;
  const email = String(body.email || '').trim().toLowerCase();
  const customerId = (await uidForEmail(env.SOCIAL_KV, email)) ?? existingOrder?.customer_id ?? null;
  const payloadTotalCents = moneyToCents(body.current_total_price ?? body.total_price);
  const totalCents = payloadTotalCents > 0 ? payloadTotalCents : Number(existingOrder?.total_cents || 0);
  const refundTransactions = new Map<string, string>();
  const transactionGroups = [
    ...(body.refunds ?? []).map((refund) => refund.transactions ?? []),
    ...(shopifyTopic === 'refunds/create' ? [body.transactions ?? []] : []),
  ];
  for (const transactions of transactionGroups) {
    for (const transaction of transactions) {
      if (String(transaction.kind || '').toLowerCase() === 'refund') {
        refundTransactions.set(String(transaction.id || crypto.randomUUID()), String(transaction.amount || '0'));
      }
    }
  }
  const eventRefundCents = [...refundTransactions.values()].reduce((sum, amount) => sum + moneyToCents(amount), 0);
  const refundedCents = topic === 'orders/cancelled'
    ? totalCents
    : shopifyTopic === 'refunds/create'
      ? existingEvent
        ? Number(existingOrder?.refunded_cents || 0)
        : Number(existingOrder?.refunded_cents || 0) + eventRefundCents
      : eventRefundCents;
  const input = {
    eventId,
    topic: topic as 'orders/paid' | 'orders/cancelled' | 'orders/refunded',
    orderId,
    customerId,
    orderName: body.name ?? existingOrder?.order_name ?? undefined,
    totalCents,
    refundedCents,
    currencyCode: body.current_total_price_set?.shopMoney?.currencyCode ?? body.currency ?? existingOrder?.currency_code ?? 'USD',
    financialStatus: body.financial_status ?? existingOrder?.financial_status ?? undefined,
    fulfillmentStatus: body.display_fulfillment_status ?? body.fulfillment_status ?? existingOrder?.fulfillment_status ?? undefined,
    orderCreatedAt: shopifyTopic !== 'refunds/create' && body.created_at ? Date.parse(body.created_at) : undefined,
    discountCodes: (body.discount_codes ?? []).map((entry) => String(entry.code || '').trim().toUpperCase()).filter(Boolean),
    payloadHash: await payloadHash(raw),
  };

  if (topic === 'orders/paid') {
    const result = await processOrderPaid(env.SOCIAL_D1, input);
    return Response.json({ ok: true, ...result });
  }

  const rules = await getRulesConfig(env.SOCIAL_KV);
  const result = await processOrderAftersale(env.SOCIAL_D1, input, rules);
  for (const pending of result.pendingDeactivation) {
    const deactivated = await deactivateDiscountCode(env, pending.nodeId);
    if (!deactivated.ok) {
      const message = deactivated.errors?.[0] || 'Shopify deactivation failed';
      await markOrderAftersaleFailed(env.SOCIAL_D1, eventId, message);
      return Response.json({ ok: false, error: message }, { status: 500 });
    }
    await finalizeRevocation(env.SOCIAL_D1, input, pending.entitlementId, rules);
  }
  return Response.json({ ok: true, ...result });
};

export const onRequestGet: PagesFunction = async () => new Response('ok');
export const onRequestOptions: PagesFunction = async () => new Response('ok');
