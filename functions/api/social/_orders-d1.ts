export interface OrderEventInput {
  eventId: string;
  topic: 'orders/paid' | 'orders/cancelled' | 'orders/refunded';
  orderId: string;
  customerId?: string | null;
  orderName?: string;
  totalCents?: number;
  refundedCents?: number;
  currencyCode?: string;
  financialStatus?: string;
  fulfillmentStatus?: string;
  orderCreatedAt?: number;
  discountCodes?: string[];
  payloadHash?: string;
  now?: number;
}

export async function webhookAlreadyProcessed(db: D1Database, eventId: string): Promise<boolean> {
  const row = await db.prepare("SELECT status FROM webhook_events WHERE id = ?").bind(eventId).first<{ status: string }>();
  return row?.status === 'processed';
}

export async function processOrderPaid(db: D1Database, input: OrderEventInput): Promise<{ alreadyProcessed: boolean; linked: number; giftLinked: boolean }> {
  if (await webhookAlreadyProcessed(db, input.eventId)) return { alreadyProcessed: true, linked: 0, giftLinked: false };
  const now = input.now ?? Date.now();
  const statements: D1PreparedStatement[] = [
    db.prepare(`
      INSERT OR IGNORE INTO webhook_events (id, topic, order_id, payload_hash, status, received_at)
      VALUES (?, ?, ?, ?, 'processing', ?)
    `).bind(input.eventId, input.topic, input.orderId, input.payloadHash ?? null, now),
    db.prepare(`
      INSERT INTO shop_orders (
        id, customer_id, order_name, total_cents, refunded_cents, currency_code,
        financial_status, fulfillment_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        customer_id = COALESCE(excluded.customer_id, shop_orders.customer_id),
        order_name = COALESCE(excluded.order_name, shop_orders.order_name),
        total_cents = excluded.total_cents,
        currency_code = excluded.currency_code,
        financial_status = excluded.financial_status,
        fulfillment_status = excluded.fulfillment_status,
        updated_at = excluded.updated_at
    `).bind(
      input.orderId,
      input.customerId ?? null,
      input.orderName ?? null,
      input.totalCents ?? 0,
      input.currencyCode ?? 'USD',
      input.financialStatus ?? 'PAID',
      input.fulfillmentStatus ?? null,
      input.orderCreatedAt ?? null,
      now
    ),
  ];

  const statementsBeforeCodes = statements.length;
  for (const code of [...new Set(input.discountCodes ?? [])]) {
    statements.push(db.prepare(`
      UPDATE entitlements SET status = 'used', order_id = ?, used_at = ?, updated_at = ?
      WHERE code = ? AND status = 'active' AND (? IS NULL OR customer_id = ?)
    `).bind(input.orderId, now, now, code, input.customerId ?? null, input.customerId ?? null));
  }
  if (input.customerId) {
    statements.push(db.prepare(`
      UPDATE entitlements SET order_id = ?, updated_at = ?
      WHERE id = (
        SELECT id FROM entitlements
        WHERE customer_id = ? AND kind = 'gift' AND status = 'manual-pending' AND order_id IS NULL
        ORDER BY created_at, id LIMIT 1
      )
    `).bind(input.orderId, now, input.customerId));
  }
  statements.push(db.prepare(`
    UPDATE webhook_events SET status = 'processed', processed_at = ? WHERE id = ?
  `).bind(now, input.eventId));

  const results = await db.batch(statements);
  const linked = results.slice(statementsBeforeCodes, statementsBeforeCodes + new Set(input.discountCodes ?? []).size)
    .reduce((sum, result) => sum + Number(result.meta.changes || 0), 0);
  const giftLinked = input.customerId ? Number(results[results.length - 2].meta.changes || 0) > 0 : false;
  return { alreadyProcessed: false, linked, giftLinked };
}

export function moneyToCents(value: unknown): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
}

import { addNaturalMonths } from './_d1';
import type { PointsRules } from './_points';

interface AftersaleEntitlementRow {
  id: string;
  customer_id: string;
  kind: string;
  code: string | null;
  status: string;
  shopify_discount_node_id: string | null;
  cost: number;
  points_restored: number;
}

function restoreStatements(
  db: D1Database,
  input: OrderEventInput,
  entitlement: AftersaleEntitlementRow,
  targetStatus: 'revoked' | 'refunded' | 'partially_refunded',
  rules: PointsRules,
  now: number
): D1PreparedStatement[] {
  const full = input.topic === 'orders/cancelled' || (input.totalCents ?? 0) > 0 && (input.refundedCents ?? 0) >= (input.totalCents ?? 0);
  const targetPoints = full ? entitlement.cost : entitlement.points_restored;
  const restore = Math.max(0, targetPoints - entitlement.points_restored);
  const sourceId = `${input.orderId}:${entitlement.id}:${targetPoints}`;
  const lotId = `lot:order_refund:${sourceId}`;
  const ledgerId = `ledger:order_refund:${sourceId}`;
  return [
    db.prepare(`
      UPDATE entitlements SET status = ?, order_id = ?, refunded_at = ?, refund_cents = ?, points_restored = ?, updated_at = ?
      WHERE id = ?
    `).bind(targetStatus, input.orderId, now, input.refundedCents ?? 0, targetPoints, now, entitlement.id),
    db.prepare(`
      INSERT INTO points_lots (
        id, customer_id, action, source_id, scope_id, original_amount,
        remaining_amount, earned_at, expires_at, created_at
      )
      SELECT ?, ?, 'order_refund', ?, 'once', ?, ?, ?, ?, ?
      WHERE ? > 0
      ON CONFLICT DO NOTHING
    `).bind(
      lotId, entitlement.customer_id, sourceId, restore, restore, now,
      addNaturalMonths(now, rules.expiryMonths), now, restore
    ),
    db.prepare(`
      INSERT INTO points_ledger (
        id, customer_id, kind, delta, reason, action, source_id, reference_id, order_id, idempotency_key, created_at
      )
      SELECT ?, ?, 'refund', ?, ?, 'order_refund', ?, ?, ?, ?, ?
      WHERE ? > 0
      ON CONFLICT DO NOTHING
    `).bind(
      ledgerId, entitlement.customer_id, restore, `Refund: ${input.orderName || input.orderId}`,
      sourceId, entitlement.id, input.orderId, ledgerId, now, restore
    ),
  ];
}

async function aftersaleEntitlements(db: D1Database, input: OrderEventInput): Promise<AftersaleEntitlementRow[]> {
  const codes = [...new Set(input.discountCodes ?? [])];
  const codeClause = codes.length > 0 ? `OR code IN (${codes.map(() => '?').join(',')})` : '';
  const result = await db.prepare(`
    SELECT entitlements.*, COALESCE((
      SELECT cost FROM redemption_requests WHERE entitlement_id = entitlements.id
    ), 0) AS cost
    FROM entitlements
    WHERE order_id = ? ${codeClause}
  `).bind(input.orderId, ...codes).all<AftersaleEntitlementRow>();
  return result.results;
}

function orderUpsert(db: D1Database, input: OrderEventInput, now: number): D1PreparedStatement {
  return db.prepare(`
    INSERT INTO shop_orders (
      id, customer_id, order_name, total_cents, refunded_cents, currency_code,
      financial_status, fulfillment_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      customer_id = COALESCE(excluded.customer_id, shop_orders.customer_id),
      order_name = COALESCE(excluded.order_name, shop_orders.order_name),
      total_cents = CASE WHEN excluded.total_cents > 0 THEN excluded.total_cents ELSE shop_orders.total_cents END,
      refunded_cents = MAX(shop_orders.refunded_cents, excluded.refunded_cents),
      currency_code = excluded.currency_code,
      financial_status = excluded.financial_status,
      fulfillment_status = excluded.fulfillment_status,
      updated_at = excluded.updated_at
  `).bind(
    input.orderId, input.customerId ?? null, input.orderName ?? null, input.totalCents ?? 0,
    input.refundedCents ?? 0, input.currencyCode ?? 'USD', input.financialStatus ?? null,
    input.fulfillmentStatus ?? null, input.orderCreatedAt ?? null, now
  );
}

export async function processOrderAftersale(
  db: D1Database,
  input: OrderEventInput,
  rules: PointsRules
): Promise<{ alreadyProcessed: boolean; pendingDeactivation: Array<{ entitlementId: string; nodeId: string }>; restored: number }> {
  if (await webhookAlreadyProcessed(db, input.eventId)) return { alreadyProcessed: true, pendingDeactivation: [], restored: 0 };
  const now = input.now ?? Date.now();
  const entitlements = await aftersaleEntitlements(db, input);
  const full = input.topic === 'orders/cancelled' || (input.totalCents ?? 0) > 0 && (input.refundedCents ?? 0) >= (input.totalCents ?? 0);
  const pending = new Map<string, string>();
  const statements: D1PreparedStatement[] = [
    db.prepare(`
      INSERT OR IGNORE INTO webhook_events (id, topic, order_id, payload_hash, status, received_at)
      VALUES (?, ?, ?, ?, 'processing', ?)
    `).bind(input.eventId, input.topic, input.orderId, input.payloadHash ?? null, now),
    orderUpsert(db, input, now),
  ];
  let restored = 0;

  for (const entitlement of entitlements) {
    if (entitlement.status === 'revocation_pending' && entitlement.shopify_discount_node_id) {
      pending.set(entitlement.id, entitlement.shopify_discount_node_id);
      continue;
    }
    if (entitlement.status === 'active' && (entitlement.kind === 'coupon' || entitlement.kind === 'freeship') && full) {
      statements.push(db.prepare(`
        UPDATE entitlements SET status = 'revocation_pending', order_id = ?, refunded_at = ?, refund_cents = ?, updated_at = ?
        WHERE id = ? AND status = 'active'
      `).bind(input.orderId, now, input.refundedCents ?? 0, now, entitlement.id));
      if (entitlement.shopify_discount_node_id) pending.set(entitlement.id, entitlement.shopify_discount_node_id);
      continue;
    }
    if (!full && entitlement.status === 'used') {
      statements.push(...restoreStatements(db, input, entitlement, 'partially_refunded', rules, now));
      continue;
    }
    if (!full) continue;
    if (entitlement.status === 'used' || entitlement.status === 'partially_refunded') {
      statements.push(...restoreStatements(db, input, entitlement, 'refunded', rules, now));
      restored += Math.max(0, entitlement.cost - entitlement.points_restored);
      continue;
    }
    if (['active', 'manual-pending'].includes(entitlement.status)) {
      statements.push(...restoreStatements(db, input, entitlement, 'revoked', rules, now));
      restored += Math.max(0, entitlement.cost - entitlement.points_restored);
    }
  }

  statements.push(db.prepare(`
    UPDATE webhook_events SET status = ?, processed_at = ? WHERE id = ?
  `).bind(pending.size > 0 ? 'processing' : 'processed', pending.size > 0 ? null : now, input.eventId));
  await db.batch(statements);
  return {
    alreadyProcessed: false,
    pendingDeactivation: [...pending].map(([entitlementId, nodeId]) => ({ entitlementId, nodeId })),
    restored,
  };
}

export async function finalizeRevocation(
  db: D1Database,
  input: OrderEventInput,
  entitlementId: string,
  rules: PointsRules
): Promise<void> {
  const row = await db.prepare(`
    SELECT entitlements.*, COALESCE((
      SELECT cost FROM redemption_requests WHERE entitlement_id = entitlements.id
    ), 0) AS cost
    FROM entitlements WHERE id = ? AND order_id = ?
  `).bind(entitlementId, input.orderId).first<AftersaleEntitlementRow>();
  if (!row) return;
  const now = input.now ?? Date.now();
  await db.batch([
    ...restoreStatements(db, input, row, 'revoked', rules, now),
    db.prepare(`
      UPDATE webhook_events SET status = 'processed', processed_at = ?
      WHERE id = ? AND NOT EXISTS (
        SELECT 1 FROM entitlements WHERE order_id = ? AND status = 'revocation_pending'
      )
    `).bind(now, input.eventId, input.orderId),
  ]);
}

export async function markOrderAftersaleFailed(db: D1Database, eventId: string, error: string): Promise<void> {
  await db.prepare("UPDATE webhook_events SET status = 'failed', error = ? WHERE id = ?").bind(error.slice(0, 300), eventId).run();
}
