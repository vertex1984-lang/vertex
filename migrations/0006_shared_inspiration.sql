-- 4C 步骤 a（方案 8.2/8.3/8.4；lead 裁决 2026-12-27，见 docs/social-4c-design.md）。
-- 原则：不改 0005（增量 ADD COLUMN + 新表）；comments 复用 0004 的 drop_theme 目标类型。
-- Shared Inspiration = community_posts post_type='shared_inspiration'（复用审核/图片/评论整套机制）。

ALTER TABLE community_posts ADD COLUMN source_url TEXT;   -- shared：原始来源 URL（必填，接口校验）
ALTER TABLE community_posts ADD COLUMN source_name TEXT;  -- shared：作者/来源名称（必填）
ALTER TABLE community_posts ADD COLUMN like_count INTEGER NOT NULL DEFAULT 0; -- Most Loved 排序口径（可后台重算）

ALTER TABLE community_post_products ADD COLUMN note TEXT; -- shared：可选说明（为什么适合下一 Drop）

-- 结构化主题建议（方案 8.5C）：每账号每主题一条主建议、截止前可改；回复复用 comments(drop_theme)
CREATE TABLE IF NOT EXISTS drop_theme_suggestions (
  id             TEXT PRIMARY KEY,                 -- sug_{rand}
  drop_id        TEXT NOT NULL,                    -- 主题范围（next-01…）
  customer_id    TEXT NOT NULL,
  body           TEXT NOT NULL,                    -- 纯文本 1..500
  tags           TEXT NOT NULL DEFAULT '[]',       -- JSON：{productType,room,color,material,size}（各可选）
  inspire_r2_key TEXT,                             -- 可选关联一张灵感图（4B 受控读口径）
  wishlist_handle TEXT,                            -- 可选关联心愿商品（格式校验）
  status         TEXT NOT NULL DEFAULT 'pending',  -- pending|approved|rejected|deleted（同 4B 审核语义）
  ops_status     TEXT,                             -- under_consideration | selected | NULL（运营策划状态）
  ops_note       TEXT,                             -- 采用记录/使用位置
  request_id     TEXT NOT NULL,                    -- 幂等
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  moderated_at   INTEGER,
  moderated_by   TEXT,
  UNIQUE(drop_id, customer_id)                     -- 每账号每主题一条主建议（方案 8.5C）
);

CREATE INDEX IF NOT EXISTS idx_suggestions_drop ON drop_theme_suggestions(drop_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_suggestions_author ON drop_theme_suggestions(customer_id, drop_id);

-- 内容 Like（方案 8.4）：按用户+目标唯一、幂等；与商品 wanted 完全分离
CREATE TABLE IF NOT EXISTS community_likes (
  id          TEXT PRIMARY KEY,                    -- like_{rand}
  target_type TEXT NOT NULL,                       -- community_post | drop_theme_suggestion
  target_id   TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE(target_type, target_id, customer_id)
);

CREATE INDEX IF NOT EXISTS idx_clikes_target ON community_likes(target_type, target_id);

-- 内容举报（Real Homes / Shared Inspiration / 建议；评论举报仍走 0004 comment_reports）
CREATE TABLE IF NOT EXISTS community_reports (
  id                   TEXT PRIMARY KEY,           -- crep_{rand}
  target_type          TEXT NOT NULL,              -- community_post | drop_theme_suggestion
  target_id            TEXT NOT NULL,
  reporter_customer_id TEXT NOT NULL,              -- 登录举报（游客不可举报）
  reason               TEXT NOT NULL,              -- 纯文本 1..300
  status               TEXT NOT NULL DEFAULT 'open', -- open | resolved | dismissed
  created_at           INTEGER NOT NULL,
  resolved_at          INTEGER,
  resolved_by          TEXT,
  resolution_note      TEXT
);

CREATE INDEX IF NOT EXISTS idx_creports_target ON community_reports(target_type, target_id, status);
CREATE INDEX IF NOT EXISTS idx_creports_open ON community_reports(status, created_at);
-- D-6：同一举报人对同一目标只举报一次
CREATE UNIQUE INDEX IF NOT EXISTS idx_creports_dedupe ON community_reports(reporter_customer_id, target_type, target_id);
