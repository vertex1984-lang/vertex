import { corsJson, corsPreflight } from './_cors';
import {
  buyerAuthError,
  optionalText,
  productKey,
  publicAuditStatement,
  publicError,
  publicRateLimit,
  readJsonBody,
  requestId,
  verifyBuyer,
  type BuyerApiEnv,
} from './_buyer';

interface Env extends BuyerApiEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'Reviews are temporarily unavailable. Please try again.' }, { status: 503 });
    const limited = await publicRateLimit(request, env, 'review-submit');
    if (limited) return limited;
    const body = await readJsonBody(request);
    const handle = productKey(body.handle, 'Product handle');
    const text = String(body.text || '').trim();
    const rating = Number(body.rating);
    if (!text || text.length > 1000) return corsJson({ ok: false, error: 'Review must contain 1–1000 characters' }, { status: 400 });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return corsJson({ ok: false, error: 'Rating must be a whole number from 1 to 5' }, { status: 400 });
    }

    let customerId: string | null = null;
    let customerEmail: string | null = null;
    if (request.headers.has('authorization')) {
      const verification = await verifyBuyer(request, env);
      if (verification.status !== 'ok') return buyerAuthError(verification);
      customerId = verification.buyer.customerId;
      customerEmail = verification.buyer.email;
    }

    const idemId = requestId(body.requestId);
    const existing = await env.SOCIAL_D1.prepare(
      'SELECT id, status FROM reviews WHERE request_id = ?',
    ).bind(idemId).first<{ id: string; status: string }>();
    if (existing) {
      return corsJson({ ok: true, id: existing.id, status: existing.status, duplicate: true });
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    await env.SOCIAL_D1.batch([
      env.SOCIAL_D1.prepare(`
        INSERT INTO reviews (
          id, request_id, handle, product_title, author, title, text, rating,
          customer_id, customer_email, status, coupon_flag, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)
      `).bind(
        id,
        idemId,
        handle,
        optionalText(body.productTitle, 200),
        optionalText(body.author, 40),
        optionalText(body.title, 80),
        text,
        rating,
        customerId,
        customerEmail,
        now,
      ),
      await publicAuditStatement(env, request, {
        requestId: idemId,
        action: 'review.submit',
        entityType: 'review',
        entityId: id,
        metadata: { authenticated: Boolean(customerId), rating },
      }),
    ]);
    return corsJson({ ok: true, id, status: 'pending' }, { status: 201 });
  } catch (error) {
    return publicError(error, 'Could not submit your review right now. Please try again.');
  }
};
