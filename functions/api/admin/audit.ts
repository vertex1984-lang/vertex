import { corsJson, corsPreflight } from '../_cors';
import { adminAuthorized, isoDate, publicError, type BuyerApiEnv } from '../_buyer';

interface Env extends BuyerApiEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const params = new URL(request.url).searchParams;
    const action = (params.get('action') || '').trim();
    const limit = Math.min(500, Math.max(1, Number(params.get('limit') || 200)));
    const result = action
      ? await env.SOCIAL_D1.prepare(`
          SELECT * FROM public_api_audit WHERE action = ? ORDER BY created_at DESC LIMIT ?
        `).bind(action, limit).all<Record<string, unknown>>()
      : await env.SOCIAL_D1.prepare(`
          SELECT * FROM public_api_audit ORDER BY created_at DESC LIMIT ?
        `).bind(limit).all<Record<string, unknown>>();
    return corsJson({
      ok: true,
      items: result.results.map((row) => ({
        id: row.id,
        requestId: row.request_id,
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id,
        outcome: row.outcome,
        ipHash: row.ip_hash,
        cfRay: row.cf_ray,
        metadata: row.metadata_json ? JSON.parse(String(row.metadata_json)) : undefined,
        at: isoDate(Number(row.created_at)),
      })),
    });
  } catch (error) {
    return publicError(error);
  }
};
