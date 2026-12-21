import { corsJson, corsPreflight } from '../_cors';
import { adminAuthorized, isoDate, publicError, type BuyerApiEnv } from '../_buyer';

interface Env extends BuyerApiEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const [wishlistGroups, captureRows, accountCount] = await Promise.all([
      env.SOCIAL_D1.prepare(`
        SELECT product_id AS handle, COUNT(*) AS count, MAX(created_at) AS latest_at
        FROM wishlist_items GROUP BY product_id ORDER BY count DESC, handle ASC
      `).all<{ handle: string; count: number; latest_at: number }>(),
      env.SOCIAL_D1.prepare(`
        SELECT id, product_id, email, marketing_consent, status, updated_at
        FROM wishlist_captures ORDER BY updated_at DESC LIMIT 10000
      `).all<{
        id: string;
        product_id: string;
        email: string;
        marketing_consent: number;
        status: string;
        updated_at: number;
      }>(),
      env.SOCIAL_D1.prepare('SELECT COUNT(*) AS count FROM wishlists').first<{ count: number }>(),
    ]);
    const captureGroups = new Map<string, {
      productId: string;
      count: number;
      emails: Array<{ id: string; email: string; marketingConsent: boolean; status: string; at: string }>;
    }>();
    for (const row of captureRows.results) {
      const group = captureGroups.get(row.product_id) || { productId: row.product_id, count: 0, emails: [] };
      group.count += 1;
      group.emails.push({
        id: row.id,
        email: row.email,
        marketingConsent: row.marketing_consent === 1,
        status: row.status,
        at: isoDate(row.updated_at) || '',
      });
      captureGroups.set(row.product_id, group);
    }
    return corsJson({
      ok: true,
      wishlistAccounts: accountCount?.count || 0,
      wishlistItems: wishlistGroups.results.reduce((sum, row) => sum + row.count, 0),
      groups: wishlistGroups.results.map((row) => ({
        handle: row.handle,
        count: row.count,
        latestAt: isoDate(row.latest_at),
      })),
      totalCaptures: captureRows.results.length,
      captureGroups: [...captureGroups.values()].sort((a, b) => b.count - a.count),
      storage: 'd1',
    });
  } catch (error) {
    return publicError(error);
  }
};
