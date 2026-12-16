CREATE TABLE shop_orders (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  order_name TEXT,
  total_cents INTEGER NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  refunded_cents INTEGER NOT NULL DEFAULT 0 CHECK (refunded_cents >= 0),
  currency_code TEXT NOT NULL DEFAULT 'USD',
  financial_status TEXT,
  fulfillment_status TEXT,
  created_at INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE INDEX shop_orders_customer_created
  ON shop_orders (customer_id, created_at DESC);
CREATE INDEX shop_orders_updated
  ON shop_orders (updated_at);

ALTER TABLE entitlements ADD COLUMN used_at INTEGER;
ALTER TABLE entitlements ADD COLUMN refunded_at INTEGER;
ALTER TABLE entitlements ADD COLUMN refund_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE entitlements ADD COLUMN points_restored INTEGER NOT NULL DEFAULT 0;

CREATE INDEX points_lots_global_expiry
  ON points_lots (expires_at, remaining_amount);
