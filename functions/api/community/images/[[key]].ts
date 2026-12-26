/**
 * GET /api/community/images/[key] —— 图片受控读（4B 步骤 b，方案 7.7「图片公开访问与内容
 * 审核状态保持一致」）。
 *
 * R2 桶不公开读：本路由按 r2_key 反查 community_post_images → 联查所属帖子状态，
 * 仅 post=approved 且 image=approved 才返回对象（长缓存）；其余（pending/removed/未知）
 * 一律 404——帖被拒/下架/删除后图片即刻不可访问（7.9 验收项）。衍生态：域名开了
 * Cloudflare Image Resizing 时前端/代理可用 /cdn-cgi/image/ 包此路由取衍生尺寸（lead 裁决：
 * 可用则用，不可用则单尺寸 WebP 上线）。
 */
import { json, uploadsDisabled, uploadsEnabled, type CommunityEnv } from '../_http';
import { getImageByKey, getPostById, requireCommunityD1 } from '../_community-d1';

interface Env extends CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

function image404(): Response {
  return json({ ok: false, error: 'Image not found' }, 404);
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  // 图片读不做 sameOriginGuard（公开内容，允许 <img> 直连；无写语义）
  if (!uploadsEnabled(env)) return uploadsDisabled();
  const db = requireCommunityD1(env);
  if (!db) return json({ ok: false, error: 'Community is temporarily unavailable.', retryable: true }, 503);
  const key = decodeURIComponent(String(params?.key ?? ''));
  if (!key || key.length > 200 || !key.startsWith('community/')) return image404();
  try {
    const image = await getImageByKey(db, key);
    if (!image || image.status !== 'approved') return image404();
    const post = await getPostById(db, image.post_id);
    if (!post || post.status !== 'approved') return image404();
    const obj = await env.COMMUNITY_BUCKET!.get(key);
    if (!obj) return image404();
    return new Response(obj.body, {
      status: 200,
      headers: {
        // key 含 uploadId 一次性写入、内容不可变 → 缓存头保持短窗 + 状态可快速失效（见 docs §7）
        'Cache-Control': 'public, max-age=86400',
        'Content-Type': obj.httpMetadata?.contentType || 'image/webp',
        // 桶内是客户端送来的字节，服务端只信登记时 mime——防 sniff/脚本化使用（lead 2026-12-26）
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch {
    return json({ ok: false, error: 'Community is temporarily unavailable.', retryable: true }, 503);
  }
};
