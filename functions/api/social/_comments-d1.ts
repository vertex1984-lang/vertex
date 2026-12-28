/**
 * 统一评论 D1 数据访问层（4A 任务6，方案 6.3）。
 *
 * 独立于店主的 _d1.ts（owner 范围不动），只服务 migrations/0004_unified_comments.sql
 * 的 comments / comment_reports 两张表。铁律：
 * - 公开接口只返回 approved 且未删除；
 * - 写入 status=pending（新评论审核后公开）；
 * - (customer_id, request_id) UNIQUE 幂等——重复提交返回既有记录，不报错；
 * - 单层回复：parent 必须存在、approved 且同 target；
 * - 作者软删除（status='deleted'），运营下架（status='removed'）由 VPS Admin 侧执行。
 */

import type { SocialEnv } from './_shared';

export type CommentStatus = 'pending' | 'approved' | 'rejected' | 'removed' | 'deleted';
export const COMMENT_TARGET_TYPES = ['scene', 'community_post', 'drop_theme', 'product_question'] as const;
export type CommentTargetType = (typeof COMMENT_TARGET_TYPES)[number];

export interface CommentRow {
  id: string;
  target_type: string;
  target_id: string;
  customer_id: string;
  parent_id: string | null;
  body: string;
  status: CommentStatus;
  request_id: string;
  created_at: number;
  updated_at: number;
  moderated_at?: number | null;
  moderated_by?: string | null;
}

/** 客户端可见形状：公开昵称占位（不公开邮箱或 Customer ID——方案 8.5E） */
export interface PublicComment {
  id: string;
  targetType: string;
  targetId: string;
  parentId: string | null;
  body: string;
  author: string;
  createdAt: number;
  isAuthorReply?: boolean;
}

export function isCommentTargetType(v: unknown): v is CommentTargetType {
  return typeof v === 'string' && (COMMENT_TARGET_TYPES as readonly string[]).includes(v);
}

/** 公开昵称：买家显示名用 "Member ####"（customerId 末 4 位数字段），绝不露邮箱/GID */
export function publicAuthor(customerId: string): string {
  const digits = customerId.replace(/\D/g, '');
  return `Member ${(digits.slice(-4) || '0000').padStart(4, '0')}`;
}

function toPublic(row: CommentRow, viewerCustomerId?: string): PublicComment {
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    parentId: row.parent_id,
    body: row.body,
    author: publicAuthor(row.customer_id),
    createdAt: row.created_at,
    isAuthorReply: Boolean(viewerCustomerId && row.customer_id === viewerCustomerId),
  };
}

/** 已发布评论分页（approved 且未删除；含 pending 之外的一律不可见——诚实计数） */
export async function listApprovedComments(
  db: D1Database,
  targetType: string,
  targetId: string,
  page: number,
  limit: number
): Promise<{ comments: PublicComment[]; total: number; hasMore: boolean }> {
  const offset = (page - 1) * limit;
  const listResult = await db
    .prepare(
      `SELECT id, target_type, target_id, customer_id, parent_id, body, status, created_at
       FROM comments
       WHERE target_type = ? AND target_id = ? AND status = 'approved'
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`
    )
    .bind(targetType, targetId, limit, offset)
    .all<CommentRow>();
  const countResult = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM comments WHERE target_type = ? AND target_id = ? AND status = 'approved'`
    )
    .bind(targetType, targetId)
    .first<{ n: number }>();
  const total = Number(countResult?.n ?? 0);
  return {
    comments: (listResult.results ?? []).map((r) => toPublic(r)),
    total,
    hasMore: offset + (listResult.results ?? []).length < total,
  };
}

/** 按作者+requestId 幂等查找（UNIQUE(customer_id, request_id) 语义的应用层前置查） */
export async function findOwnByRequestId(
  db: D1Database,
  customerId: string,
  requestId: string
): Promise<CommentRow | null> {
  return db
    .prepare(
      `SELECT id, target_type, target_id, customer_id, parent_id, body, status, request_id, created_at, updated_at
       FROM comments WHERE customer_id = ? AND request_id = ?`
    )
    .bind(customerId, requestId)
    .first<CommentRow>();
}

/** 4B 步骤 f1：作者在本目标下的 pending/rejected 评论（仅本人可见——方案 7.9 审核前可见口径） */
export async function listOwnModerableComments(
  db: D1Database,
  targetType: string,
  targetId: string,
  customerId: string
): Promise<CommentRow[]> {
  const result = await db
    .prepare(
      `SELECT id, target_type, target_id, customer_id, parent_id, body, status, request_id, created_at, updated_at
       FROM comments
       WHERE target_type = ? AND target_id = ? AND customer_id = ? AND status IN ('pending', 'rejected')
       ORDER BY created_at DESC`
    )
    .bind(targetType, targetId, customerId)
    .all<CommentRow>();
  return result.results ?? [];
}

/** 插入 pending 评论（正文与长度校验在调用方；单层回复的父评论校验也在调用方） */
export async function insertPendingComment(
  db: D1Database,
  row: {
    id: string;
    targetType: CommentTargetType;
    targetId: string;
    customerId: string;
    parentId: string | null;
    body: string;
    requestId: string;
    now: number;
  }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO comments
         (id, target_type, target_id, customer_id, parent_id, body, status, request_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
    )
    .bind(row.id, row.targetType, row.targetId, row.customerId, row.parentId, row.body, row.requestId, row.now, row.now)
    .run();
}

/** 按 id 取单条（作者删除/举报校验用） */
export async function getCommentById(db: D1Database, id: string): Promise<CommentRow | null> {
  return db
    .prepare(
      `SELECT id, target_type, target_id, customer_id, parent_id, body, status, request_id, created_at, updated_at
       FROM comments WHERE id = ?`
    )
    .bind(id)
    .first<CommentRow>();
}

/** 作者软删除（仅本人；跨账号零权限；A-5 已 deleted → changes 0 → 404） */
export async function softDeleteOwnComment(
  db: D1Database,
  id: string,
  customerId: string,
  now: number
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE comments SET status = 'deleted', updated_at = ? WHERE id = ? AND customer_id = ? AND status != 'deleted'`
    )
    .bind(now, id, customerId)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/** 记录举报（登录举报；游客不可举报——调用方保证） */
export async function insertCommentReport(
  db: D1Database,
  row: { id: string; commentId: string; reporterCustomerId: string; reason: string; now: number }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO comment_reports (id, comment_id, reporter_customer_id, reason, status, created_at)
       VALUES (?, ?, ?, ?, 'open', ?)`
    )
    .bind(row.id, row.commentId, row.reporterCustomerId, row.reason, row.now)
    .run();
}

/** 审核辅助（VPS Admin 侧经管理密钥调用；4A 本地只提供数据函数，管理界面归 owner） */
export async function moderateComment(
  db: D1Database,
  id: string,
  status: Extract<CommentStatus, 'approved' | 'rejected' | 'removed' | 'deleted'>,
  moderatedBy: string,
  now: number
): Promise<boolean> {
  const result = await db
    .prepare(`UPDATE comments SET status = ?, moderated_at = ?, moderated_by = ?, updated_at = ? WHERE id = ?`)
    .bind(status, now, moderatedBy, now, id)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/** 审核语句（可 batch 与 public_api_audit 审计写入同事务批执行——/api/admin/comments/moderate 用） */
export function moderateCommentStatement(
  db: D1Database,
  id: string,
  status: Extract<CommentStatus, 'approved' | 'rejected' | 'removed' | 'deleted'>,
  moderatedBy: string,
  now: number
): D1PreparedStatement {
  return db
    .prepare(`UPDATE comments SET status = ?, moderated_at = ?, moderated_by = ?, updated_at = ? WHERE id = ?`)
    .bind(status, now, moderatedBy, now, id);
}

/** 管理端按状态/目标筛选列表（/api/admin/comments GET；pending 优先，其余按时间倒序） */
export async function listCommentsForAdmin(
  db: D1Database,
  filters: { status?: string; targetType?: string; targetId?: string }
): Promise<CommentRow[]> {
  const clauses: string[] = ["status != 'deleted'"];
  const args: unknown[] = [];
  if (filters.status) { clauses.push('status = ?'); args.push(filters.status); }
  if (filters.targetType) { clauses.push('target_type = ?'); args.push(filters.targetType); }
  if (filters.targetId) { clauses.push('target_id = ?'); args.push(filters.targetId); }
  const result = await db
    .prepare(
      `SELECT id, target_type, target_id, customer_id, parent_id, body, status, request_id, created_at, updated_at, moderated_at, moderated_by
       FROM comments WHERE ${clauses.join(' AND ')}
       ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 5000`
    )
    .bind(...args)
    .all<CommentRow>();
  return result.results ?? [];
}

/** 环境缺 D1 的统一降级（友好提示非 5xx，与 SOCIAL_KV 未绑定口径一致） */
export function d1Missing(): Response {
  return new Response(
    JSON.stringify({ ok: false, error: 'Comments are temporarily unavailable. Please try again later.' }),
    { status: 503, headers: { 'Content-Type': 'application/json' } }
  );
}

/** 类型收紧用（SocialEnv.SOCIAL_D1 可选） */
export function requireD1(env: SocialEnv): D1Database | null {
  return env.SOCIAL_D1 ?? null;
}
