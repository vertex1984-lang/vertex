/**
 * Shopify Webhook 处理器（2026-12-13 收口批 R7）：orders/cancelled + orders/refunded
 * → 按订单邮箱定位 uid → 该账号权益回收（status: manual-pending/active → revoked）+ 事件落档。
 *
 * 安全：X-Shopify-Hmac-Sha256（raw body + env.SHOPIFY_WEBHOOK_SECRET=应用 API Secret key）base64 比对；
 *       未配置 secret → 401（防伪造）。部署后由 webhook-register 脚本订阅到本端点。
 * R8 首单积分触发：orders/paid 未在本处理器（需归因 cookie 桥接，stub——见 RefCapture/任务书）。
 * uid 定位：emailToUid(email)（主账号）→ emailbind-idx:{email} → claim:{uid}:{orderId} 反查（认领单）。
 * 回收范围：该 uid 全部 entitlements 中 status ∈ {active, manual-pending} → revoked（refundedAt 记录）。
 */
import { corsJson } from '../../_cors';
import { emailToUid, type SocialEnv } from '../social/_shared';

interface Env extends SocialEnv {
  SHOPIFY_WEBHOOK_SECRET?: string;
}

interface WebhookEnv extends Env {
  SOCIAL_KV?: KVNamespace;
}

async function hmacOk(request: Request, raw: string, env: WebhookEnv): Promise<boolean> {
  if (!env.SHOPIFY_WEBHOOK_SECRET) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SHOPIFY_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw));
  const b64 = btoa(String.fromCharCode(...new Uint8Array(sig)));
  const header = request.headers.get('x-shopify-hmac-sha256') || '';
  return b64 === header;
}

async function uidForEmail(kv: KVNamespace, email: string): Promise<string | null> {
  const uid = await emailToUid(email);
  if (await kv.get(`acct:${uid}`)) return uid;
  const idx = await kv.get(`emailbind-idx:${email}`);
  if (idx) return idx;
  // 认领单反查（claim:{uid}:{orderId} 含 email；数量小，全扫）
  const claims = await kv.list({ prefix: 'claim:', limit: 500 });
  for (const k of claims.keys) {
    const raw = await kv.get(k.name);
    if (!raw) continue;
    try {
      const rec = JSON.parse(raw) as { email?: string };
      if (rec.email === email) return k.name.split(':')[1];
    } catch {
      // 忽略
    }
  }
  return null;
}

export const onRequestPost: PagesFunction<WebhookEnv> = async ({ request, env }) => {
  const raw = await request.text();
  if (!(await hmacOk(request, raw, env))) {
    return new Response('Unauthorized', { status: 401 });
  }
  const kv = env.SOCIAL_KV;
  if (!kv) return new Response('ok', { status: 200 }); // 降级静默（Shopify 要求 2xx 防重试风暴）

  const topic = request.headers.get('x-shopify-topic') || '';
  const body = JSON.parse(raw) as { id?: number | string; email?: string; name?: string };
  const email = String(body.email || '').toLowerCase();
  const now = Date.now();
  let uid = email ? await uidForEmail(kv, email) : null;
  if (!uid && body.id) {
    const idx = await kv.get(`claim-idx:${body.id}`);
    if (idx) uid = idx;
  }

  let revoked = 0;
  if (uid && (topic === 'orders/cancelled' || topic === 'orders/refunded')) {
    const ents = await kv.list({ prefix: `ent:${uid}:`, limit: 500 });
    for (const k of ents.keys) {
      const rawEnt = await kv.get(k.name);
      if (!rawEnt) continue;
      try {
        const rec = JSON.parse(rawEnt) as { status?: string };
        if (rec.status === 'active' || rec.status === 'manual-pending') {
          const updated = { ...rec, status: 'revoked', revokedAt: new Date(now).toISOString(), revokedBy: `webhook:${topic}` };
          await kv.put(k.name, JSON.stringify(updated));
          revoked += 1;
        }
      } catch {
        // 脏数据跳过
      }
    }
  }

  // 事件落档（对账审计）
  await kv.put(`webhookevent:${now}-${Math.floor(Math.random() * 1e6)}`, JSON.stringify({
    topic, orderId: String(body.id ?? ''), email, uid: uid ?? '(未定位)', revoked, ts: new Date(now).toISOString(),
  })).catch(() => {});

  return new Response('ok', { status: 200 });
};

// Shopify 校验用 GET（无操作）
export const onRequestGet: PagesFunction = async () => new Response('ok', { status: 200 });
export const onRequestOptions: PagesFunction = async () => new Response('ok', { status: 200 });
