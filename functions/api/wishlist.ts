import { corsJson, corsPreflight } from './_cors';
import {
  buyerAuthError,
  productKey,
  publicAuditStatement,
  publicError,
  publicRateLimit,
  readJsonBody,
  verifyBuyer,
  type BuyerApiEnv,
} from './_buyer';

interface Env extends BuyerApiEnv {}

function shareId(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'Wishlist sync is temporarily unavailable.' }, { status: 503 });
    const limited = await publicRateLimit(request, env, 'wishlist-read', 120, 60);
    if (limited) return limited;
    const share = (new URL(request.url).searchParams.get('share') || '').trim();
    if (share) {
      if (share.length > 200 || !/^[A-Za-z0-9:/_-]+$/.test(share)) {
        return corsJson({ ok: false, error: 'Shared wishlist is invalid' }, { status: 400 });
      }
      const result = await env.SOCIAL_D1.prepare(`
        SELECT i.product_id
        FROM wishlists w
        JOIN wishlist_items i ON i.customer_id = w.customer_id
        WHERE w.share_id = ? OR w.customer_id = ?
        ORDER BY i.position ASC
      `).bind(share, share).all<{ product_id: string }>();
      return corsJson({ ok: true, handles: result.results.map((row) => row.product_id) });
    }

    const verification = await verifyBuyer(request, env);
    if (verification.status !== 'ok') return buyerAuthError(verification);
    const customerId = verification.buyer.customerId;
    const wishlist = await env.SOCIAL_D1.prepare(
      'SELECT share_id FROM wishlists WHERE customer_id = ?',
    ).bind(customerId).first<{ share_id: string }>();
    const items = await env.SOCIAL_D1.prepare(
      'SELECT product_id FROM wishlist_items WHERE customer_id = ? ORDER BY position ASC',
    ).bind(customerId).all<{ product_id: string }>();
    return corsJson({ ok: true, handles: items.results.map((row) => row.product_id), shareId: wishlist?.share_id });
  } catch (error) {
    return publicError(error);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'Wishlist sync is temporarily unavailable.' }, { status: 503 });
    const verification = await verifyBuyer(request, env);
    if (verification.status !== 'ok') return buyerAuthError(verification);
    const limited = await publicRateLimit(request, env, 'wishlist-write', 60, 60);
    if (limited) return limited;
    const body = await readJsonBody(request);
    if (body.op !== undefined) {
      if (body.op !== 'add' && body.op !== 'remove') {
        return corsJson({ ok: false, error: 'op must be add or remove' }, { status: 400 });
      }
      if (body.handles !== undefined) {
        return corsJson({ ok: false, error: 'Use either op and handle, or handles' }, { status: 400 });
      }
      const handle = productKey(body.handle, 'Product handle');
      const customerId = verification.buyer.customerId;
      const now = Date.now();
      const id = shareId();
      const mutation = body.op === 'add'
        ? env.SOCIAL_D1.prepare(`
            INSERT INTO wishlist_items (customer_id, product_id, position, created_at)
            SELECT ?, ?, COALESCE(MAX(position) + 1, 0), ?
            FROM wishlist_items
            WHERE customer_id = ?
            HAVING COUNT(*) < 500
            ON CONFLICT(customer_id, product_id) DO NOTHING
          `).bind(customerId, handle, now, customerId)
        : env.SOCIAL_D1.prepare(
            'DELETE FROM wishlist_items WHERE customer_id = ? AND product_id = ?',
          ).bind(customerId, handle);
      await env.SOCIAL_D1.batch([
        env.SOCIAL_D1.prepare(`
          INSERT INTO wishlists (customer_id, share_id, created_at, updated_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(customer_id) DO UPDATE SET updated_at = excluded.updated_at
        `).bind(customerId, id, now, now),
        mutation,
        await publicAuditStatement(env, request, {
          requestId: crypto.randomUUID(),
          action: `wishlist.${body.op}`,
          entityType: 'wishlist',
          entityId: customerId,
          metadata: { handle },
        }),
      ]);
      const saved = await env.SOCIAL_D1.prepare(`
        SELECT share_id,
          (SELECT COUNT(*) FROM wishlist_items WHERE customer_id = ?) AS count,
          EXISTS(
            SELECT 1 FROM wishlist_items WHERE customer_id = ? AND product_id = ?
          ) AS contains_handle
        FROM wishlists WHERE customer_id = ?
      `).bind(customerId, customerId, handle, customerId).first<{ share_id: string; count: number; contains_handle: number }>();
      if (body.op === 'add' && Number(saved?.count || 0) >= 500 && saved?.contains_handle !== 1) {
        return corsJson({ ok: false, error: 'A wishlist can contain at most 500 items' }, { status: 400 });
      }
      return corsJson({
        ok: true,
        op: body.op,
        handle,
        count: Number(saved?.count || 0),
        at: new Date(now).toISOString(),
        shareId: saved?.share_id || id,
      });
    }
    if (!Array.isArray(body.handles)) return corsJson({ ok: false, error: 'handles must be an array' }, { status: 400 });
    if (body.handles.length > 500) return corsJson({ ok: false, error: 'A wishlist can contain at most 500 items' }, { status: 400 });

    const seen = new Set<string>();
    const handles: string[] = [];
    for (const value of body.handles) {
      const handle = productKey(value);
      const normalized = handle.toLowerCase();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        handles.push(handle);
      }
    }

    const customerId = verification.buyer.customerId;
    const now = Date.now();
    const id = shareId();
    const statements: D1PreparedStatement[] = [
      env.SOCIAL_D1.prepare(`
        INSERT INTO wishlists (customer_id, share_id, created_at, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(customer_id) DO UPDATE SET updated_at = excluded.updated_at
      `).bind(customerId, id, now, now),
      env.SOCIAL_D1.prepare('DELETE FROM wishlist_items WHERE customer_id = ?').bind(customerId),
    ];
    handles.forEach((handle, position) => {
      statements.push(env.SOCIAL_D1!.prepare(`
        INSERT INTO wishlist_items (customer_id, product_id, position, created_at)
        VALUES (?, ?, ?, ?)
      `).bind(customerId, handle, position, now));
    });
    statements.push(await publicAuditStatement(env, request, {
      requestId: crypto.randomUUID(),
      action: 'wishlist.replace',
      entityType: 'wishlist',
      entityId: customerId,
      metadata: { count: handles.length },
    }));
    await env.SOCIAL_D1.batch(statements);
    const saved = await env.SOCIAL_D1.prepare(
      'SELECT share_id FROM wishlists WHERE customer_id = ?',
    ).bind(customerId).first<{ share_id: string }>();
    return corsJson({ ok: true, count: handles.length, at: new Date(now).toISOString(), shareId: saved?.share_id || id });
  } catch (error) {
    return publicError(error);
  }
};
