/**
 * GET/POST /api/community/posts —— Community Real Homes 公共接口（4B 步骤 b，方案 7.8）。
 *
 * - GET：公开只读 approved（库内 approved = 页面 Published）；支持 room/style/color/handle/
 *   drop/sort(latest|loved|verified) + Load more 分页；游客可读。
 * - POST：登录必发（统一 Shopify 会话）；requestId 幂等（UNIQUE(customer_id, request_id)）；
 *   全量 pending 必审；图片必须来自本人已完成的上传会话（KV 归属校验）；
 *   verified_purchase / order_verified 一律服务端重算（步骤 e），本接口不接收任何 verified 字段；
 *   限频 3/24h/账号。
 */
import { sameOriginGuard } from '../_cors';
import { resolveActorDetailed } from '../shopify-auth/_shopify-auth';
import {
  BODY_MAX,
  IMAGE_MAX,
  IMAGE_MIN,
  cleanText,
  deleteUploadSession,
  d1Error,
  getUploadSession,
  json,
  rateLimited,
  validateDropId,
  validateHandle,
  validateRoom,
  validateTags,
  type CommunityEnv,
} from './_http';
import { findOwnPostByRequestId, insertPendingPost, listApprovedPosts, listProductsForPost, requireCommunityD1 } from './_community-d1';
import { verificationStatements, verifyPostOrders } from './_verified';

const PAGE_LIMIT_MAX = 20;
const CREATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const CREATE_WINDOW_MAX = 3;

interface Env extends CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return d1Error();
  const url = new URL(request.url);
  const postType = url.searchParams.get('type') === 'shared_inspiration' ? 'shared_inspiration' : url.searchParams.get('type') === 'real_home' ? 'real_home' : undefined;
  // D-13：SHARED 关闭时 shared 帖在列表/搜索一律不可见
  const sharedEnabled = env.SHARED_INSPIRATION_ENABLED === '1';
  let effectivePostType = postType;
  if (!sharedEnabled) {
    if (postType === 'shared_inspiration') return json({ ok: true, posts: [], total: 0, hasMore: false, page: 1, limit: 10 });
    // 不传 type 时排除 shared（只出 real_home）
    effectivePostType = 'real_home';
  }
  const roomType = (url.searchParams.get('room') ?? '').trim();
  const styleTag = (url.searchParams.get('style') ?? '').trim();
  const colorTag = (url.searchParams.get('color') ?? '').trim();
  const handle = (url.searchParams.get('handle') ?? '').trim();
  const dropId = (url.searchParams.get('drop') ?? '').trim();
  const sortRaw = url.searchParams.get('sort') ?? 'latest';
  const sort = sortRaw === 'loved' || sortRaw === 'verified' ? sortRaw : 'latest';
  const page = Math.max(1, Math.min(100, Number(url.searchParams.get('page') ?? '1') || 1));
  const limit = Math.max(1, Math.min(PAGE_LIMIT_MAX, Number(url.searchParams.get('limit') ?? '10') || 10));
  try {
    const result = await listApprovedPosts(db, {
      postType: effectivePostType,
      roomType: roomType || undefined,
      styleTag: styleTag || undefined,
      colorTag: colorTag || undefined,
      handle: handle || undefined,
      dropId: dropId || undefined,
      sort,
      page,
      limit,
    });
    return json({ ok: true, sort, page, limit, ...result });
  } catch {
    return d1Error();
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const db = requireCommunityD1(env);
  if (!db) return d1Error();
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to share your space', needLogin: true }, 401);

  const body = (await request.json().catch(() => null)) as {
    requestId?: string;
    postType?: string;
    body?: string;
    roomType?: string;
    styleTags?: string[];
    colorTags?: string[];
    dropId?: string;
    sourceUrl?: string;
    sourceName?: string;
    images?: Array<{ r2Key?: string; alt?: string }>;
    products?: Array<{ handle?: string; relation?: string; source?: string }>;
  } | null;

  // 4C c：Shared Inspiration（SHARED_INSPIRATION_ENABLED=1 才可提交；默认关）
  const sharedEnabled = env.SHARED_INSPIRATION_ENABLED === '1';
  const postType = body?.postType === 'shared_inspiration' ? 'shared_inspiration' : 'real_home';
  if (postType === 'shared_inspiration' && !sharedEnabled) {
    return json({ ok: false, error: 'Shared inspiration is not available yet' }, 400);
  }
  // D-1：sourceUrl 安全校验（4C 验收 D-1）——只接受 http/https，拒 IP 字面量/私网/内网/metadata/凭据/尾随点
  const sourceUrlRaw = typeof body?.sourceUrl === 'string' ? body.sourceUrl.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 500) : '';
  const sourceName = typeof body?.sourceName === 'string' ? cleanText(body.sourceName.trim()).slice(0, 100) : '';
  let sourceUrl = '';
  if (postType === 'shared_inspiration') {
    if (!sourceUrlRaw) return json({ ok: false, error: 'A valid https source URL is required' }, 400);
    let parsed: URL;
    try {
      parsed = new URL(sourceUrlRaw);
    } catch {
      return json({ ok: false, error: 'Invalid source URL' }, 400);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return json({ ok: false, error: 'Only http/https source URLs are allowed' }, 400);
    const hostname = parsed.hostname.replace(/\.$/, '').toLowerCase();
    if (parsed.username || parsed.password) return json({ ok: false, error: 'Source URL must not contain credentials' }, 400);
    // IP 字面量（IPv4/IPv6/十进制/八进制/十六进制）
    if (/^[\d.]+$/.test(hostname) || /^\[?[0-9a-f:]+\]?$/i.test(hostname) || /^\d+$/.test(hostname)) return json({ ok: false, error: 'IP literal source URLs are not allowed' }, 400);
    // 私网/链路本地/回环/metadata
    if (/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.|127\.|0\.|100\.6[4-9]\.|100\.7[0-9]\.|100\.1[01]\d\.|100\.12[0-7]\.|198\.1[89]\.|metadata)/.test(hostname)) return json({ ok: false, error: 'Private network source URLs are not allowed' }, 400);
    if (hostname === '::1' || hostname === '[::1]' || hostname === '0.0.0.0' || hostname.includes('metadata')) return json({ ok: false, error: 'Private network source URLs are not allowed' }, 400);
    // D-1 补：localhost 与 *.localhost 也拒绝
    if (hostname === 'localhost' || hostname.endsWith('.localhost')) return json({ ok: false, error: 'Private network source URLs are not allowed' }, 400);
    sourceUrl = parsed.href;
  } else if (sourceUrlRaw || sourceName) {
    return json({ ok: false, error: 'Source fields are only for shared inspiration' }, 400);
  }

  const requestId = typeof body?.requestId === 'string' ? body.requestId.slice(0, 80) : '';
  const text = typeof body?.body === 'string' ? cleanText(body.body.trim()) : '';
  const roomType = validateRoom(body?.roomType) ? (body!.roomType as string) : '';
  const styleTags = validateTags(body?.styleTags) ? (body!.styleTags as string[]) : [];
  const colorTags = validateTags(body?.colorTags) ? (body!.colorTags as string[]) : [];
  const dropId = body?.dropId ? (validateDropId(body.dropId) ? body.dropId : null) : null;
  if (!requestId) return json({ ok: false, error: 'Missing request id' }, 400);
  if (text.length < 1 || text.length > BODY_MAX) {
    return json({ ok: false, error: `Post must be 1-${BODY_MAX} characters of plain text` }, 400);
  }
  if (body?.roomType && !validateRoom(body.roomType)) return json({ ok: false, error: 'Invalid room type' }, 400);
  if (body?.styleTags && !validateTags(body.styleTags)) return json({ ok: false, error: 'Invalid style tags' }, 400);
  if (body?.colorTags && !validateTags(body.colorTags)) return json({ ok: false, error: 'Invalid color tags' }, 400);
  if (body?.dropId && !validateDropId(body.dropId)) return json({ ok: false, error: 'Invalid drop id' }, 400);

  // 幂等前置：同账号同 requestId 直接返回既有记录（UNIQUE(customer_id, request_id)）——
  // 放在图片/商品校验之前，避免重复提交因上传会话已消费被误拒
  try {
    const existing = await findOwnPostByRequestId(db, actor.customerId, requestId);
    if (existing) {
      return json({ ok: true, id: existing.id, status: existing.status, duplicate: true });
    }
  } catch {
    return d1Error();
  }

  // 图片：real_home 1–6 张必填；shared 可用来源链接替代（0–6 张）；均须来自本人上传会话
  const rawImages = Array.isArray(body?.images) ? body!.images! : [];
  const imageMin = postType === 'shared_inspiration' && sourceUrl ? 0 : IMAGE_MIN;
  if (rawImages.length < imageMin || rawImages.length > IMAGE_MAX) {
    return json({ ok: false, error: imageMin === 0 ? `Please attach up to ${IMAGE_MAX} photos, or provide the source link` : `Please attach ${IMAGE_MIN}-${IMAGE_MAX} photos` }, 400);
  }
  const images: Array<{ id: string; r2Key: string; position: number; width: number | null; height: number | null; mime: string; alt: string | null }> = [];
  const seenKeys = new Set<string>();
  for (let i = 0; i < rawImages.length; i++) {
    const r2Key = typeof rawImages[i]?.r2Key === 'string' ? (rawImages[i].r2Key as string) : '';
    const session = await getUploadSession(env, r2Key);
    if (!session || session.customerId !== actor.customerId || session.consumed) {
      return json({ ok: false, error: 'One of the photos is not available. Please re-upload.' }, 400);
    }
    if (seenKeys.has(r2Key)) return json({ ok: false, error: 'Duplicate photo in the list' }, 400);
    seenKeys.add(r2Key);
    images.push({
      id: `img_${crypto.randomUUID()}`,
      r2Key,
      position: i + 1,
      width: session.width,
      height: session.height,
      mime: session.mime,
      alt: typeof rawImages[i]?.alt === 'string' ? (rawImages[i].alt as string).slice(0, 200) || null : null,
    });
  }

  // 商品关联：≤6 条；exact/similar；handle 形校验（存在性/隐藏校验由审核环节复核——
  // functions 不引 src 产品大表，与 4A target 校验同口径）
  const rawProducts = Array.isArray(body?.products) ? body!.products! : [];
  if (rawProducts.length > 6) return json({ ok: false, error: 'Too many linked products (max 6)' }, 400);
  const products: Array<{ id: string; handle: string; relation: 'exact' | 'similar'; source: 'order' | 'search'; position: number }> = [];
  for (let i = 0; i < rawProducts.length; i++) {
    const handle = rawProducts[i]?.handle;
    let relation = rawProducts[i]?.relation === 'exact' ? 'exact' : 'similar';
    // 4C c：Shared inspiration 商品一律 Shop similar（方案 8.2，exact 直接拒绝）
    if (postType === 'shared_inspiration' && relation === 'exact') {
      return json({ ok: false, error: 'Shared inspiration can only link Shop similar products' }, 400);
    }
    if (!validateHandle(handle)) return json({ ok: false, error: 'Invalid product handle' }, 400);
    // D-10：shared 商品来源强制 search（方案 8.2：不冒充买家）
    const source = postType === 'shared_inspiration' ? 'search' : rawProducts[i]?.source === 'order' ? 'order' : 'search';
    products.push({ id: `cpp_${crypto.randomUUID()}`, handle: handle as string, relation: relation as 'exact' | 'similar', source, position: i });
  }

  try {
    if (await rateLimited(env, `cpost:${actor.customerId}`, CREATE_WINDOW_MS, CREATE_WINDOW_MAX)) {
      return json({ ok: false, error: 'Too many posts right now. Please try again later.', retryable: true }, 429);
    }
    const now = Date.now();
    const id = `post_${crypto.randomUUID()}`;
    await insertPendingPost(db, {
      id,
      customerId: actor.customerId,
      postType,
      body: text,
      roomType,
      styleTags,
      colorTags,
      dropId,
      sourceUrl: postType === 'shared_inspiration' ? sourceUrl : null,
      sourceName: postType === 'shared_inspiration' ? sourceName : null,
      requestId,
      images,
      products,
      now,
    });
    // 上传会话消费（防同 key 重复挂帖）；对象本体保留至审核（驳回/删除由 admin 步骤清理）
    for (const img of images) await deleteUploadSession(env, img.r2Key);
    // Verified purchase（4B 步骤 e，提交时第一次重算）：只核 exact 商品；Admin API
    // 未配置/失败 → 保持 0 + 不阻塞发布（降级诚实，approve 时还有第二次重算）
    let verificationNote: Record<string, unknown> | undefined;
    try {
      const products = await listProductsForPost(db, id);
      if (products.some((p) => p.relation === 'exact')) {
        const result = await verifyPostOrders(env, actor.customerId, id);
        await db.batch(verificationStatements(db, id, products, result, Date.now()));
        // 顺手项 2：Admin 错误原文不回客户端（只回布尔结果；细节在服务端审计里）
        verificationNote = { verified: result.postVerified };
      }
    } catch { /* 核验失败不阻塞发布 */ }
    return json({ ok: true, id, status: 'pending', message: 'Your space was submitted and will appear after review.', verification: verificationNote });
  } catch {
    return d1Error();
  }
};
