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
import { json, type CommunityEnv } from '../_http';
import { getImageByKey, getPostById, getSuggestionById, requireCommunityD1 } from '../_community-d1';

interface Env extends CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => new Response(null, { status: 204 });

function image404(): Response {
  return json({ ok: false, error: 'Image not found' }, 404);
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  // 图片读不做 sameOriginGuard（公开内容，允许 <img> 直连；无写语义）。
  // 4B 验收可延后 9：读路由只看 COMMUNITY_ENABLED + 桶绑定（与上传开关解耦——
  // 只关上传时已公开帖的图片不受影响）
  const communityEnabled = env.COMMUNITY_ENABLED === '1';
  if (!communityEnabled || !env.COMMUNITY_BUCKET) {
    return json({ ok: false, error: 'Community is temporarily unavailable. Please try again later.', retryable: true }, 503);
  }
  const db = requireCommunityD1(env);
  if (!db) return json({ ok: false, error: 'Community is temporarily unavailable.', retryable: true }, 503);
  // F1：Pages 的 [[key]] catch-all 在 CF 上 params.key 是 string[]（多段路径）→ join；
  // 兼容 harness/本地直接传字符串的形态
  const rawKey = params?.key;
  const key = decodeURIComponent(String(Array.isArray(rawKey) ? rawKey.join('/') : (rawKey ?? '')));
  if (!key || key.length > 200 || !key.startsWith('community/')) return image404();
  try {
    const image = await getImageByKey(db, key);
    if (!image) return image404();
    // S-4：建议灵感图（post_id = sug_{rand}）——作者本人可见、建议 approve 后公开
    if (image.post_id.startsWith('sug_')) {
      const sug = await getSuggestionById(db, image.post_id);
      if (!sug) return image404();
      const sugPublic = image.status === 'approved' && sug.status === 'approved';
      if (!sugPublic) {
        const { resolveActorDetailed } = await import('../../shopify-auth/_shopify-auth');
        const { actor, degraded } = await resolveActorDetailed(request, env);
        if (degraded || !actor || actor.customerId !== sug.customer_id || image.status === 'removed' || sug.status === 'deleted') {
          return image404();
        }
      }
      const sugObj = await env.COMMUNITY_BUCKET!.get(key);
      if (!sugObj) return image404();
      return new Response(sugObj.body, {
        status: 200,
        headers: {
          'Cache-Control': sugPublic ? 'public, max-age=60, must-revalidate' : 'private, no-store',
          'Content-Type': sugObj.httpMetadata?.contentType || 'image/webp',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      });
    }
    const post = await getPostById(db, image.post_id);
    if (!post) return image404();
    // 公开口径：post approved 且 image approved；否则 404——除一种例外（4B 验收缺口 9）：
    // 帖作者本人可在审核前预览自己的 pending/rejected 图（"我的内容"缩略图）
    const publiclyVisible = image.status === 'approved' && post.status === 'approved';
    if (!publiclyVisible) {
      const { resolveActorDetailed } = await import('../../shopify-auth/_shopify-auth');
      const { actor, degraded } = await resolveActorDetailed(request, env);
      if (degraded || !actor || actor.customerId !== post.customer_id || image.status === 'removed' || post.status === 'deleted') {
        return image404();
      }
    }
    const obj = await env.COMMUNITY_BUCKET!.get(key);
    if (!obj) return image404();
    return new Response(obj.body, {
      status: 200,
      headers: {
        // 作者预览分支带会话 → 不得共享缓存；公开分支短缓存 + must-revalidate（顺手项 5）
        'Cache-Control': publiclyVisible ? 'public, max-age=60, must-revalidate' : 'private, no-store',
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
