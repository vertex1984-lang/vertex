/**
 * ⚠️ 2026-12-17 D1 合并后【前端已不调用本端点】。
 * 心愿单唯一数据源 = 店主 D1 实现 `/api/wishlist`（src/lib/favorites.ts 全部指向它）。
 * 本文件保留原因：① 逐项键 KV 并发设计（FAIL-C）仍有参考价值；② p0-test 10 条
 *    加固用例覆盖它；③ 店主文档第六节 KV→D1 迁移不在本批扩大。不要在前端重新接回。
 *
 * GET/POST /api/social/wishlist —— P2 云心愿单（customerId 键化，2026-12-15；
 * 预防性加固 FAIL-C 2026-12-16：逐项键 wishlist:{customerId}:{handle}，
 * put/delete/list 天然逐项幂等——并发 addA/addB、add/remove、重复 merge 不丢项；
 * 完整分页列举不截断；批量部分失败 → 503 + failedHandles，重试逐项收敛）。
 *
 * 与已退役的旧 /api/wishlist（410，wl:* 调用方 customerId + 共享 token，已封死）
 * 完全独立：本端点身份只来自 verified Shopify 会话（同源守卫 + resolveActor）。
 *
 * - GET：完整列举本人心愿项（KV 读故障 → 503 不假空表）。
 * - POST {merge?: string[]}：逐项幂等合并（部分失败 → 503 + failedHandles）；
 *   POST {remove?: string}：删除单项（delete 幂等；KV 故障 → 503）。
 * - 游客 → 200 {loggedIn:false}：前端保持本机 favorites 口径，不静默上云。
 * 旧云心愿 wl:* 不迁移、不读取（工作单明确单独评审）。
 */
import { corsJson, corsPreflight } from '../_cors';
import { gateActor, mergeWishlistItems, readWishlistHandles, removeWishlistItem, type SocialStoreEnv } from './_social-store';

interface Env extends SocialStoreEnv {}

function sanitizeHandles(raw: unknown): { handles: string[]; truncated: boolean } {
  if (!Array.isArray(raw)) return { handles: [], truncated: false };
  const valid = raw
    .filter((h): h is string => typeof h === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(h));
  // 显式截断（预防性加固 FAIL-C）：单请求上限 1000 项，超出必须显式上报，绝不静默丢弃
  return { handles: valid.slice(0, 1000), truncated: valid.length > 1000 };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const { actor, early } = await gateActor(request, env);
  if (early) return early;
  // 读故障（KV list 抛错）→ null：503 可重试，绝不按空表返回假数据；完整分页不截断
  const handles = await readWishlistHandles(env.SOCIAL_KV!, actor!.id);
  if (handles === null) {
    return corsJson({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true, loggedIn: true }, { status: 503 });
  }
  return corsJson({ ok: true, loggedIn: true, wishlist: { handles } });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const { actor, early } = await gateActor(request, env);
  if (early) return early;
  const body = (await request.json().catch(() => null)) as { merge?: unknown; remove?: unknown } | null;
  const kv = env.SOCIAL_KV!;
  // 逐项键（预防性加固 FAIL-C）：每项独立 put/delete，天然幂等；并发/重复操作不丢项
  if (typeof body?.remove === 'string') {
    const okDel = await removeWishlistItem(kv, actor!.id, body.remove.slice(0, 200));
    if (!okDel) {
      return corsJson({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true, loggedIn: true }, { status: 503 });
    }
    return corsJson({ ok: true, loggedIn: true });
  }
  const { handles, truncated } = sanitizeHandles(body?.merge);
  if (handles.length === 0) return corsJson({ ok: false, error: 'Nothing to merge' }, { status: 400 });
  const { failed } = await mergeWishlistItems(kv, actor!.id, handles);
  // 部分失败诚实上报：未写入项绝不报成功；客户端仅重试 failedHandles 即收敛
  if (failed.length > 0) {
    return corsJson(
      { ok: false, error: 'Some items could not be saved. Please retry.', retryable: true, loggedIn: true, failedHandles: failed },
      { status: 503 }
    );
  }
  // 单请求超限显式上报（不静默截断）：本次已写入前 1000 项，其余需再次请求
  if (truncated) {
    return corsJson({ ok: true, loggedIn: true, truncated: true, notice: 'Only the first 1000 items were saved in this request. Please sync again for the rest.' });
  }
  return corsJson({ ok: true, loggedIn: true });
};

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();
