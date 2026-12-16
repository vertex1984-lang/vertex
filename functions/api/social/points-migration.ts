import { corsJson, corsPreflight } from '../_cors';
import type { SocialEnv } from './_shared';
import { pointsAdminAuthorized, type PointsRuntimeEnv } from './_points';
import { expireLots, getBalance } from './_d1';

interface Env extends SocialEnv, PointsRuntimeEnv {
  MIGRATION_ENABLED?: string;
}

interface MigrationPayload {
  customerId: string;
  lots: Array<{
    id: string;
    action: string;
    sourceId: string;
    scopeId: string;
    originalAmount: number;
    remainingAmount: number;
    earnedAt: number;
    expiresAt: number;
  }>;
  ledger: Array<{
    id: string;
    kind: string;
    delta: number;
    reason: string;
    action?: string;
    sourceId?: string;
    referenceId?: string;
    idempotencyKey: string;
    createdAt: number;
  }>;
  consumptions: Array<{
    id: string;
    lotId: string;
    ledgerEntryId: string;
    amount: number;
    createdAt: number;
  }>;
  monthly: Array<{
    monthKey: string;
    earnedPoints: number;
    redeemedCount: number;
  }>;
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (env.MIGRATION_ENABLED !== '1') return corsJson({ ok: false, error: 'Migration is disabled' }, { status: 403 });
  if (!pointsAdminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });

  const body = (await request.json().catch(() => null)) as MigrationPayload | null;
  if (!body || !body.customerId || body.customerId.length > 200) return corsJson({ ok: false, error: 'Valid customerId is required' }, { status: 400 });
  if (!Array.isArray(body.lots) || !Array.isArray(body.ledger) || !Array.isArray(body.consumptions) || !Array.isArray(body.monthly)) {
    return corsJson({ ok: false, error: 'lots, ledger, consumptions and monthly arrays are required' }, { status: 400 });
  }
  const total = body.lots.length + body.ledger.length + body.consumptions.length + body.monthly.length;
  if (total > 500) return corsJson({ ok: false, error: 'Split each customer migration into batches of at most 500 records' }, { status: 400 });

  const statements: D1PreparedStatement[] = [];
  const now = Date.now();
  for (const lot of body.lots) {
    if (!lot.id || !Number.isInteger(lot.originalAmount) || lot.originalAmount <= 0 || !Number.isInteger(lot.remainingAmount) || lot.remainingAmount < 0 || lot.remainingAmount > lot.originalAmount) {
      return corsJson({ ok: false, error: 'Invalid lot record' }, { status: 400 });
    }
    statements.push(env.SOCIAL_D1.prepare(`
      INSERT OR IGNORE INTO points_lots (
        id, customer_id, action, source_id, scope_id, original_amount, remaining_amount, earned_at, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(lot.id, body.customerId, lot.action, lot.sourceId, lot.scopeId, lot.originalAmount, lot.remainingAmount, lot.earnedAt, lot.expiresAt, now));
  }
  for (const entry of body.ledger) {
    if (!entry.id || !Number.isInteger(entry.delta) || entry.delta === 0 || !entry.idempotencyKey) {
      return corsJson({ ok: false, error: 'Invalid ledger record' }, { status: 400 });
    }
    statements.push(env.SOCIAL_D1.prepare(`
      INSERT OR IGNORE INTO points_ledger (
        id, customer_id, kind, delta, reason, action, source_id, reference_id, idempotency_key, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(entry.id, body.customerId, entry.kind, entry.delta, entry.reason, entry.action ?? null, entry.sourceId ?? null, entry.referenceId ?? null, entry.idempotencyKey, entry.createdAt));
  }
  for (const consumption of body.consumptions) {
    if (!consumption.id || !Number.isInteger(consumption.amount) || consumption.amount <= 0) {
      return corsJson({ ok: false, error: 'Invalid consumption record' }, { status: 400 });
    }
    statements.push(env.SOCIAL_D1.prepare(`
      INSERT OR IGNORE INTO points_lot_consumptions (id, lot_id, ledger_entry_id, amount, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).bind(consumption.id, consumption.lotId, consumption.ledgerEntryId, consumption.amount, consumption.createdAt));
  }
  for (const month of body.monthly) {
    if (!/^\d{6}$/.test(month.monthKey) || !Number.isInteger(month.earnedPoints) || !Number.isInteger(month.redeemedCount)) {
      return corsJson({ ok: false, error: 'Invalid monthly record' }, { status: 400 });
    }
    statements.push(env.SOCIAL_D1.prepare(`
      INSERT OR IGNORE INTO point_monthly_usage (customer_id, month_key, earned_points, redeemed_count, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).bind(body.customerId, month.monthKey, month.earnedPoints, month.redeemedCount, now));
  }

  if (statements.length > 0) await env.SOCIAL_D1.batch(statements);
  await expireLots(env.SOCIAL_D1, now);
  const balance = await getBalance(env.SOCIAL_D1, body.customerId, now);
  return corsJson({ ok: true, customerId: body.customerId, imported: total, balance, storage: 'd1' });
};
