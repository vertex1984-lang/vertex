import { corsJson, corsPreflight } from '../_cors';
import {
  adminAuthorized,
  normalizeEmail,
  optionalText,
  productKey,
  publicAuditStatement,
  publicError,
  readJsonBody,
  requestId,
  type BuyerApiEnv,
} from '../_buyer';

interface Env extends BuyerApiEnv {}

type RecordValue = Record<string, unknown>;

function timestamp(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return Math.floor(value);
  const parsed = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

function identifier(value: unknown, field: string): string {
  const id = String(value || '').trim();
  if (!id || id.length > 200) throw new Error(`${field} is required and must be at most 200 characters`);
  return id;
}

async function migrationCounts(db: D1Database): Promise<Record<string, number> | null> {
  return db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM wishlists) AS wishlists,
      (SELECT COUNT(*) FROM wishlist_items) AS wishlist_items,
      (SELECT COUNT(*) FROM wishlist_captures) AS captures,
      (SELECT COUNT(*) FROM reviews WHERE status != 'deleted') AS reviews,
      (SELECT COUNT(*) FROM subscriptions WHERE status = 'active') AS subscriptions
  `).first<Record<string, number>>();
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (env.MIGRATION_ENABLED !== '1') return corsJson({ ok: false, error: 'Migration is disabled' }, { status: 403 });
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    return corsJson({ ok: true, counts: await migrationCounts(env.SOCIAL_D1) });
  } catch (error) {
    return publicError(error, 'Migration count check failed');
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (env.MIGRATION_ENABLED !== '1') return corsJson({ ok: false, error: 'Migration is disabled' }, { status: 403 });
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const db = env.SOCIAL_D1;
    const body = await readJsonBody(request, 2_000_000);
    const wishlists = Array.isArray(body.wishlists) ? body.wishlists as RecordValue[] : [];
    const captures = Array.isArray(body.captures) ? body.captures as RecordValue[] : [];
    const reviews = Array.isArray(body.reviews) ? body.reviews as RecordValue[] : [];
    const subscriptions = Array.isArray(body.subscriptions) ? body.subscriptions as RecordValue[] : [];
    const total = wishlists.length + captures.length + reviews.length + subscriptions.length;
    if (total < 1 || total > 500) return corsJson({ ok: false, error: 'Provide 1–500 migration records' }, { status: 400 });

    const statements: D1PreparedStatement[] = [];
    const now = Date.now();
    let itemCount = 0;
    for (const entry of wishlists) {
      const customerId = identifier(entry.customerId, 'customerId');
      if (!Array.isArray(entry.handles) || entry.handles.length > 500) throw new Error('wishlist handles must be an array of at most 500 items');
      const at = timestamp(entry.at, now);
      statements.push(db.prepare(`
        INSERT OR IGNORE INTO wishlists (customer_id, share_id, created_at, updated_at)
        VALUES (?, ?, ?, ?)
      `).bind(customerId, crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, ''), at, at));
      const seen = new Set<string>();
      for (const value of entry.handles) {
        const handle = productKey(value);
        if (seen.has(handle.toLowerCase())) continue;
        seen.add(handle.toLowerCase());
        statements.push(db.prepare(`
          INSERT OR IGNORE INTO wishlist_items (customer_id, product_id, position, created_at)
          VALUES (?, ?, ?, ?)
        `).bind(customerId, handle, seen.size - 1, at));
        itemCount += 1;
      }
      if (itemCount > 1000) return corsJson({ ok: false, error: 'Split wishlist items into smaller batches' }, { status: 400 });
    }

    for (const entry of captures) {
      const id = identifier(entry.id || crypto.randomUUID(), 'capture id');
      const productId = productKey(entry.productId);
      const email = normalizeEmail(entry.email);
      const at = timestamp(entry.at, now);
      const consent = entry.marketingConsent === true;
      statements.push(db.prepare(`
        INSERT INTO wishlist_captures (
          id, product_id, email, marketing_consent, status, source, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'active', 'legacy-wishlist-capture', ?, ?)
        ON CONFLICT(product_id, email) DO UPDATE SET
          marketing_consent = MAX(wishlist_captures.marketing_consent, excluded.marketing_consent),
          updated_at = MAX(wishlist_captures.updated_at, excluded.updated_at)
      `).bind(id, productId, email, consent ? 1 : 0, at, at));
      if (consent) {
        statements.push(db.prepare(`
          INSERT OR IGNORE INTO marketing_consents (email, status, source, consented_at, updated_at)
          VALUES (?, 'granted', 'legacy-wishlist-capture', ?, ?)
        `).bind(email, at, at));
      }
    }

    for (const entry of reviews) {
      const id = identifier(entry.id, 'review id');
      const status = entry.status === 'approved' || entry.status === 'rejected' ? entry.status : 'pending';
      const rating = Number(entry.rating);
      const text = String(entry.text || '').trim();
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !text || text.length > 1000) {
        throw new Error(`Invalid legacy review ${id}`);
      }
      const at = timestamp(entry.at, now);
      const moderatedAt = entry.moderatedAt ? timestamp(entry.moderatedAt, at) : null;
      const customerEmail = entry.customerEmail ? normalizeEmail(entry.customerEmail) : null;
      statements.push(db.prepare(`
        INSERT OR IGNORE INTO reviews (
          id, request_id, handle, product_title, author, title, text, rating,
          customer_id, customer_email, status, coupon_flag, created_at, moderated_at, moderated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 'legacy-migration')
      `).bind(
        id,
        requestId(`legacy:${id}`),
        productKey(entry.handle, 'Product handle'),
        optionalText(entry.productTitle, 200),
        optionalText(entry.author, 40),
        optionalText(entry.title, 80),
        text,
        rating,
        customerEmail,
        status,
        entry.couponFlag === true ? 1 : 0,
        at,
        moderatedAt,
      ));
    }

    for (const entry of subscriptions) {
      const id = identifier(entry.id || crypto.randomUUID(), 'subscription id');
      const handle = productKey(entry.handle, 'Product handle');
      const email = normalizeEmail(entry.email);
      const at = timestamp(entry.at, now);
      const consent = entry.marketingConsent === true;
      statements.push(db.prepare(`
        INSERT INTO subscriptions (
          id, handle, email, source, status, marketing_consent, created_at, updated_at
        ) VALUES (?, ?, ?, 'legacy-notify-me', 'active', ?, ?, ?)
        ON CONFLICT(handle, email) DO UPDATE SET
          marketing_consent = MAX(subscriptions.marketing_consent, excluded.marketing_consent),
          updated_at = MAX(subscriptions.updated_at, excluded.updated_at)
      `).bind(id, handle, email, consent ? 1 : 0, at, at));
      if (consent) {
        statements.push(db.prepare(`
          INSERT OR IGNORE INTO marketing_consents (email, status, source, consented_at, updated_at)
          VALUES (?, 'granted', 'legacy-notify-me', ?, ?)
        `).bind(email, at, at));
      }
    }

    statements.push(await publicAuditStatement(env, request, {
      requestId: crypto.randomUUID(),
      action: 'migration.buyer_public_api',
      entityType: 'migration',
      metadata: { wishlists: wishlists.length, wishlistItems: itemCount, captures: captures.length, reviews: reviews.length, subscriptions: subscriptions.length },
    }));
    await db.batch(statements);
    const counts = await migrationCounts(db);
    return corsJson({ ok: true, received: { wishlists: wishlists.length, wishlistItems: itemCount, captures: captures.length, reviews: reviews.length, subscriptions: subscriptions.length }, counts });
  } catch (error) {
    return publicError(error, 'Migration failed');
  }
};
