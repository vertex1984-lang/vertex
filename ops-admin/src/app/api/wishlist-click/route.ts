import { NextRequest } from 'next/server';
import crypto from 'crypto';
import { readDb, writeDb } from '@/lib/db';
import { WISHLIST_TOKEN } from '@/lib/env';
import { corsJson, corsPreflight } from '@/lib/cors';

/**
 * 游客收藏匿名点击计数（2026-11-29 漏斗方案 A，领导拍板）：
 * 未登录游客每次收藏点击上报 { productId }，服务端只记 productId + 时间——
 * **无邮箱、无任何个人信息**（隐私红线）。与留资台账（wishlistCaptures）聚合出
 * 「点击数 vs 留资数」转化漏斗，admin /wishlist 看板展示。
 * - 鉴权照 /api/wishlist 模式：middleware 放行（前缀 startsWith('/api/wishlist') 已覆盖本路径），
 *   接口内复用 x-wishlist-token 自保（不新增令牌——CORS 铁律）。
 * - 失败静默：前台 fire-and-forget，计数失败不影响收藏功能本身。
 * - 容量控制：超 50000 条裁最旧（纯计数数据，裁剪不影响漏斗结论的有效性）。
 */
function authorized(req: NextRequest): boolean {
  return (req.headers.get('x-wishlist-token') || '') === WISHLIST_TOKEN;
}

export async function OPTIONS() {
  return corsPreflight();
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return corsJson({ error: '未授权' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const productId = String(body?.productId || '').trim();
  if (!productId) return corsJson({ error: '缺少 productId' }, { status: 400 });
  const db = readDb();
  db.wishlistClicks.push({ productId, at: new Date().toISOString() });
  if (db.wishlistClicks.length > 50000) db.wishlistClicks = db.wishlistClicks.slice(-40000);
  writeDb(db);
  return corsJson({ ok: true });
}
