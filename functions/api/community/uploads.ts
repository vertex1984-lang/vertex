/**
 * POST /api/community/uploads —— 创建代理上传会话（4B 步骤 b；lead 裁决：函数代理上传，R2 binding put）。
 *
 * 前端已在浏览器端完成压缩（Canvas 重编码 WebP ≤2000px，天然剥离 EXIF/GPS）；
 * 本接口只登记会话（uploadId + 目标 r2Key + 归属），真正的对象写入走同路由的
 * PUT ?k={r2Key}（见下方 onRequestPut——单路由承载，避开多段路径路由匹配）。开关：COMMUNITY_UPLOAD_ENABLED=1 且绑定
 * COMMUNITY_BUCKET 才可用，否则 503 retryable（关=现状口径）。
 * 限频 12/24h/账号。
 */
import { sameOriginGuard } from '../_cors';
import { resolveActorDetailed } from '../shopify-auth/_shopify-auth';
import {
  getUploadSession,
  json,
  putUploadSession,
  rateLimited,
  uploadsDisabled,
  uploadsEnabled,
  type CommunityEnv,
} from './_http';

interface Env extends CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  if (!uploadsEnabled(env)) return uploadsDisabled();
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to upload photos', needLogin: true }, 401);

  const body = (await request.json().catch(() => null)) as { width?: number; height?: number; mime?: string } | null;
  const mime = body?.mime === 'image/webp' || body?.mime === 'image/jpeg' || body?.mime === 'image/png' ? body.mime : 'image/webp';
  const width = Number.isFinite(body?.width) ? Math.max(1, Math.min(20000, Number(body?.width))) : null;
  const height = Number.isFinite(body?.height) ? Math.max(1, Math.min(20000, Number(body?.height))) : null;

  if (await rateLimited(env, `cup:${actor.customerId}`, 24 * 60 * 60 * 1000, 12)) {
    return json({ ok: false, error: 'Too many uploads right now. Please try again later.', retryable: true }, 429);
  }

  const uploadId = crypto.randomUUID();
  const date = new Date().toISOString().slice(0, 10);
  const r2Key = `community/${date}/${uploadId}.webp`;
  await putUploadSession(env, { customerId: actor.customerId, r2Key, width, height, mime, createdAt: Date.now() });
  return json({ ok: true, uploadId, r2Key, uploadUrl: `/api/community/uploads?k=${encodeURIComponent(r2Key) }` });
};

/**
 * PUT ?k={r2Key} —— 二进制对象写入（代理上传，lead 裁决）。
 * 校验：会话存在、归属本人、未消费；落桶后 head 实测大小并校验上限（≤10MB）；
 * 会话标记消费（防重放）。成功后返回 r2Key 供发帖时引用。
 */
const MAX_OBJECT_BYTES = 10 * 1024 * 1024;

/** F3：图片魔数校验（WebP/JPEG/PNG），并与登记会话的 mime 一致——不符 400 且不落桶 */
function sniffImage(bytes: Uint8Array): 'image/webp' | 'image/jpeg' | 'image/png' | null {
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  return null;
}

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  if (!uploadsEnabled(env)) return uploadsDisabled();
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) return json({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, 503);
  if (!actor) return json({ ok: false, error: 'Sign in to upload photos', needLogin: true }, 401);
  const r2Key = new URL(request.url).searchParams.get('k') ?? '';
  const session = await getUploadSession(env, r2Key);
  if (!session || session.customerId !== actor.customerId || session.consumed) {
    return json({ ok: false, error: 'Upload session is not available. Please start a new upload.' }, 400);
  }
  try {
    const buf = await request.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_OBJECT_BYTES) {
      return json({ ok: false, error: 'Photo must be 1 byte - 10MB after compression' }, 400);
    }
    // F3：魔数必须是真实图片，且与登记 mime 一致——不符 400 且不落桶（7.9 恶意文件项）
    const sniffed = sniffImage(new Uint8Array(buf));
    if (!sniffed) return json({ ok: false, error: 'The uploaded file is not a valid image.' }, 400);
    if (sniffed !== session.mime) {
      return json({ ok: false, error: 'The file content does not match the declared image type.' }, 400);
    }
    await env.COMMUNITY_BUCKET!.put(r2Key, buf, { httpMetadata: { contentType: session.mime } });
    const head = await env.COMMUNITY_BUCKET!.head(r2Key);
    if (!head || head.size !== buf.byteLength) {
      return json({ ok: false, error: 'Upload could not be confirmed. Please retry.', retryable: true }, 503);
    }
    // 会话保持未消费直到发帖引用（PUT 重放=覆盖同一对象，无副作用；30min TTL 兜底）
    return json({ ok: true, r2Key, bytes: head.size });
  } catch {
    return json({ ok: false, error: 'Upload failed. Please retry.', retryable: true }, 503);
  }
};
