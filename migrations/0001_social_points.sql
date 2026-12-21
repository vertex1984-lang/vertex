CREATE TABLE points_lots (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  action TEXT NOT NULL,
  source_id TEXT NOT NULL,
  scope_id TEXT NOT NULL DEFAULT 'once',
  original_amount INTEGER NOT NULL CHECK (original_amount > 0),
  remaining_amount INTEGER NOT NULL CHECK (remaining_amount >= 0),
  earned_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (customer_id, action, source_id)
);

CREATE INDEX points_lots_customer_expiry
  ON points_lots (customer_id, expires_at, earned_at, id);
CREATE INDEX points_lots_action_scope
  ON points_lots (customer_id, action, scope_id);

CREATE TABLE points_ledger (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  action TEXT,
  source_id TEXT,
  reference_id TEXT,
  order_id TEXT,
  idempotency_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (customer_id, idempotency_key)
);

CREATE INDEX points_ledger_customer_created
  ON points_ledger (customer_id, created_at DESC);
CREATE INDEX points_ledger_reference
  ON points_ledger (reference_id);
CREATE INDEX points_ledger_order
  ON points_ledger (order_id);

CREATE TABLE points_lot_consumptions (
  id TEXT PRIMARY KEY,
  lot_id TEXT NOT NULL,
  ledger_entry_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  created_at INTEGER NOT NULL,
  UNIQUE (lot_id, ledger_entry_id)
);

CREATE INDEX points_lot_consumptions_ledger
  ON points_lot_consumptions (ledger_entry_id);

CREATE TABLE point_monthly_usage (
  customer_id TEXT NOT NULL,
  month_key TEXT NOT NULL,
  earned_points INTEGER NOT NULL DEFAULT 0 CHECK (earned_points >= 0),
  redeemed_count INTEGER NOT NULL DEFAULT 0 CHECK (redeemed_count >= 0),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (customer_id, month_key)
);

CREATE TABLE entitlements (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  type TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  code TEXT UNIQUE,
  min_spent_cents INTEGER,
  amount_cents INTEGER,
  handle TEXT,
  boost INTEGER,
  status TEXT NOT NULL,
  shopify_discount_node_id TEXT UNIQUE,
  order_id TEXT,
  note TEXT,
  expires_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX entitlements_customer_created
  ON entitlements (customer_id, created_at DESC);
CREATE INDEX entitlements_order
  ON entitlements (order_id);
CREATE INDEX entitlements_status
  ON entitlements (status);

CREATE TABLE redemption_requests (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  client_request_id TEXT NOT NULL,
  tier_type TEXT NOT NULL,
  handle TEXT,
  cost INTEGER NOT NULL CHECK (cost > 0),
  month_key TEXT NOT NULL,
  status TEXT NOT NULL,
  entitlement_id TEXT,
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (customer_id, client_request_id)
);

CREATE INDEX redemption_requests_status
  ON redemption_requests (status, updated_at);

CREATE TABLE wishlist_boosts (
  handle TEXT PRIMARY KEY,
  boost INTEGER NOT NULL DEFAULT 0 CHECK (boost >= 0),
  updated_at INTEGER NOT NULL
);

CREATE TABLE webhook_events (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  order_id TEXT,
  payload_hash TEXT,
  status TEXT NOT NULL,
  error TEXT,
  received_at INTEGER NOT NULL,
  processed_at INTEGER
);

CREATE INDEX webhook_events_order
  ON webhook_events (order_id);
