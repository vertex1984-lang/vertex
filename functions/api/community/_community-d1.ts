/**
 * Community Real Homes D1 数据访问层（4B 步骤 a，方案 7.7；lead 裁决 2026-12-26）。
 *
 * 独立于店主的 _d1.ts（owner 范围不动），只服务 migrations/0005_community_posts.sql 的
 * community_posts / community_post_images / community_post_products / community_moderation_audit
 * 四张表；评论走 4A 的 _comments-d1.ts（target_type='community_post'）。铁律：
 * - 公开接口只返回 status='approved'（页面上显示 Published——lead 裁决口径）；
 * - 写入 status='pending'（全量必审）；
 * - (customer_id, request_id) UNIQUE 幂等——重复提交返回既有记录，不报错；
 * - 作者编辑/软删除（status='deleted'）只动自己的帖子（WHERE 带 customer_id）；
 * - verified_purchase / order_verified 一律服务端重算，本层不接收前端传入；
 * - 审核操作经 community_moderation_audit 流水 + public_api_audit（调用方批量写）。
 */

import type { SocialEnv } from '../social/_shared';
import { publicAuthor } from '../social/_comments-d1';

export type CommunityPostStatus =
  | 'draft'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'unpublished'
  | 'deleted';
export const COMMUNITY_POST_STATUSES: readonly CommunityPostStatus[] = [
  'draft',
  'pending',
  'approved',
  'rejected',
  'unpublished',
  'deleted',
];
/** 库内 approved = 页面显示 Published（lead 裁决 2026-12-26） */
export const STATUS_DISPLAY: Record<CommunityPostStatus, string> = {
  draft: 'Draft',
  pending: 'Pending review',
  approved: 'Published',
  rejected: 'Rejected',
  unpublished: 'Unpublished',
  deleted: 'Deleted',
};

export interface CommunityPostRow {
  id: string;
  customer_id: string;
  post_type: string;
  body: string;
  room_type: string;
  style_tags: string;
  color_tags: string;
  drop_id: string | null;
  source_url: string | null;
  source_name: string | null;
  status: CommunityPostStatus;
  consent_original: number;
  consent_display: number;
  verified_purchase: number;
  featured: number;
  featured_order: number | null;
  comment_count: number;
  like_count: number;
  rejection_note: string | null;
  request_id: string;
  created_at: number;
  updated_at: number;
  published_at: number | null;
  moderated_at: number | null;
  moderated_by: string | null;
}

export interface CommunityPostImageRow {
  id: string;
  post_id: string;
  r2_key: string;
  position: number;
  width: number | null;
  height: number | null;
  mime: string | null;
  alt: string | null;
  status: 'pending' | 'approved' | 'removed';
  created_at: number;
}

export interface CommunityPostProductRow {
  id: string;
  post_id: string;
  handle: string;
  relation: 'exact' | 'similar';
  source: 'order' | 'search';
  order_verified: number;
  verified_at: number | null;
  position: number;
}

/** 公开形状（列表/详情；作者显示名同 4A "Member ####" 口径） */
export interface PublicCommunityPost {
  id: string;
  postType: string;
  body: string;
  roomType: string;
  styleTags: string[];
  colorTags: string[];
  dropId: string | null;
  verifiedPurchase: boolean;
  sourceUrl: string | null;
  sourceName: string | null;
  featured: boolean;
  likeCount: number;
  commentCount: number;
  author: string;
  publishedAt: number;
  images: Array<{ id: string; url: string; width: number | null; height: number | null; alt: string | null }>;
  products: Array<{ handle: string; relation: 'exact' | 'similar'; verified: boolean }>;
}

/** 图片公开 URL：受控读路由（校验帖子状态后返回对象），不做直连桶 URL */
export function communityImageUrl(key: string): string {
  return `/api/community/images/${encodeURIComponent(key)}`;
}

function parseTags(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

function toPublicPost(
  row: CommunityPostRow,
  images: CommunityPostImageRow[],
  products: CommunityPostProductRow[]
): PublicCommunityPost {
  return {
    id: row.id,
    postType: row.post_type,
    body: row.body,
    roomType: row.room_type,
    styleTags: parseTags(row.style_tags),
    colorTags: parseTags(row.color_tags),
    dropId: row.drop_id,
    verifiedPurchase: row.post_type !== 'shared_inspiration' && row.verified_purchase === 1,
    sourceUrl: row.source_url ?? null,
    sourceName: row.source_name ?? null,
    featured: row.featured === 1,
    likeCount: Number(row.like_count ?? 0),
    commentCount: Number(row.comment_count ?? 0),
    author: publicAuthor(row.customer_id),
    publishedAt: row.published_at ?? row.created_at,
    images: images
      .filter((i) => i.status === 'approved')
      .map((i) => ({
        id: i.id,
        url: communityImageUrl(i.r2_key),
        width: i.width,
        height: i.height,
        alt: i.alt,
      })),
    products: products.map((p) => ({
      handle: p.handle,
      relation: p.relation,
      verified: p.order_verified === 1,
    })),
  };
}

export function isCommunityPostStatus(v: unknown): v is CommunityPostStatus {
  return typeof v === 'string' && (COMMUNITY_POST_STATUSES as readonly string[]).includes(v);
}

/** 环境缺 D1 的统一降级（与 4A d1Missing 同口径） */
export function communityD1Missing(): Response {
  return new Response(
    JSON.stringify({ ok: false, error: 'Community is temporarily unavailable. Please try again later.', retryable: true }),
    { status: 503, headers: { 'Content-Type': 'application/json' } }
  );
}

// ── 4C 步骤 a：Like（幂等）与 like_count 冗余 ────────────────────────────────

/** 点赞语句（INSERT OR IGNORE：UNIQUE 用户+目标幂等，changes=0 = 重复；S-3 与 recount 同批） */
export function addLikeStatement(
  db: D1Database,
  opts: { id: string; targetType: string; targetId: string; customerId: string; now: number }
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT OR IGNORE INTO community_likes (id, target_type, target_id, customer_id, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(opts.id, opts.targetType, opts.targetId, opts.customerId, opts.now);
}

/** 取消点赞语句（changes=0 = 本来就没有） */
export function removeLikeStatement(
  db: D1Database,
  targetType: string,
  targetId: string,
  customerId: string
): D1PreparedStatement {
  return db
    .prepare(`DELETE FROM community_likes WHERE target_type = ? AND target_id = ? AND customer_id = ?`)
    .bind(targetType, targetId, customerId);
}

/** 全量重算所有 community_posts 的 like_count（admin 重算接口用；lead 裁决 4） */
export function recountAllLikesStatement(db: D1Database): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE community_posts SET like_count =
         (SELECT COUNT(*) FROM community_likes WHERE target_type = 'community_post' AND target_id = community_posts.id)`
    )
    .bind();
}

export async function hasLiked(
  db: D1Database,
  targetType: string,
  targetId: string,
  customerId: string
): Promise<boolean> {
  const row = await db
    .prepare(`SELECT id FROM community_likes WHERE target_type = ? AND target_id = ? AND customer_id = ?`)
    .bind(targetType, targetId, customerId)
    .first();
  return Boolean(row);
}

/** like_count 冗余重算（目标=community_post）；后台重算接口复用同一语句（lead 裁决 4） */
export function recountLikesStatement(db: D1Database, postId: string): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE community_posts SET like_count =
         (SELECT COUNT(*) FROM community_likes WHERE target_type = 'community_post' AND target_id = ?)
       WHERE id = ?`
    )
    .bind(postId, postId);
}

// ── 4C 步骤 a：结构化主题建议（方案 8.5C/D） ────────────────────────────────

export type SuggestionStatus = 'pending' | 'approved' | 'rejected' | 'deleted';

export interface SuggestionRow {
  id: string;
  drop_id: string;
  customer_id: string;
  body: string;
  tags: string;
  inspire_r2_key: string | null;
  wishlist_handle: string | null;
  status: SuggestionStatus;
  ops_status: string | null;
  ops_note: string | null;
  request_id: string;
  created_at: number;
  updated_at: number;
  moderated_at: number | null;
  moderated_by: string | null;
}

export interface SuggestionTagSet {
  productType?: string;
  room?: string;
  color?: string;
  material?: string;
  size?: string;
}

/** 新建/更新主建议（UNIQUE(drop_id, customer_id) 幂等：先查后插，冲突返回既有记录由调用方处理） */
export async function findOwnSuggestion(
  db: D1Database,
  dropId: string,
  customerId: string
): Promise<SuggestionRow | null> {
  // 4C S-4 顺带：deleted 建议不算"已提交"——作者被删后可重新提交
  return db
    .prepare(`SELECT * FROM drop_theme_suggestions WHERE drop_id = ? AND customer_id = ? AND status != 'deleted'`)
    .bind(dropId, customerId)
    .first<SuggestionRow>();
}

export async function insertPendingSuggestion(
  db: D1Database,
  row: {
    id: string;
    dropId: string;
    customerId: string;
    body: string;
    tags: SuggestionTagSet;
    inspireR2Key: string | null;
    wishlistHandle: string | null;
    requestId: string;
    now: number;
  }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO drop_theme_suggestions
         (id, drop_id, customer_id, body, tags, inspire_r2_key, wishlist_handle, status, request_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
    )
    .bind(
      row.id,
      row.dropId,
      row.customerId,
      row.body,
      JSON.stringify(row.tags),
      row.inspireR2Key,
      row.wishlistHandle,
      row.requestId,
      row.now,
      row.now
    )
    .run();
}

/** 截止前编辑（仅本人；复测裁决：pending 态也必须可改——改完仍是 pending 审核计时重来；
    deleted 不可改） */
/** 截止前编辑（仅本人；lead 裁决：pending 态也必须可改——改完仍是 pending 审核计时重来；
    deleted 不可改。N-1：tags 未传时保留原值，PATCH 只改传入的字段） */
export async function updateOwnSuggestion(
  db: D1Database,
  opts: { id: string; customerId: string; body: string; tags?: SuggestionTagSet; now: number }
): Promise<boolean> {
  // N-1：读原 tags，未传新 tags 时保留
  const existing = await db
    .prepare(`SELECT tags FROM drop_theme_suggestions WHERE id = ? AND customer_id = ?`)
    .bind(opts.id, opts.customerId)
    .first<{ tags: string }>();
  const tagsJson = opts.tags !== undefined ? JSON.stringify(opts.tags) : existing?.tags ?? '[]';
  const result = await db
    .prepare(
      `UPDATE drop_theme_suggestions SET body = ?, tags = ?, status = 'pending', updated_at = ?
       WHERE id = ? AND customer_id = ? AND status != 'deleted'`
    )
    .bind(opts.body, tagsJson, opts.now, opts.id, opts.customerId)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

export async function getSuggestionById(db: D1Database, id: string): Promise<SuggestionRow | null> {
  return db.prepare(`SELECT * FROM drop_theme_suggestions WHERE id = ?`).bind(id).first<SuggestionRow>();
}

/** 已审核通过的建议列表（/next-drop 建议区；pending 不公开）；分页 + 总数（4C e2 方案 8.7 分页） */
export async function listApprovedSuggestions(
  db: D1Database,
  dropId: string,
  limit: number,
  offset = 0
): Promise<{ suggestions: SuggestionRow[]; total: number; hasMore: boolean }> {
  const listResult = await db
    .prepare(
      `SELECT * FROM drop_theme_suggestions WHERE drop_id = ? AND status = 'approved'
       ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`
    )
    .bind(dropId)
    .all<SuggestionRow>();
  const rows = listResult.results ?? [];
  const countResult = await db
    .prepare(`SELECT COUNT(*) AS n FROM drop_theme_suggestions WHERE drop_id = ? AND status = 'approved'`)
    .bind(dropId)
    .first<{ n: number }>();
  const total = Number(countResult?.n ?? 0);
  return { suggestions: rows, total, hasMore: offset + rows.length < total };
}

/** 精选建议（运营 ops_status='selected' 且 approved——8.5B 主页模块取 1–2 条用） */
export async function listFeaturedSuggestions(
  db: D1Database,
  dropId: string,
  limit: number
): Promise<SuggestionRow[]> {
  const result = await db
    .prepare(
      `SELECT * FROM drop_theme_suggestions
       WHERE drop_id = ? AND status = 'approved' AND ops_status = 'selected'
       ORDER BY updated_at DESC LIMIT ${limit}`
    )
    .bind(dropId)
    .all<SuggestionRow>();
  return result.results ?? [];
}

/** 主题计数（8.5B：主页模块只显示建议数 + 回复数；两者分开统计） */
export async function themeCounts(
  db: D1Database,
  dropId: string
): Promise<{ suggestionCount: number; replyCount: number }> {
  const s = await db
    .prepare(`SELECT COUNT(*) AS n FROM drop_theme_suggestions WHERE drop_id = ? AND status = 'approved'`)
    .bind(dropId)
    .first<{ n: number }>();
  // 回复 = comments(drop_theme) 挂在该主题 approved 建议下的 approved 评论
  const r = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM comments
       WHERE target_type = 'drop_theme' AND status = 'approved'
         AND target_id IN (SELECT id FROM drop_theme_suggestions WHERE drop_id = ? AND status = 'approved')`
    )
    .bind(dropId)
    .first<{ n: number }>();
  return { suggestionCount: Number(s?.n ?? 0), replyCount: Number(r?.n ?? 0) };
}

/** 管理端列表：pending 优先；ops 状态/标签筛选由调用方在行上再筛（行数 ≤200） */
export async function listSuggestionsForAdmin(
  db: D1Database,
  filters: { dropId?: string; status?: string }
): Promise<SuggestionRow[]> {
  const clauses: string[] = [];
  const args: unknown[] = [];
  if (filters.dropId) { clauses.push('drop_id = ?'); args.push(filters.dropId); }
  if (filters.status) { clauses.push('status = ?'); args.push(filters.status); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const result = await db
    .prepare(
      `SELECT * FROM drop_theme_suggestions ${where}
       ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 500`
    )
    .bind(...args)
    .all<SuggestionRow>();
  return result.results ?? [];
}

/** 审核（approved 才进公开建议区/可被回复；deleted 后不可再审——复测 4 同口径） */
export function moderateSuggestionStatement(
  db: D1Database,
  id: string,
  status: Extract<SuggestionStatus, 'approved' | 'rejected' | 'deleted'>,
  moderatedBy: string,
  now: number
): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE drop_theme_suggestions SET status = ?, moderated_at = ?, moderated_by = ?, updated_at = ?
       WHERE id = ? AND status != 'deleted'`
    )
    .bind(status, now, moderatedBy, now, id);
}

/** 运营策划状态（Under consideration / Selected）；仅 approved 建议可标 */
export function setSuggestionOpsStatusStatement(
  db: D1Database,
  id: string,
  opsStatus: 'under_consideration' | 'selected' | null,
  opsNote: string | null,
  now: number
): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE drop_theme_suggestions SET ops_status = ?, ops_note = ?, updated_at = ?
       WHERE id = ? AND status = 'approved'`
    )
    .bind(opsStatus, opsNote, now, id);
}

// ── 4C 步骤 g：内容举报（Real Homes / Shared Inspiration / 建议；评论举报走 0004） ──

export interface CommunityReportRow {
  id: string;
  target_type: string;
  target_id: string;
  reporter_customer_id: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: number;
  resolved_at: number | null;
  resolved_by: string | null;
  resolution_note: string | null;
}

/** 记录内容举报（登录举报；只可举报 approved 内容——校验在调用方） */
export async function insertCommunityReport(
  db: D1Database,
  row: { id: string; targetType: string; targetId: string; reporterCustomerId: string; reason: string; now: number }
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO community_reports (id, target_type, target_id, reporter_customer_id, reason, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'open', ?)`
    )
    .bind(row.id, row.targetType, row.targetId, row.reporterCustomerId, row.reason, row.now)
    .run();
}

/** 管理端举报列表（open 优先） */
export async function listReportsForAdmin(
  db: D1Database,
  filters: { status?: string }
): Promise<CommunityReportRow[]> {
  const validStatuses = ['open', 'resolved', 'dismissed'];
  const where = filters.status && validStatuses.includes(filters.status)
    ? `WHERE status = '${filters.status}'`
    : '';
  const result = await db
    .prepare(
      `SELECT * FROM community_reports ${where}
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, created_at DESC LIMIT 1000`
    )
    .bind()
    .all<CommunityReportRow>();
  return result.results ?? [];
}

/** 举报处置语句（resolve/dismiss + 处置人/备注） */
export function resolveCommunityReportStatement(
  db: D1Database,
  id: string,
  status: 'resolved' | 'dismissed',
  resolvedBy: string,
  note: string | null,
  now: number
): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE community_reports SET status = ?, resolved_at = ?, resolved_by = ?, resolution_note = ?
       WHERE id = ? AND status = 'open'`
    )
    .bind(status, now, resolvedBy, note, id);
}

export function requireCommunityD1(env: SocialEnv): D1Database | null {
  return env.SOCIAL_D1 ?? null;
}

// ── 读：公开列表 ─────────────────────────────────────────────────────────────

export interface ListPostsFilters {
  postType?: string;
  roomType?: string;
  styleTag?: string;
  colorTag?: string;
  handle?: string;
  dropId?: string;
  sort?: 'latest' | 'loved' | 'verified';
  page: number;
  limit: number;
}

/** 公开分页列表：只返回 approved；图片/商品按 post 批量取（Mock/真实 D1 同 SQL 口径） */
export async function listApprovedPosts(
  db: D1Database,
  filters: ListPostsFilters
): Promise<{ posts: PublicCommunityPost[]; total: number; hasMore: boolean }> {
  const clauses: string[] = ["status = 'approved'"];
  const args: unknown[] = [];
  if (filters.postType) { clauses.push('post_type = ?'); args.push(filters.postType); }
  if (filters.roomType) { clauses.push('room_type = ?'); args.push(filters.roomType); }
  if (filters.dropId) { clauses.push('drop_id = ?'); args.push(filters.dropId); }
  if (filters.styleTag) { clauses.push('style_tags LIKE ?'); args.push(`%"${filters.styleTag}"%`); }
  if (filters.colorTag) { clauses.push('color_tags LIKE ?'); args.push(`%"${filters.colorTag}"%`); }
  const where = clauses.join(' AND ');
  const offset = (filters.page - 1) * filters.limit;

  // handle 筛选经 community_post_products 反查（COLLATE NOCASE：运营/D1 种子数据大小写
  // 不一致时不静默空结果——4B 复测 PDP 空显示排查项）；绑定参数，避免内联拼接
  const handleClause = filters.handle ? ` AND id IN (SELECT post_id FROM community_post_products WHERE handle = ? COLLATE NOCASE)` : '';
  let sql = `SELECT * FROM community_posts WHERE ${where}${handleClause}`;
  const listArgs = filters.handle ? [...args, filters.handle] : args;
  const order =
    filters.sort === 'verified'
      ? 'verified_purchase DESC, published_at DESC'
      : filters.sort === 'loved'
        ? 'like_count DESC, published_at DESC' // 4C b：Most Loved = 真实点赞数（4B 评论数近似口径废弃）
        : 'featured DESC, published_at DESC';
  sql += ` ORDER BY ${order} LIMIT ${filters.limit} OFFSET ${offset}`;

  const listResult = await db.prepare(sql).bind(...listArgs).all<CommunityPostRow>();
  const rows = listResult.results ?? [];
  const countResult = await db
    .prepare(`SELECT COUNT(*) AS n FROM community_posts WHERE ${where}${handleClause}`)
    .bind(...listArgs)
    .first<{ n: number }>();
  const total = Number(countResult?.n ?? 0);
  const posts: PublicCommunityPost[] = [];
  for (const row of rows) {
    const images = await listImagesForPost(db, row.id);
    const products = await listProductsForPost(db, row.id);
    posts.push(toPublicPost(row, images, products));
  }
  return { posts, total, hasMore: offset + rows.length < total };
}

// ── 读：单帖（详情 / 作者视角 / 管理端） ─────────────────────────────────────

export async function getPostById(db: D1Database, id: string): Promise<CommunityPostRow | null> {
  return db.prepare(`SELECT * FROM community_posts WHERE id = ?`).bind(id).first<CommunityPostRow>();
}

export async function listImagesForPost(db: D1Database, postId: string): Promise<CommunityPostImageRow[]> {
  const result = await db
    .prepare(`SELECT * FROM community_post_images WHERE post_id = ? ORDER BY position ASC`)
    .bind(postId)
    .all<CommunityPostImageRow>();
  return result.results ?? [];
}

/** 按 r2_key 反查图片行（受控读路由用；idx_cpimages_status + key 前缀索引可服务） */
export async function getImageByKey(db: D1Database, r2Key: string): Promise<CommunityPostImageRow | null> {
  return db
    .prepare(`SELECT * FROM community_post_images WHERE r2_key = ? LIMIT 1`)
    .bind(r2Key)
    .first<CommunityPostImageRow>();
}

export async function listProductsForPost(db: D1Database, postId: string): Promise<CommunityPostProductRow[]> {
  const result = await db
    .prepare(`SELECT * FROM community_post_products WHERE post_id = ? ORDER BY position ASC`)
    .bind(postId)
    .all<CommunityPostProductRow>();
  return result.results ?? [];
}

/** 公开详情：仅 approved；非 approved 一律返回 null（调用方区分 404 / needLogin 语义） */
export async function getApprovedPostPublic(
  db: D1Database,
  id: string
): Promise<PublicCommunityPost | null> {
  const row = await getPostById(db, id);
  if (!row || row.status !== 'approved') return null;
  const images = await listImagesForPost(db, id);
  const products = await listProductsForPost(db, id);
  return toPublicPost(row, images, products);
}

// ── 写：发布 / 编辑 / 删除 ───────────────────────────────────────────────────

export async function findOwnPostByRequestId(
  db: D1Database,
  customerId: string,
  requestId: string
): Promise<CommunityPostRow | null> {
  return db
    .prepare(`SELECT * FROM community_posts WHERE customer_id = ? AND request_id = ?`)
    .bind(customerId, requestId)
    .first<CommunityPostRow>();
}

/** 插入 pending 帖 + 图片 + 商品关联（校验在调用方；本层不接收 verified 字段） */
export async function insertPendingPost(
  db: D1Database,
  row: {
    id: string;
    customerId: string;
    postType: string;
    body: string;
    roomType: string;
    styleTags: string[];
    colorTags: string[];
    dropId: string | null;
    sourceUrl: string | null;
    sourceName: string | null;
    requestId: string;
    images: Array<{ id: string; r2Key: string; position: number; width: number | null; height: number | null; mime: string; alt: string | null }>;
    products: Array<{ id: string; handle: string; relation: 'exact' | 'similar'; source: 'order' | 'search'; position: number }>;
    now: number;
  }
): Promise<void> {
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO community_posts
           (id, customer_id, post_type, body, room_type, style_tags, color_tags, drop_id, source_url, source_name, status,
            consent_original, consent_display, request_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1, 1, ?, ?, ?)`
      )
      .bind(
        row.id,
        row.customerId,
        row.postType,
        row.body,
        row.roomType,
        JSON.stringify(row.styleTags),
        JSON.stringify(row.colorTags),
        row.dropId,
        row.sourceUrl ?? null,
        row.sourceName ?? null,
        row.requestId,
        row.now,
        row.now
      ),
  ];
  for (const img of row.images) {
    statements.push(
      db
        .prepare(
          `INSERT INTO community_post_images (id, post_id, r2_key, position, width, height, mime, alt, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
        )
        .bind(img.id, row.id, img.r2Key, img.position, img.width, img.height, img.mime, img.alt, row.now)
    );
  }
  for (const p of row.products) {
    statements.push(
      db
        .prepare(
          `INSERT INTO community_post_products (id, post_id, handle, relation, source, order_verified, position)
           VALUES (?, ?, ?, ?, ?, 0, ?)`
        )
        .bind(p.id, row.id, p.handle, p.relation, p.source, p.position)
    );
  }
  statements.push(
    db
      .prepare(
        `INSERT INTO community_moderation_audit (id, entity_type, entity_id, action, actor, note, created_at)
         VALUES (?, 'community_post', ?, 'submit', 'author', NULL, ?)`
      )
      // 3 个占位符 ↔ 3 个绑定值（B1 修复：此前多绑 3 个，真实 SQLite 报 column index out of range）
      .bind(`cma_${crypto.randomUUID()}`, row.id, row.now)
  );
  // 同批执行（与 4A moderate 批量口径一致；任一失败整体回滚语义由 D1 batch 保证）
  await db.batch(statements);
}

/** 作者编辑（仅本人、仅可编辑态）；重投一律回 pending；不接收 verified 字段 */
export async function updateOwnPost(
  db: D1Database,
  opts: {
    id: string;
    customerId: string;
    body?: string;
    roomType?: string;
    styleTags?: string[];
    colorTags?: string[];
    now: number;
  }
): Promise<boolean> {
  const sets: string[] = ["status = 'pending'", 'updated_at = ?'];
  const args: unknown[] = [opts.now];
  if (opts.body !== undefined) { sets.push('body = ?'); args.push(opts.body); }
  if (opts.roomType !== undefined) { sets.push('room_type = ?'); args.push(opts.roomType); }
  if (opts.styleTags !== undefined) { sets.push('style_tags = ?'); args.push(JSON.stringify(opts.styleTags)); }
  if (opts.colorTags !== undefined) { sets.push('color_tags = ?'); args.push(JSON.stringify(opts.colorTags)); }
  args.push(opts.id, opts.customerId);
  const result = await db
    .prepare(
      `UPDATE community_posts SET ${sets.join(', ')}
       WHERE id = ? AND customer_id = ? AND status IN ('draft', 'rejected', 'unpublished')`
    )
    .bind(...args)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/** 作者软删除（仅本人；跨账号零权限——WHERE 带 customer_id） */
export async function softDeleteOwnPost(
  db: D1Database,
  id: string,
  customerId: string,
  now: number
): Promise<boolean> {
  const result = await db
    .prepare(`UPDATE community_posts SET status = 'deleted', updated_at = ? WHERE id = ? AND customer_id = ?`)
    .bind(now, id, customerId)
    .run();
  return (result.meta?.changes ?? 0) > 0;
}

/** 单商品订单核验结果落库（4B 步骤 e；结果只来自服务端 Admin 订单重算） */
export function setProductOrderVerifiedStatement(
  db: D1Database,
  productId: string,
  verified: boolean,
  now: number
): D1PreparedStatement {
  return db
    .prepare(`UPDATE community_post_products SET order_verified = ?, verified_at = ? WHERE id = ?`)
    .bind(verified ? 1 : 0, verified ? now : null, productId);
}

/** 帖级 verified_purchase 冗余位（任一 exact 商品命中 = 1） */
/** 4C S-4：建议灵感图落 images 表（post_id = 建议 id；作者可见、approve 后公开） */
export function insertSuggestionImageStatement(
  db: D1Database,
  row: { id: string; suggestionId: string; r2Key: string; width: number | null; height: number | null; mime: string; now: number }
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO community_post_images (id, post_id, r2_key, position, width, height, mime, alt, status, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, NULL, 'pending', ?)`
    )
    .bind(row.id, row.suggestionId, row.r2Key, row.width, row.height, row.mime, row.now);
}

/** 帖级 verified_purchase 冗余位（任一 exact 商品命中 = 1） */
export function setPostVerifiedStatement(db: D1Database, postId: string, verified: boolean): D1PreparedStatement {
  return db
    .prepare(`UPDATE community_posts SET verified_purchase = ? WHERE id = ?`)
    .bind(verified ? 1 : 0, postId);
}

/** 4C 复测：建议灵感图只改 inspire_r2_key 对应的那一行（不按 post_id 整批） */
export function setSuggestionInspireImageStatusStatement(
  db: D1Database,
  suggestionId: string,
  r2Key: string | null,
  status: 'approved' | 'removed' | 'pending'
): D1PreparedStatement {
  if (!r2Key) {
    // 无灵感图 → 返回一个 no-op 语句（占位）
    return db.prepare(`SELECT 1 WHERE 0`);
  }
  return db
    .prepare(`UPDATE community_post_images SET status = ? WHERE post_id = ? AND r2_key = ?`)
    .bind(status, suggestionId, r2Key);
}

/** 4C 复测 N-6：建议重投时作废旧回复和旧图行（数量计数由调用方先查再写审计） */
export function discardSuggestionOldContentStatements(
  db: D1Database,
  suggestionId: string
): { statements: D1PreparedStatement[]; countReplies: () => D1PreparedStatement; countImages: () => D1PreparedStatement } {
  return {
    statements: [
      db.prepare(`DELETE FROM comments WHERE target_type = 'drop_theme' AND target_id = ?`).bind(suggestionId),
      db.prepare(`DELETE FROM community_post_images WHERE post_id = ?`).bind(suggestionId),
    ],
    countReplies: () => db.prepare(`SELECT COUNT(*) AS n FROM comments WHERE target_type = 'drop_theme' AND target_id = ?`).bind(suggestionId),
    countImages: () => db.prepare(`SELECT COUNT(*) AS n FROM community_post_images WHERE post_id = ?`).bind(suggestionId),
  };
}

// ── 审核（admin；moderate 语句可批量 + public_api_audit 同批） ────────────────

export type CommunityModerateAction = 'approve' | 'reject' | 'request_changes' | 'unpublish' | 'delete';

const ACTION_TO_STATUS: Record<CommunityModerateAction, CommunityPostStatus> = {
  approve: 'approved',
  reject: 'rejected',
  request_changes: 'rejected',
  unpublish: 'unpublished',
  delete: 'deleted',
};

/** 单帖审核（approve 时写 published_at；request_changes 需带 note 写回 rejection_note；
    已 deleted 的帖不可再审核——顺手项 6，WHERE 带状态守卫） */
export function moderatePostStatement(
  db: D1Database,
  id: string,
  action: CommunityModerateAction,
  moderatedBy: string,
  note: string | null,
  now: number
): D1PreparedStatement {
  const status = ACTION_TO_STATUS[action];
  return db
    .prepare(
      `UPDATE community_posts SET status = ?, rejection_note = ?, moderated_at = ?, moderated_by = ?, updated_at = ?,
       published_at = CASE WHEN ? = 'approve' THEN ? ELSE published_at END
       WHERE id = ? AND status != 'deleted'`
    )
    .bind(status, note, now, moderatedBy, now, action, now, id);
}

/** 审核流水语句（与 moderate 同批执行） */
export function moderationAuditStatement(
  db: D1Database,
  entityId: string,
  action: CommunityModerateAction | 'feature' | 'unfeature',
  actor: string,
  note: string | null,
  now: number,
  entityType = 'community_post'
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO community_moderation_audit (id, entity_type, entity_id, action, actor, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(`cma_${crypto.randomUUID()}`, entityType, entityId, action, actor, note, now);
}

/** Featured 设置语句（同批审计） */
export function setFeaturedStatement(
  db: D1Database,
  id: string,
  featured: boolean,
  featuredOrder: number | null,
  now: number
): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE community_posts SET featured = ?, featured_order = ?, updated_at = ?
       WHERE id = ? AND status = 'approved'`
    )
    .bind(featured ? 1 : 0, featuredOrder, now, id);
}

/** 图片状态随帖同步语句（approve → approved；unpublish/delete → removed；拒绝保持 pending 供重投） */
export function setImageStatusForPostStatement(
  db: D1Database,
  postId: string,
  status: 'approved' | 'removed' | 'pending'
): D1PreparedStatement {
  return db
    .prepare(`UPDATE community_post_images SET status = ? WHERE post_id = ?`)
    .bind(status, postId);
}

// ── 管理端列表（pending 优先；deleted 默认隐藏，同 4A 口径） ──────────────────

export async function listPostsForAdmin(
  db: D1Database,
  filters: { status?: string; dropId?: string }
): Promise<CommunityPostRow[]> {
  const clauses: string[] = ["status != 'deleted'"];
  const args: unknown[] = [];
  if (filters.status) { clauses.push('status = ?'); args.push(filters.status); }
  if (filters.dropId) { clauses.push('drop_id = ?'); args.push(filters.dropId); }
  const result = await db
    .prepare(
      `SELECT * FROM community_posts WHERE ${clauses.join(' AND ')}
       ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 5000`
    )
    .bind(...args)
    .all<CommunityPostRow>();
  return result.results ?? [];
}

// ── 评论计数冗余字段（comment_count 与 0004 comments 表一致性；增删审路径调用） ──

export function recountCommentsStatement(db: D1Database, postId: string): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE community_posts SET comment_count =
         (SELECT COUNT(*) FROM comments WHERE target_type = 'community_post' AND target_id = ? AND status = 'approved')
       WHERE id = ?`
    )
    .bind(postId, postId);
}
