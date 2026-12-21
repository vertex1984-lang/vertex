CREATE TABLE wishlists (
  customer_id TEXT PRIMARY KEY,
  share_id TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE wishlist_items (
  customer_id TEXT NOT NULL,
  product_id TEXT NOT NULL COLLATE NOCASE,
  position INTEGER NOT NULL CHECK (position >= 0),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (customer_id, product_id)
);

CREATE INDEX wishlist_items_product
  ON wishlist_items (product_id, customer_id);

CREATE TABLE wishlist_captures (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL COLLATE NOCASE,
  email TEXT NOT NULL COLLATE NOCASE,
  marketing_consent INTEGER NOT NULL DEFAULT 0 CHECK (marketing_consent IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unsubscribed')),
  source TEXT NOT NULL DEFAULT 'wishlist-capture',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (product_id, email)
);

CREATE INDEX wishlist_captures_email
  ON wishlist_captures (email, status);
CREATE INDEX wishlist_captures_product
  ON wishlist_captures (product_id, status, updated_at DESC);

CREATE TABLE reviews (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE,
  handle TEXT NOT NULL COLLATE NOCASE,
  product_title TEXT,
  author TEXT,
  title TEXT,
  text TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  customer_id TEXT,
  customer_email TEXT COLLATE NOCASE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'deleted')),
  coupon_flag INTEGER NOT NULL DEFAULT 0 CHECK (coupon_flag IN (0, 1)),
  created_at INTEGER NOT NULL,
  moderated_at INTEGER,
  moderated_by TEXT,
  deleted_at INTEGER
);

CREATE INDEX reviews_status_created
  ON reviews (status, created_at DESC);
CREATE INDEX reviews_handle_status
  ON reviews (handle, status, created_at DESC);
CREATE INDEX reviews_customer
  ON reviews (customer_id, created_at DESC);

CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL COLLATE NOCASE,
  email TEXT NOT NULL COLLATE NOCASE,
  source TEXT NOT NULL DEFAULT 'notify-me',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unsubscribed')),
  marketing_consent INTEGER NOT NULL DEFAULT 0 CHECK (marketing_consent IN (0, 1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  unsubscribed_at INTEGER,
  UNIQUE (handle, email)
);

CREATE INDEX subscriptions_email
  ON subscriptions (email, status);
CREATE INDEX subscriptions_handle_status
  ON subscriptions (handle, status, updated_at DESC);

CREATE TABLE marketing_consents (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  status TEXT NOT NULL CHECK (status IN ('granted', 'revoked')),
  source TEXT NOT NULL,
  consented_at INTEGER,
  revoked_at INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE INDEX marketing_consents_status
  ON marketing_consents (status, updated_at DESC);

CREATE TABLE public_api_audit (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  outcome TEXT NOT NULL,
  ip_hash TEXT,
  cf_ray TEXT,
  metadata_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX public_api_audit_created
  ON public_api_audit (created_at DESC);
CREATE INDEX public_api_audit_entity
  ON public_api_audit (entity_type, entity_id, created_at DESC);
CREATE INDEX public_api_audit_request
  ON public_api_audit (request_id, action);
