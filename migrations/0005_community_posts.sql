-- Community Real Homes（社交四期 4B，方案 7.7；lead 裁决 2026-12-26）。
-- 衔接：评论复用 0004 的 comments 表（target_type='community_post' 已预留）；
-- API 层防滥用审计沿用 0003 的 public_api_audit（批量写入）；本批新增审核专属流水表。
-- 状态口径（lead 裁决）：库内 status='approved' 对应方案/页面显示的 Published。
-- 铁律：公开接口只返回 approved；未审核/被拒/删除/下架内容仅作者与运营可见（方案 7.5）；
-- verified_purchase / order_verified 一律服务端重算，前端字段一律忽略（方案 7.2）。

CREATE TABLE IF NOT EXISTS community_posts (
  id                 TEXT PRIMARY KEY,                 -- post_{rand}
  customer_id        TEXT NOT NULL,                    -- Shopify Customer GID（统一登录；购买非发布前提）
  post_type          TEXT NOT NULL DEFAULT 'real_home',-- real_home（4C 预留 shared_inspiration）
  body               TEXT NOT NULL,                    -- 纯文本 1..500（写入前校验，同 comments 口径）
  room_type          TEXT NOT NULL DEFAULT '',         -- Bedroom / Living Room / Outdoor…（lookbook room 词表）
  style_tags         TEXT NOT NULL DEFAULT '[]',       -- JSON 数组（现有风格注册表 key）
  color_tags         TEXT NOT NULL DEFAULT '[]',       -- JSON 数组
  drop_id            TEXT,                             -- 提交时自动继承当前 Drop；运营可改；空=不关联
  status             TEXT NOT NULL DEFAULT 'pending',  -- draft | pending | approved(=Published) | rejected | unpublished | deleted
  consent_original   INTEGER NOT NULL DEFAULT 0,       -- 原创确认（提交时必须=1）
  consent_display    INTEGER NOT NULL DEFAULT 0,       -- 展示授权确认（提交时必须=1）
  verified_purchase  INTEGER NOT NULL DEFAULT 0,       -- 服务端重算（任一 exact 商品订单命中=1），前端不可指定
  featured           INTEGER NOT NULL DEFAULT 0,       -- 主页 Featured（运营）
  featured_order     INTEGER,                          -- Featured 排序位
  comment_count      INTEGER NOT NULL DEFAULT 0,       -- 冗余 approved 未删评论数（列表/主页展示）
  rejection_note     TEXT,                             -- 驳回原因/修改建议（我的内容页展示）
  request_id         TEXT NOT NULL,                    -- 幂等键：同账号同 requestId 仅一条（同 4A 口径）
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  published_at       INTEGER,                          -- approve 时间（Latest 排序）
  moderated_at       INTEGER,
  moderated_by       TEXT,
  UNIQUE(customer_id, request_id)
);

CREATE INDEX IF NOT EXISTS idx_cposts_status ON community_posts(status, published_at);
CREATE INDEX IF NOT EXISTS idx_cposts_drop ON community_posts(drop_id, status);
CREATE INDEX IF NOT EXISTS idx_cposts_author ON community_posts(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_cposts_room ON community_posts(room_type, status);

-- 图片：R2 对象元数据（不存公开 URL；公开读经受控路由校验帖子状态，方案见 docs/social-4b-design.md §3）
CREATE TABLE IF NOT EXISTS community_post_images (
  id          TEXT PRIMARY KEY,                       -- img_{rand}
  post_id     TEXT NOT NULL,
  r2_key      TEXT NOT NULL,                          -- community/{date}/{uploadId}.webp
  position    INTEGER NOT NULL CHECK (position BETWEEN 1 AND 6),
  width       INTEGER,
  height      INTEGER,
  mime        TEXT,
  alt         TEXT,
  status      TEXT NOT NULL DEFAULT 'pending',        -- pending（随帖）| approved | removed（拒/下架/删除同步）
  created_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cpimages_post ON community_post_images(post_id, position);
CREATE INDEX IF NOT EXISTS idx_cpimages_status ON community_post_images(status);

-- 商品关联：exact/similar 严格区分文案（方案 7.6）；order_verified 服务端重算
CREATE TABLE IF NOT EXISTS community_post_products (
  id             TEXT PRIMARY KEY,                    -- cpp_{rand}
  post_id        TEXT NOT NULL,
  handle         TEXT NOT NULL,                       -- 站内 handle（必须存在且未隐藏，写入前校验）
  relation       TEXT NOT NULL CHECK (relation IN ('exact', 'similar')),
  source         TEXT NOT NULL DEFAULT 'search',      -- order（作者从自己订单选）| search
  order_verified INTEGER NOT NULL DEFAULT 0,          -- 服务端重算，前端不可指定
  verified_at    INTEGER,
  position       INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_cpproducts_post ON community_post_products(post_id);
CREATE INDEX IF NOT EXISTS idx_cpproducts_handle ON community_post_products(handle, relation);

-- 审核/运营操作流水（4B 专属；API 防滥用审计仍走 public_api_audit）
CREATE TABLE IF NOT EXISTS community_moderation_audit (
  id          TEXT PRIMARY KEY,                       -- cma_{rand}
  entity_type TEXT NOT NULL,                          -- community_post | community_post_image | community_post_product
  entity_id   TEXT NOT NULL,
  action      TEXT NOT NULL,                          -- submit | approve | reject | request_changes | unpublish | delete | feature | unfeature
  actor       TEXT NOT NULL,                          -- VPS Admin 操作员 / 系统（submit）
  note        TEXT,                                   -- 原因/修改建议（同步写回 posts.rejection_note）
  created_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cma_entity ON community_moderation_audit(entity_type, entity_id, created_at);
