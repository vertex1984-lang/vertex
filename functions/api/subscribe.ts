import { corsJson, corsPreflight } from './_cors';
import {
  normalizeEmail,
  productKey,
  publicAuditStatement,
  publicError,
  publicRateLimit,
  readJsonBody,
  requestId,
  unsubscribeToken,
  type BuyerApiEnv,
} from './_buyer';

interface Env extends BuyerApiEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'Subscriptions are temporarily unavailable. Please try again.' }, { status: 503 });
    const limited = await publicRateLimit(request, env, 'subscribe');
    if (limited) return limited;
    const body = await readJsonBody(request);
    const handle = productKey(body.handle, 'Product handle');
    const email = normalizeEmail(body.email);
    const marketingConsent = body.marketingConsent === true;
    const idemId = requestId(body.requestId);
    const now = Date.now();
    const existing = await env.SOCIAL_D1.prepare(
      'SELECT id FROM subscriptions WHERE handle = ? AND email = ?',
    ).bind(handle, email).first<{ id: string }>();
    const id = existing?.id || crypto.randomUUID();
    const statements: D1PreparedStatement[] = [
      env.SOCIAL_D1.prepare(`
        INSERT INTO subscriptions (
          id, handle, email, source, status, marketing_consent, created_at, updated_at
        ) VALUES (?, ?, ?, 'notify-me', 'active', ?, ?, ?)
        ON CONFLICT(handle, email) DO UPDATE SET
          status = 'active',
          marketing_consent = MAX(subscriptions.marketing_consent, excluded.marketing_consent),
          updated_at = excluded.updated_at,
          unsubscribed_at = NULL
      `).bind(id, handle, email, marketingConsent ? 1 : 0, now, now),
    ];
    if (marketingConsent) {
      statements.push(env.SOCIAL_D1.prepare(`
        INSERT INTO marketing_consents (email, status, source, consented_at, updated_at)
        VALUES (?, 'granted', 'notify-me', ?, ?)
        ON CONFLICT(email) DO UPDATE SET
          status = 'granted', source = excluded.source,
          consented_at = excluded.consented_at, revoked_at = NULL, updated_at = excluded.updated_at
      `).bind(email, now, now));
    }
    statements.push(await publicAuditStatement(env, request, {
      requestId: idemId,
      action: 'subscription.subscribe',
      entityType: 'subscription',
      entityId: id,
      metadata: { duplicate: Boolean(existing), marketingConsent },
    }));
    await env.SOCIAL_D1.batch(statements);
    const token = await unsubscribeToken(email, env);
    const unsubscribeUrl = token
      ? `${new URL(request.url).origin}/api/unsubscribe?email=${encodeURIComponent(email)}&token=${token}`
      : undefined;
    return corsJson({
      ok: true,
      handle,
      at: new Date(now).toISOString(),
      marketingConsent,
      granted: false,
      duplicate: Boolean(existing),
      ...(unsubscribeUrl ? { unsubscribeUrl } : {}),
    });
  } catch (error) {
    return publicError(error, 'Could not save your subscription right now. Please try again.');
  }
};
