-- 统一评论服务（社交四期 4A，方案 6.3）。
-- 目标：把两套旧 KV 场景评论（/api/social/comments 直接公开 + /api/social/comment pending 无闭环）
-- 收敛为一套 D1 评论服务。历史评论先备份、经审核后再迁移为公开内容（不自动公开）。
-- 目标类型预留（方案 6.3）：scene | community_post | drop_theme | product_question（后续独立评审）。
-- 权限/安全口径：公开接口只返回 approved；单层回复；作者软删除自己的评论；
-- 运营通过/拒绝/下架/删除走 VPS Admin（owner 范围）+ public_api_audit 审计。
-- 纯文本，不支持 HTML；评论数只统计 approved 且未删除。

CREATE TABLE IF NOT EXISTS comments (
  id            TEXT PRIMARY KEY,                 -- comment_{rand}
  target_type   TEXT NOT NULL,                    -- scene | community_post | drop_theme | product_question
  target_id     TEXT NOT NULL,                    -- scene slug / post id / ...
  customer_id   TEXT NOT NULL,                    -- verified Shopify Customer GID（作者）
  parent_id     TEXT,                             -- 单层回复：父评论 id（父必须 approved 且同 target）
  body          TEXT NOT NULL,                    -- 纯文本，1..500 字符（写入前校验）
  status        TEXT NOT NULL DEFAULT 'pending',  -- pending | approved | rejected | removed（运营下架）| deleted（作者软删）
  request_id    TEXT NOT NULL,                    -- 客户端幂等键（提交时生成，一次会话内唯一）
  created_at    INTEGER NOT NULL,                 -- epoch ms
  updated_at    INTEGER NOT NULL,
  moderated_at  INTEGER,                          -- 审核时间（通过/拒绝/下架时写）
  moderated_by  TEXT,                             -- 审核人（VPS Admin 操作员）
  UNIQUE(customer_id, request_id)                 -- 防重复提交：同账号同 request_id 仅一条
);

CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_type, target_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_author ON comments(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id);

-- 举报（方案 6.3：comment_reports 保存举报原因、状态和处置记录；处置审计复用 public_api_audit）
CREATE TABLE IF NOT EXISTS comment_reports (
  id                   TEXT PRIMARY KEY,          -- report_{rand}
  comment_id           TEXT NOT NULL,
  reporter_customer_id TEXT,                      -- 登录举报人（游客不可举报）
  reason               TEXT NOT NULL,             -- 纯文本，1..300 字符
  status               TEXT NOT NULL DEFAULT 'open', -- open | resolved | dismissed
  created_at           INTEGER NOT NULL,
  resolved_at          INTEGER,
  resolved_by          TEXT,
  resolution_note      TEXT
);

CREATE INDEX IF NOT EXISTS idx_reports_comment ON comment_reports(comment_id, status);
CREATE INDEX IF NOT EXISTS idx_reports_open ON comment_reports(status, created_at);
