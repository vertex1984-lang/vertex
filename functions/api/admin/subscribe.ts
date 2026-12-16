import { corsJson, corsPreflight } from '../_cors';
import { adminAuthorized, isoDate, publicError, type BuyerApiEnv } from '../_buyer';

interface Env extends BuyerApiEnv {}

interface SubscriptionRow {
  id: string;
  handle: string;
  email: string;
  updated_at: number;
  marketing_consent: number;
  marketing_status: string | null;
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const result = await env.SOCIAL_D1.prepare(`
      SELECT s.id, s.handle, s.email, s.updated_at, s.marketing_consent, m.status AS marketing_status
      FROM subscriptions s
      LEFT JOIN marketing_consents m ON m.email = s.email
      WHERE s.status = 'active'
      ORDER BY s.handle ASC, s.updated_at DESC
      LIMIT 10000
    `).all<SubscriptionRow>();
    const groups = new Map<string, {
      handle: string;
      count: number;
      emails: Array<{ id: string; email: string; at: string; marketingConsent: boolean }>;
    }>();
    for (const row of result.results) {
      const group = groups.get(row.handle) || { handle: row.handle, count: 0, emails: [] };
      group.count += 1;
      group.emails.push({
        id: row.id,
        email: row.email,
        at: isoDate(row.updated_at) || '',
        marketingConsent: row.marketing_status === 'granted' || row.marketing_consent === 1 && row.marketing_status !== 'revoked',
      });
      groups.set(row.handle, group);
    }
    return corsJson({
      ok: true,
      total: result.results.length,
      groups: [...groups.values()].sort((a, b) => b.count - a.count || a.handle.localeCompare(b.handle)),
      storage: 'd1',
    });
  } catch (error) {
    return publicError(error);
  }
};
