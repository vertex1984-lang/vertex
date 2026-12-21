import { corsJson, corsPreflight } from './_cors';
import {
  normalizeEmail,
  publicAuditStatement,
  publicError,
  publicRateLimit,
  readJsonBody,
  unsubscribeToken,
  type BuyerApiEnv,
} from './_buyer';

interface Env extends BuyerApiEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

async function unsubscribe(request: Request, env: Env, body: Record<string, unknown>): Promise<Response> {
  if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'Unsubscribe is temporarily unavailable' }, { status: 503 });
  const limited = await publicRateLimit(request, env, 'unsubscribe', 20, 3600);
  if (limited) return limited;
  const email = normalizeEmail(body.email);
  const supplied = String(body.token || '');
  const expected = await unsubscribeToken(email, env);
  if (!expected) return corsJson({ ok: false, error: 'Unsubscribe is temporarily unavailable' }, { status: 503 });
  if (supplied.length !== expected.length || supplied !== expected) {
    return corsJson({ ok: false, error: 'This unsubscribe link is invalid' }, { status: 401 });
  }
  const now = Date.now();
  await env.SOCIAL_D1.batch([
    env.SOCIAL_D1.prepare(`
      INSERT INTO marketing_consents (email, status, source, revoked_at, updated_at)
      VALUES (?, 'revoked', 'unsubscribe', ?, ?)
      ON CONFLICT(email) DO UPDATE SET
        status = 'revoked', revoked_at = excluded.revoked_at, updated_at = excluded.updated_at
    `).bind(email, now, now),
    env.SOCIAL_D1.prepare(`
      UPDATE subscriptions SET status = 'unsubscribed', unsubscribed_at = ?, updated_at = ? WHERE email = ?
    `).bind(now, now, email),
    env.SOCIAL_D1.prepare(`
      UPDATE wishlist_captures SET status = 'unsubscribed', updated_at = ? WHERE email = ?
    `).bind(now, email),
    await publicAuditStatement(env, request, {
      requestId: crypto.randomUUID(),
      action: 'subscription.unsubscribe',
      entityType: 'email',
      outcome: 'accepted',
    }),
  ]);
  return corsJson({ ok: true });
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    return await unsubscribe(request, env, await readJsonBody(request));
  } catch (error) {
    return publicError(error);
  }
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const params = new URL(request.url).searchParams;
    const response = await unsubscribe(request, env, { email: params.get('email'), token: params.get('token') });
    const payload = await response.json() as { ok?: boolean; error?: string };
    const message = payload.ok
      ? 'You have been unsubscribed from Makimoo notifications and marketing email.'
      : payload.error || 'This unsubscribe link could not be processed.';
    return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Makimoo email preferences</title><body style="font-family:Arial,sans-serif;background:#F8F5F0;color:#332B26;display:grid;place-items:center;min-height:100vh;margin:0"><main style="background:white;padding:32px;max-width:480px;border-radius:16px"><h1 style="font-size:22px">Email preferences</h1><p style="line-height:1.6">${message}</p></main></body></html>`, {
      status: response.status,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return publicError(error);
  }
};
