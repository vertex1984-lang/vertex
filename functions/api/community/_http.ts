/**
 * Community Real Homes HTTP 层共用工具（4B 步骤 b，方案 7.8）。
 * 口径同 4A comment-thread：同源守卫 + 统一 Shopify 会话 + KV 限频 + D1 缺失 503。
 */

import { corsJson } from '../_cors';
import type { SocialEnv } from '../social/_shared';

/** R2 bucket 绑定（部署期 wrangler 配置，绑定名 COMMUNITY_BUCKET——lead 裁决函数代理上传） */
export interface R2BucketLike {
  put(key: string, value: ArrayBuffer | ReadableStream | string, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  head(key: string): Promise<{ size: number; httpEtag?: string } | null>;
  get(key: string): Promise<{ body: ReadableStream; size: number; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string | string[]): Promise<void>;
  /** 孤儿清理（管理端手动触发）用的前缀列举 */
  list(opts?: { prefix?: string; cursor?: string }): Promise<{ objects: Array<{ key: string }>; truncated?: boolean; cursor?: string }>;
}

export interface CommunityEnv extends SocialEnv {
  COMMUNITY_BUCKET?: R2BucketLike;
  COMMUNITY_UPLOAD_ENABLED?: string;
  /** 前端页面/图片读路由的总开关（与上传开关解耦——4B 验收可延后 9） */
  COMMUNITY_ENABLED?: string;
  /** 4C c：Shared Inspiration 提交开关（运行时） */
  SHARED_INSPIRATION_ENABLED?: string;
}

export function json(data: unknown, status = 200): Response {
  return corsJson(data, { status });
}

export function d1Error(): Response {
  return json({ ok: false, error: 'Community is temporarily unavailable. Please try again later.', retryable: true }, 503);
}

/** 上传链路总开关（服务端 env；关闭/未配置 → 503 retryable，公开读接口同样降级） */
export function uploadsEnabled(env: CommunityEnv): boolean {
  return env.COMMUNITY_UPLOAD_ENABLED === '1' && Boolean(env.COMMUNITY_BUCKET);
}

export function uploadsDisabled(): Response {
  return json({ ok: false, error: 'Uploads are not available yet. Please try again later.', retryable: true }, 503);
}

/** KV 限频（滑动窗口计数；SOCIAL_KV 未绑定时跳过——降级口径与 4A 一致） */
export async function rateLimited(env: CommunityEnv, key: string, windowMs: number, max: number): Promise<boolean> {
  if (!env.SOCIAL_KV) return false;
  const now = Date.now();
  const windowStart = now - windowMs;
  const raw = await env.SOCIAL_KV.get(`rl:${key}`).catch(() => null);
  const stamps: number[] = raw ? (JSON.parse(raw) as number[]).filter((t) => t > windowStart) : [];
  if (stamps.length >= max) return true;
  stamps.push(now);
  await env.SOCIAL_KV.put(`rl:${key}`, JSON.stringify(stamps), { expirationTtl: Math.ceil(windowMs / 1000) + 60 });
  return false;
}

// ── 上传会话（KV 承载归属与时效；图片行在发帖时才落 D1） ─────────────────────

export interface UploadSession {
  customerId: string;
  r2Key: string;
  width: number | null;
  height: number | null;
  mime: string;
  createdAt: number;
  consumed?: boolean;
}

const UPLOAD_TTL_SEC = 30 * 60;

export async function putUploadSession(env: CommunityEnv, session: UploadSession): Promise<void> {
  if (!env.SOCIAL_KV) return;
  await env.SOCIAL_KV.put(`cup:${session.r2Key}`, JSON.stringify(session), { expirationTtl: UPLOAD_TTL_SEC });
}

export async function getUploadSession(env: CommunityEnv, r2Key: string): Promise<UploadSession | null> {
  if (!env.SOCIAL_KV) return null;
  const raw = await env.SOCIAL_KV.get(`cup:${r2Key}`).catch(() => null);
  return raw ? (JSON.parse(raw) as UploadSession) : null;
}

export async function deleteUploadSession(env: CommunityEnv, r2Key: string): Promise<void> {
  if (!env.SOCIAL_KV) return;
  await env.SOCIAL_KV.delete(`cup:${r2Key}`);
}

// ── 输入校验 ─────────────────────────────────────────────────────────────────

export const BODY_MAX = 500;
export const IMAGE_MIN = 1;
export const IMAGE_MAX = 6;
export const ROOM_TYPES = ['Bedroom', 'Living Room', 'Bathroom', 'Dining', 'Entryway', 'Outdoor', ''] as const;
const HANDLE_RE = /^[a-z0-9-]{1,120}$/;

export function validateRoom(v: unknown): v is string {
  return typeof v === 'string' && (ROOM_TYPES as readonly string[]).includes(v);
}

export function validateTags(v: unknown): v is string[] {
  return (
    Array.isArray(v) &&
    v.length <= 6 &&
    v.every((t) => typeof t === 'string' && /^[a-z0-9-]{1,40}$/.test(t))
  );
}

/** D-5：建议标签只接受固定键名白名单（4C 验收） */
export const SUGGESTION_TAG_KEYS = ['productType', 'room', 'color', 'material', 'size'] as const;

export function validateSuggestionTags(v: unknown): v is Record<string, string> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const t = v as Record<string, unknown>;
  const keys = Object.keys(t);
  if (keys.length === 0 || keys.length > SUGGESTION_TAG_KEYS.length) return false;
  return keys.every((k) => (SUGGESTION_TAG_KEYS as readonly string[]).includes(k) && typeof t[k] === 'string' && /^[a-z0-9-]{1,40}$/.test(t[k] as string));
}

export function validateHandle(v: unknown): v is string {
  return typeof v === 'string' && HANDLE_RE.test(v);
}

export function validateDropId(v: unknown): v is string {
  return typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v);
}

/** 控制字符剔除（纯文本口径，同 4A comment-thread） */
export function cleanText(text: string): string {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}
