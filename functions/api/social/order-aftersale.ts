import { corsJson, corsPreflight } from '../_cors';
import type { SocialEnv } from './_shared';
import { pointsAdminAuthorized, type PointsRuntimeEnv } from './_points';

interface Env extends SocialEnv, PointsRuntimeEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!pointsAdminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  const orderId = String(new URL(request.url).searchParams.get('orderId') || '').trim();

  const orders = orderId
    ? await env.SOCIAL_D1.prepare('SELECT * FROM shop_orders WHERE id = ?').bind(orderId).all()
    : await env.SOCIAL_D1.prepare('SELECT * FROM shop_orders ORDER BY updated_at DESC LIMIT 100').all();
  const entitlements = orderId
    ? await env.SOCIAL_D1.prepare('SELECT * FROM entitlements WHERE order_id = ? ORDER BY created_at DESC').bind(orderId).all()
    : await env.SOCIAL_D1.prepare("SELECT * FROM entitlements WHERE order_id IS NOT NULL OR status = 'revocation_pending' ORDER BY updated_at DESC LIMIT 100").all();
  const events = orderId
    ? await env.SOCIAL_D1.prepare('SELECT * FROM webhook_events WHERE order_id = ? ORDER BY received_at DESC').bind(orderId).all()
    : await env.SOCIAL_D1.prepare('SELECT * FROM webhook_events ORDER BY received_at DESC LIMIT 100').all();

  return corsJson({ ok: true, orders: orders.results, entitlements: entitlements.results, events: events.results, storage: 'd1' });
};
