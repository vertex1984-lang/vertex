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
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'This service is temporarily unavailable. Please try again.' }, { status: 503 });
    const limited = await publicRateLimit(request, env, 'wishlist-capture');
    if (limited) return limited;
    const body = await readJsonBody(request);
    const productId = productKey(body.productId);
    const email = normalizeEmail(body.email);
    const marketingConsent = body.marketingConsent === true;
    const idemId = requestId(body.requestId);
    const now = Date.now();
    const existing = await env.SOCIAL_D1.prepare(
      'SELECT id FROM wishlist_captures WHERE product_id = ? AND email = ?',
    ).bind(productId, email).first<{ id: string }>();
    const id = existing?.id || crypto.randomUUID();
    const statements: D1PreparedStatement[] = [
      env.SOCIAL_D1.prepare(`
        INSERT INTO wishlist_captures (
          id, product_id, email, marketing_consent, status, source, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'active', 'wishlist-capture', ?, ?)
        ON CONFLICT(product_id, email) DO UPDATE SET
          marketing_consent = MAX(wishlist_captures.marketing_consent, excluded.marketing_consent),
          status = 'active',
          updated_at = excluded.updated_at
      `).bind(id, productId, email, marketingConsent ? 1 : 0, now, now),
    ];
    if (marketingConsent) {
      statements.push(env.SOCIAL_D1.prepare(`
        INSERT INTO marketing_consents (email, status, source, consented_at, updated_at)
        VALUES (?, 'granted', 'wishlist-capture', ?, ?)
        ON CONFLICT(email) DO UPDATE SET
          status = 'granted', source = excluded.source,
          consented_at = excluded.consented_at, revoked_at = NULL, updated_at = excluded.updated_at
      `).bind(email, now, now));
    }
    statements.push(await publicAuditStatement(env, request, {
      requestId: idemId,
      action: 'wishlist.capture',
      entityType: 'wishlist_capture',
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
      duplicate: Boolean(existing),
      at: new Date(now).toISOString(),
      ...(unsubscribeUrl ? { unsubscribeUrl } : {}),
    });
  } catch (error) {
    return publicError(error);
  }
};
