import { corsJson, corsPreflight } from '../_cors';
import {
  adminAuthorized,
  isoDate,
  optionalText,
  publicAuditStatement,
  publicError,
  readJsonBody,
  type BuyerApiEnv,
} from '../_buyer';

interface Env extends BuyerApiEnv {}

interface ReviewRow {
  id: string;
  handle: string;
  product_title: string | null;
  author: string | null;
  title: string | null;
  text: string;
  rating: number;
  customer_id: string | null;
  customer_email: string | null;
  status: 'pending' | 'approved' | 'rejected';
  coupon_flag: number;
  created_at: number;
  moderated_at: number | null;
  moderated_by: string | null;
}

function present(row: ReviewRow) {
  return {
    id: row.id,
    handle: row.handle,
    productTitle: row.product_title || undefined,
    author: row.author || undefined,
    title: row.title || undefined,
    text: row.text,
    rating: row.rating,
    customerId: row.customer_id || undefined,
    customerEmail: row.customer_email || undefined,
    status: row.status,
    couponFlag: row.coupon_flag === 1,
    at: isoDate(row.created_at),
    moderatedAt: isoDate(row.moderated_at),
    moderatedBy: row.moderated_by || undefined,
  };
}

async function getReview(db: D1Database, id: string): Promise<ReviewRow | null> {
  return db.prepare("SELECT * FROM reviews WHERE id = ? AND status != 'deleted'").bind(id).first<ReviewRow>();
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  const result = await env.SOCIAL_D1.prepare(`
    SELECT * FROM reviews WHERE status != 'deleted'
    ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 5000
  `).all<ReviewRow>();
  return corsJson({ ok: true, items: result.results.map(present), storage: 'd1' });
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const body = await readJsonBody(request);
    const id = String(body.id || '');
    const action = body.action === 'approve' ? 'approved' : body.action === 'reject' ? 'rejected' : '';
    if (!id || !action) return corsJson({ ok: false, error: 'Valid id and action are required' }, { status: 400 });
    const existing = await getReview(env.SOCIAL_D1, id);
    if (!existing) return corsJson({ ok: false, error: 'Review not found' }, { status: 404 });
    const by = optionalText(body.by, 60) || 'admin';
    const couponFlag = typeof body.couponFlag === 'boolean' ? (body.couponFlag ? 1 : 0) : existing.coupon_flag;
    const now = Date.now();
    await env.SOCIAL_D1.batch([
      env.SOCIAL_D1.prepare(`
        UPDATE reviews SET status = ?, coupon_flag = ?, moderated_at = ?, moderated_by = ? WHERE id = ?
      `).bind(action, couponFlag, now, by, id),
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: action === 'approved' ? 'review.approve' : 'review.reject',
        entityType: 'review',
        entityId: id,
        metadata: { by, couponFlag: couponFlag === 1 },
      }),
    ]);
    const review = await getReview(env.SOCIAL_D1, id);
    return corsJson({ ok: true, review: review ? present(review) : null, couponGranted: false });
  } catch (error) {
    return publicError(error);
  }
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const body = await readJsonBody(request);
    const id = String(body.id || '');
    if (!id || typeof body.couponFlag !== 'boolean') {
      return corsJson({ ok: false, error: 'Valid id and couponFlag are required' }, { status: 400 });
    }
    const existing = await getReview(env.SOCIAL_D1, id);
    if (!existing) return corsJson({ ok: false, error: 'Review not found' }, { status: 404 });
    const flag = body.couponFlag ? 1 : 0;
    await env.SOCIAL_D1.batch([
      env.SOCIAL_D1.prepare('UPDATE reviews SET coupon_flag = ? WHERE id = ?').bind(flag, id),
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: 'review.coupon_flag',
        entityType: 'review',
        entityId: id,
        metadata: { couponFlag: body.couponFlag },
      }),
    ]);
    const review = await getReview(env.SOCIAL_D1, id);
    return corsJson({ ok: true, review: review ? present(review) : null });
  } catch (error) {
    return publicError(error);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const id = (new URL(request.url).searchParams.get('id') || '').trim();
    if (!id) return corsJson({ ok: false, error: 'id is required' }, { status: 400 });
    const existing = await getReview(env.SOCIAL_D1, id);
    if (!existing) return corsJson({ ok: false, error: 'Review not found' }, { status: 404 });
    const now = Date.now();
    await env.SOCIAL_D1.batch([
      env.SOCIAL_D1.prepare("UPDATE reviews SET status = 'deleted', deleted_at = ? WHERE id = ?").bind(now, id),
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: 'review.delete',
        entityType: 'review',
        entityId: id,
      }),
    ]);
    return corsJson({ ok: true });
  } catch (error) {
    return publicError(error);
  }
};
