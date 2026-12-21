import { generateCode, monthKey, type PointEntry, type PointsRules, type RedeemTier } from './_points';

const BALANCE_SQL = `(
  (SELECT COALESCE(SUM(remaining_amount), 0) FROM points_lots WHERE customer_id = ? AND expires_at > ?)
  + (SELECT COALESCE(SUM(delta), 0) FROM points_ledger WHERE customer_id = ? AND kind = 'admin_adjust' AND delta < 0)
)`;

interface LedgerRow {
  id: string;
  delta: number;
  reason: string;
  created_at: number;
}

interface EntitlementRow {
  id: string;
  customer_id: string;
  type: string;
  kind: string;
  title: string;
  code: string | null;
  min_spent_cents: number | null;
  amount_cents: number | null;
  handle: string | null;
  boost: number | null;
  status: string;
  shopify_discount_node_id: string | null;
  order_id: string | null;
  note: string | null;
  expires_at: number | null;
  created_at: number;
}

export interface EntitlementDto {
  id: string;
  uid: string;
  type: string;
  kind: string;
  title: string;
  code?: string;
  minSpent?: string;
  amount?: number;
  status: string;
  shopifyDiscountNodeId?: string;
  orderId?: string;
  expiresAt?: string;
  createdAt: string;
  handle?: string;
  boost?: number;
  note?: string;
}

export interface GrantInput {
  customerId: string;
  action: string;
  sourceId?: string;
  scopeId?: string;
  amount: number;
  reason: string;
  rules: PointsRules;
  now?: number;
  requestId?: string;
  kind?: 'earn' | 'admin_adjust';
}

export interface GrantResult {
  ok: boolean;
  idempotent?: boolean;
  awarded?: number;
  balance?: number;
  error?: string;
}

function iso(ts: number): string {
  return new Date(ts).toISOString();
}

function dollars(cents: number | null): string | undefined {
  return cents === null ? undefined : (cents / 100).toFixed(2);
}

function toEntitlement(row: EntitlementRow): EntitlementDto {
  return {
    id: row.id,
    uid: row.customer_id,
    type: row.type,
    kind: row.kind,
    title: row.title,
    ...(row.code ? { code: row.code } : {}),
    ...(row.min_spent_cents !== null ? { minSpent: dollars(row.min_spent_cents) } : {}),
    ...(row.amount_cents !== null ? { amount: row.amount_cents / 100 } : {}),
    status: row.status,
    ...(row.shopify_discount_node_id ? { shopifyDiscountNodeId: row.shopify_discount_node_id } : {}),
    ...(row.order_id ? { orderId: row.order_id } : {}),
    ...(row.expires_at !== null ? { expiresAt: iso(row.expires_at) } : {}),
    createdAt: iso(row.created_at),
    ...(row.handle ? { handle: row.handle } : {}),
    ...(row.boost !== null ? { boost: row.boost } : {}),
    ...(row.note ? { note: row.note } : {}),
  };
}

export function addNaturalMonths(timestamp: number, months: number): number {
  const date = new Date(timestamp);
  const day = date.getUTCDate();
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1, date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.getTime();
}

export async function getBalance(db: D1Database, customerId: string, now = Date.now()): Promise<number> {
  const row = await db.prepare(`SELECT ${BALANCE_SQL} AS balance`).bind(customerId, now, customerId).first<{ balance: number }>();
  return Number(row?.balance || 0);
}

export async function expireLots(db: D1Database, now = Date.now()): Promise<void> {
  await db.batch([
    db.prepare(`
      INSERT INTO points_ledger (
        id, customer_id, kind, delta, reason, action, reference_id, idempotency_key, created_at
      )
      SELECT
        'expire:' || id, customer_id, 'expire', -remaining_amount,
        'Expired points', 'expire', id, 'expire:' || id, ?
      FROM points_lots
      WHERE expires_at <= ? AND remaining_amount > 0
      ON CONFLICT DO NOTHING
    `).bind(now, now),
    db.prepare('UPDATE points_lots SET remaining_amount = 0 WHERE expires_at <= ? AND remaining_amount > 0').bind(now),
  ]);
}

export async function getMonthlyUsage(db: D1Database, customerId: string, key = monthKey()): Promise<{ earned: number; redeemed: number }> {
  const row = await db.prepare('SELECT earned_points, redeemed_count FROM point_monthly_usage WHERE customer_id = ? AND month_key = ?').bind(customerId, key).first<{ earned_points: number; redeemed_count: number }>();
  return { earned: Number(row?.earned_points || 0), redeemed: Number(row?.redeemed_count || 0) };
}

export async function listLedger(db: D1Database, customerId: string, limit = 50): Promise<PointEntry[]> {
  const result = await db.prepare('SELECT id, delta, reason, created_at FROM points_ledger WHERE customer_id = ? ORDER BY created_at DESC, id DESC LIMIT ?').bind(customerId, limit).all<LedgerRow>();
  return result.results.map((row) => ({ delta: row.delta, reason: row.reason, ts: row.created_at }));
}

export async function listEntitlements(db: D1Database, customerId: string): Promise<EntitlementDto[]> {
  const result = await db.prepare(`
    SELECT * FROM entitlements
    WHERE customer_id = ? AND status IN ('active', 'manual-pending', 'applied', 'revoked', 'expired')
    ORDER BY created_at DESC, id DESC
  `).bind(customerId).all<EntitlementRow>();
  return result.results.map(toEntitlement);
}

export async function getPointsOverview(db: D1Database, customerId: string, now = Date.now()) {
  await expireLots(db, now);
  const [balance, log, entitlements, usage] = await Promise.all([
    getBalance(db, customerId, now),
    listLedger(db, customerId),
    listEntitlements(db, customerId),
    getMonthlyUsage(db, customerId),
  ]);
  return { balance, log, entitlements, monthRedeemed: usage.redeemed };
}

async function existingGrant(db: D1Database, customerId: string, idempotencyKey: string): Promise<boolean> {
  const row = await db.prepare('SELECT id FROM points_ledger WHERE customer_id = ? AND idempotency_key = ?').bind(customerId, idempotencyKey).first<{ id: string }>();
  return Boolean(row);
}

export async function grantPoints(db: D1Database, input: GrantInput): Promise<GrantResult> {
  const now = input.now ?? Date.now();
  const kind = input.kind ?? 'earn';
  const sourceId = input.sourceId ?? input.requestId ?? 'once';
  const idempotencyKey = input.requestId ? `${kind}:${input.requestId}` : `${kind}:${input.action}:${sourceId}`;
  if (await existingGrant(db, input.customerId, idempotencyKey)) {
    return { ok: true, idempotent: true, awarded: 0, balance: await getBalance(db, input.customerId, now) };
  }

  const lotId = `lot:${kind}:${input.customerId}:${idempotencyKey}`;
  const ledgerId = `ledger:${kind}:${input.customerId}:${idempotencyKey}`;
  const key = monthKey(new Date(now));
  const cap = kind === 'earn' ? input.rules.earnCaps[input.action] : undefined;
  const capValue = cap ?? null;
  const monthlyCap = kind === 'earn' ? input.rules.earnMonthlyCap : input.amount;
  const insertLot = db.prepare(`
    INSERT INTO points_lots (
      id, customer_id, action, source_id, scope_id, original_amount,
      remaining_amount, earned_at, expires_at, created_at
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE ? > 0 AND (
      ? = 'admin_adjust' OR (
        COALESCE((SELECT earned_points FROM point_monthly_usage WHERE customer_id = ? AND month_key = ?), 0) + ? <= ?
        AND (
          ? IS NULL OR
          (CASE WHEN ? = 'comment' THEN
            COALESCE((SELECT SUM(delta) FROM points_ledger WHERE customer_id = ? AND action = ? AND kind = 'earn' AND created_at >= ?), 0)
          ELSE
            COALESCE((SELECT SUM(original_amount) FROM points_lots WHERE customer_id = ? AND action = ? AND scope_id = ?), 0)
          END) + ? <= ?
        )
      )
    )
  `).bind(
    lotId, input.customerId, input.action, sourceId, input.scopeId ?? 'once', input.amount,
    input.amount, now, addNaturalMonths(now, input.rules.expiryMonths), now,
    input.amount, kind,
    input.customerId, key, input.amount, monthlyCap,
    capValue, input.action,
    input.customerId, input.action, now - 86400000,
    input.customerId, input.action, input.scopeId ?? 'once',
    input.amount, capValue ?? 0
  );
  const insertLedger = db.prepare(`
    INSERT INTO points_ledger (
      id, customer_id, kind, delta, reason, action, source_id, reference_id, idempotency_key, created_at
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE EXISTS (SELECT 1 FROM points_lots WHERE id = ?)
  `).bind(ledgerId, input.customerId, kind, input.amount, input.reason, input.action, sourceId, lotId, idempotencyKey, now, lotId);

  const statements = [insertLot, insertLedger];
  if (kind === 'earn') {
    statements.push(db.prepare(`
      INSERT INTO point_monthly_usage (customer_id, month_key, earned_points, redeemed_count, updated_at)
      SELECT ?, ?, ?, 0, ? WHERE EXISTS (SELECT 1 FROM points_lots WHERE id = ?)
      ON CONFLICT (customer_id, month_key) DO UPDATE SET
        earned_points = point_monthly_usage.earned_points + excluded.earned_points,
        updated_at = excluded.updated_at
    `).bind(input.customerId, key, input.amount, now, lotId));
  }

  try {
    const results = await db.batch(statements);
    if (!results[0].meta.changes) {
      return { ok: false, error: 'Cap reached for this action or monthly earn limit' };
    }
  } catch (error) {
    if (await existingGrant(db, input.customerId, idempotencyKey)) {
      return { ok: true, idempotent: true, awarded: 0, balance: await getBalance(db, input.customerId, now) };
    }
    throw error;
  }
  return { ok: true, awarded: input.amount, balance: await getBalance(db, input.customerId, now) };
}

export async function adjustPoints(db: D1Database, input: GrantInput & { amount: number }): Promise<GrantResult> {
  if (input.amount > 0) return grantPoints(db, { ...input, kind: 'admin_adjust' });
  const now = input.now ?? Date.now();
  const requestId = input.requestId ?? crypto.randomUUID();
  const idempotencyKey = `admin_adjust:${requestId}`;
  if (await existingGrant(db, input.customerId, idempotencyKey)) {
    return { ok: true, idempotent: true, awarded: 0, balance: await getBalance(db, input.customerId, now) };
  }
  const ledgerId = `ledger:admin_adjust:${input.customerId}:${requestId}`;
  try {
    await db.prepare(`
      INSERT INTO points_ledger (
        id, customer_id, kind, delta, reason, action, source_id, reference_id, idempotency_key, created_at
      ) VALUES (?, ?, 'admin_adjust', ?, ?, 'admin_adjust', ?, ?, ?, ?)
    `).bind(ledgerId, input.customerId, input.amount, input.reason, input.sourceId ?? requestId, ledgerId, idempotencyKey, now).run();
  } catch (error) {
    if (await existingGrant(db, input.customerId, idempotencyKey)) {
      return { ok: true, idempotent: true, awarded: 0, balance: await getBalance(db, input.customerId, now) };
    }
    throw error;
  }
  return { ok: true, awarded: input.amount, balance: await getBalance(db, input.customerId, now) };
}

export async function getDebtReport(db: D1Database, now = Date.now()): Promise<Array<{ uidPrefix: string; balance: number }>> {
  await expireLots(db, now);
  const result = await db.prepare(`
    SELECT accounts.customer_id,
      COALESCE((SELECT SUM(remaining_amount) FROM points_lots WHERE customer_id = accounts.customer_id AND expires_at > ?), 0)
      + COALESCE((SELECT SUM(delta) FROM points_ledger WHERE customer_id = accounts.customer_id AND kind = 'admin_adjust' AND delta < 0), 0) AS balance
    FROM (SELECT DISTINCT customer_id FROM points_ledger) AS accounts
  `).bind(now).all<{ customer_id: string; balance: number }>();
  return result.results
    .map((row) => ({ uidPrefix: row.customer_id.slice(0, 8), balance: Number(row.balance) }))
    .filter((row) => row.balance !== 0)
    .sort((a, b) => b.balance - a.balance);
}

interface RedemptionRow {
  id: string;
  status: string;
  client_request_id: string;
  entitlement_id: string | null;
  error: string | null;
}

interface ReserveResult {
  ok: boolean;
  error?: string;
  balance?: number;
  monthRedeemed?: number;
  requestDbId?: string;
  clientRequestId?: string;
  entitlement?: EntitlementDto;
  completed?: boolean;
  status?: 'pending' | 'completed' | 'failed';
}

async function entitlementByRequest(db: D1Database, requestDbId: string): Promise<EntitlementDto | undefined> {
  const row = await db.prepare('SELECT * FROM entitlements WHERE id = (SELECT entitlement_id FROM redemption_requests WHERE id = ?)').bind(requestDbId).first<EntitlementRow>();
  return row ? toEntitlement(row) : undefined;
}

export async function findRedemption(db: D1Database, customerId: string, clientRequestId: string): Promise<ReserveResult | undefined> {
  const row = await db.prepare('SELECT * FROM redemption_requests WHERE customer_id = ? AND client_request_id = ?').bind(customerId, clientRequestId).first<RedemptionRow>();
  if (!row) return undefined;
  const balance = await getBalance(db, customerId);
  const usage = await getMonthlyUsage(db, customerId);
  return {
    ok: row.status === 'completed',
    error: row.error ?? (row.status === 'pending' ? 'Redemption is still processing' : undefined),
    balance,
    monthRedeemed: usage.redeemed,
    requestDbId: row.id,
    clientRequestId,
    entitlement: row.entitlement_id ? await entitlementByRequest(db, row.id) : undefined,
    completed: row.status === 'completed',
    status: row.status as 'pending' | 'completed' | 'failed',
  };
}

export async function reserveRedemption(
  db: D1Database,
  input: { customerId: string; clientRequestId?: string; tier: RedeemTier; handle?: string; rules: PointsRules; now?: number }
): Promise<ReserveResult> {
  const now = input.now ?? Date.now();
  const clientRequestId = input.clientRequestId || crypto.randomUUID();
  const existing = await findRedemption(db, input.customerId, clientRequestId);
  if (existing) return existing;
  await expireLots(db, now);

  const requestDbId = crypto.randomUUID();
  const entitlementId = crypto.randomUUID();
  const ledgerId = `redeem:${requestDbId}`;
  const key = monthKey(new Date(now));
  const tier = input.tier;
  const handle = input.handle ?? null;
  const code = tier.kind === 'coupon' || tier.kind === 'freeship' ? generateCode(tier.kind === 'coupon' ? 'MKPTS' : 'MKSHIP') : null;
  const entitlementStatus = tier.kind === 'gift' ? 'manual-pending' : tier.kind === 'vote' ? 'applied' : 'pending';
  const minSpentCents = tier.minSpent ? Math.round(Number(tier.minSpent) * 100) : null;
  const amountCents = tier.amount === undefined ? null : Math.round(tier.amount * 100);
  const expiresAt = code ? now + 90 * 86400000 : null;

  const insertRequest = db.prepare(`
    INSERT INTO redemption_requests (
      id, customer_id, client_request_id, tier_type, handle, cost, month_key,
      status, entitlement_id, created_at, updated_at
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?
    WHERE ${BALANCE_SQL} >= ?
      AND COALESCE((SELECT redeemed_count FROM point_monthly_usage WHERE customer_id = ? AND month_key = ?), 0) < ?
  `).bind(
    requestDbId, input.customerId, clientRequestId, tier.type, handle, tier.cost, key, entitlementId, now, now,
    input.customerId, now, input.customerId, tier.cost, input.customerId, key, input.rules.redeemMonthlyLimit
  );
  const statements = [
    db.prepare('INSERT OR IGNORE INTO point_monthly_usage (customer_id, month_key, earned_points, redeemed_count, updated_at) VALUES (?, ?, 0, 0, ?)').bind(input.customerId, key, now),
    insertRequest,
    db.prepare(`
      INSERT INTO entitlements (
        id, customer_id, type, kind, title, code, min_spent_cents, amount_cents,
        handle, boost, status, note, expires_at, created_at, updated_at
      )
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM redemption_requests WHERE id = ?)
    `).bind(
      entitlementId, input.customerId, tier.type, tier.kind, tier.title, code, minSpentCents, amountCents,
      handle, tier.kind === 'vote' ? 5 : null, entitlementStatus,
      tier.kind === 'gift' ? 'Shipped with your next order by our team.' : null,
      expiresAt, now, now, requestDbId
    ),
    db.prepare(`
      INSERT INTO points_ledger (
        id, customer_id, kind, delta, reason, action, source_id, reference_id, idempotency_key, created_at
      )
      SELECT ?, ?, 'redeem', ?, ?, 'redeem', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM redemption_requests WHERE id = ?)
    `).bind(ledgerId, input.customerId, -tier.cost, `Redeem: ${tier.title}`, tier.type, entitlementId, ledgerId, now, requestDbId),
    db.prepare(`
      WITH ordered AS (
        SELECT id, remaining_amount,
          SUM(remaining_amount) OVER (ORDER BY expires_at, earned_at, id) AS running_total
        FROM points_lots
        WHERE customer_id = ? AND expires_at > ? AND remaining_amount > 0
      ), allocations AS (
        SELECT id AS lot_id, MIN(remaining_amount, MAX(0, ? - (running_total - remaining_amount))) AS amount
        FROM ordered
      )
      INSERT INTO points_lot_consumptions (id, lot_id, ledger_entry_id, amount, created_at)
      SELECT 'consume:' || lot_id || ':' || ?, lot_id, ?, amount, ?
      FROM allocations
      WHERE amount > 0 AND EXISTS (SELECT 1 FROM redemption_requests WHERE id = ?)
    `).bind(input.customerId, now, tier.cost, ledgerId, ledgerId, now, requestDbId),
    db.prepare(`
      WITH ordered AS (
        SELECT id, remaining_amount,
          SUM(remaining_amount) OVER (ORDER BY expires_at, earned_at, id) AS running_total
        FROM points_lots
        WHERE customer_id = ? AND expires_at > ? AND remaining_amount > 0
      ), allocations AS (
        SELECT id AS lot_id, MIN(remaining_amount, MAX(0, ? - (running_total - remaining_amount))) AS amount
        FROM ordered
      )
      UPDATE points_lots
      SET remaining_amount = remaining_amount - (SELECT amount FROM allocations WHERE lot_id = points_lots.id)
      WHERE id IN (SELECT lot_id FROM allocations WHERE amount > 0)
        AND EXISTS (SELECT 1 FROM redemption_requests WHERE id = ?)
    `).bind(input.customerId, now, tier.cost, requestDbId),
    db.prepare(`
      UPDATE point_monthly_usage SET redeemed_count = redeemed_count + 1, updated_at = ?
      WHERE customer_id = ? AND month_key = ?
        AND EXISTS (SELECT 1 FROM redemption_requests WHERE id = ?)
    `).bind(now, input.customerId, key, requestDbId),
  ];

  if (tier.kind === 'vote') {
    statements.push(db.prepare(`
      INSERT INTO wishlist_boosts (handle, boost, updated_at)
      SELECT ?, 5, ? WHERE EXISTS (SELECT 1 FROM redemption_requests WHERE id = ?)
      ON CONFLICT (handle) DO UPDATE SET boost = wishlist_boosts.boost + 5, updated_at = excluded.updated_at
    `).bind(handle, now, requestDbId));
  }
  statements.push(db.prepare(`
    UPDATE redemption_requests SET status = 'completed', updated_at = ?
    WHERE id = ? AND ? IN ('gift', 'vote')
  `).bind(now, requestDbId, tier.kind));

  try {
    const results = await db.batch(statements);
    if (!results[1].meta.changes) {
      const balance = await getBalance(db, input.customerId, now);
      const usage = await getMonthlyUsage(db, input.customerId, key);
      const error = usage.redeemed >= input.rules.redeemMonthlyLimit
        ? `Monthly redemption limit reached (${input.rules.redeemMonthlyLimit}/month)`
        : `Not enough points — you have ${balance}, this costs ${tier.cost}`;
      return { ok: false, error, balance, monthRedeemed: usage.redeemed };
    }
  } catch (error) {
    const duplicate = await findRedemption(db, input.customerId, clientRequestId);
    if (duplicate) return duplicate;
    throw error;
  }
  const completed = tier.kind === 'gift' || tier.kind === 'vote';
  return {
    ok: completed,
    balance: await getBalance(db, input.customerId, now),
    monthRedeemed: (await getMonthlyUsage(db, input.customerId, key)).redeemed,
    requestDbId,
    clientRequestId,
    entitlement: await entitlementByRequest(db, requestDbId),
    completed,
    status: completed ? 'completed' : 'pending',
  };
}

export async function completeRedemption(db: D1Database, requestDbId: string, shopifyDiscountNodeId: string): Promise<void> {
  const now = Date.now();
  await db.batch([
    db.prepare("UPDATE entitlements SET status = 'active', shopify_discount_node_id = ?, updated_at = ? WHERE id = (SELECT entitlement_id FROM redemption_requests WHERE id = ?)").bind(shopifyDiscountNodeId, now, requestDbId),
    db.prepare("UPDATE redemption_requests SET status = 'completed', updated_at = ? WHERE id = ? AND status = 'pending'").bind(now, requestDbId),
  ]);
}

export async function failRedemption(db: D1Database, requestDbId: string, message: string): Promise<void> {
  const now = Date.now();
  const ledgerId = `redeem:${requestDbId}`;
  await db.batch([
    db.prepare(`
      INSERT INTO points_ledger (
        id, customer_id, kind, delta, reason, action, source_id, reference_id, idempotency_key, created_at
      )
      SELECT 'refund:' || id, customer_id, 'refund', cost, 'Redeem failed: ' || ?, 'refund', tier_type, entitlement_id, 'refund:' || id, ?
      FROM redemption_requests WHERE id = ? AND status = 'pending'
      ON CONFLICT DO NOTHING
    `).bind(message.slice(0, 160), now, requestDbId),
    db.prepare(`
      UPDATE points_lots
      SET remaining_amount = remaining_amount + (
        SELECT SUM(amount) FROM points_lot_consumptions WHERE lot_id = points_lots.id AND ledger_entry_id = ?
      )
      WHERE id IN (SELECT lot_id FROM points_lot_consumptions WHERE ledger_entry_id = ?)
        AND EXISTS (SELECT 1 FROM redemption_requests WHERE id = ? AND status = 'pending')
    `).bind(ledgerId, ledgerId, requestDbId),
    db.prepare(`
      DELETE FROM points_lot_consumptions WHERE ledger_entry_id = ?
        AND EXISTS (SELECT 1 FROM redemption_requests WHERE id = ? AND status = 'pending')
    `).bind(ledgerId, requestDbId),
    db.prepare(`
      UPDATE point_monthly_usage SET redeemed_count = redeemed_count - 1, updated_at = ?
      WHERE customer_id = (SELECT customer_id FROM redemption_requests WHERE id = ?)
        AND month_key = (SELECT month_key FROM redemption_requests WHERE id = ?)
        AND redeemed_count > 0
        AND EXISTS (SELECT 1 FROM redemption_requests WHERE id = ? AND status = 'pending')
    `).bind(now, requestDbId, requestDbId, requestDbId),
    db.prepare(`
      UPDATE entitlements SET status = 'sync_failed', note = ?, updated_at = ?
      WHERE id = (SELECT entitlement_id FROM redemption_requests WHERE id = ? AND status = 'pending')
    `).bind(message.slice(0, 160), now, requestDbId),
    db.prepare("UPDATE redemption_requests SET status = 'failed', error = ?, updated_at = ? WHERE id = ? AND status = 'pending'").bind(message.slice(0, 160), now, requestDbId),
  ]);
}
