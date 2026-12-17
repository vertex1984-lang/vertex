/**
 * POST /api/social/migrate —— P3 旧社交数据迁移（2026-12-15，幂等只读复制）。
 *
 * 触发：买家 verified Shopify 登录后由前端调用一次（不触碰 P0 OAuth/callback 语义）。
 * 流程（工作单 P3）：
 *  1. verified email → emailToUid（sha256 前 16 位，旧 uid 口径）；
 *  2. migratemap:{customerId} 幂等映射（done=true 返回既有映射，零重复执行）；
 *  3. like/comment/referral/ugc 旧 uid 记录只读复制到 customerId 键；
 *     单条记录级幂等（目标存在 → target-exists 不覆盖；日志逐条记录）；
 *     pointslog/ent 积分/权益 2026-12-17 起不复制（店主 D1 是积分唯一来源，
 *     旧 KV 记录只读保留，由 scripts/migrate-social-kv-to-d1.mjs 走 D1 通道）；
 *  4. migrationlog:{customerId}:{sourceKey} 逐项保留回滚依据；旧数据一律不删除/不改写；
 *  5. 先写 migrateuid:{legacyUid} 完成排除索引，再标 done=true；点赞复制后精确重算
 *     likecnt（权威记录数投影，排除已完成迁移的旧 uid，同一买家不双计）；
 *  6. wl:*（旧云心愿）不做；不激活任何积分/推荐权益（纯数据搬运）。
 * 游客/降级 → 诚实响应；绝不 500 伪装成功。
 */
import { corsJson, corsPreflight, sameOriginGuard } from '../_cors';
import { emailToUid } from './_shared';
import {
  gateActor,
  migrateLegacySocialData,
  getExcludedLegacyOwners,
  reconcileLikeCountFor,
  type SocialStoreEnv,
} from './_social-store';

interface Env extends SocialStoreEnv {}

/**
 * 点赞复制后 likecnt 投影重算（CONCERN-M5 集成口径，与 like.ts 完全共用）：
 * - imageId 仅从本次处理的已知 like sourceKey 精确切片（`like:{imageId}:{legacyUid}`
 *   去掉已知尾缀），绝不 lastIndexOf 解析含 gid 的键 → 无垃圾 likecnt 键；
 * - 计数走共享排除名单（已完成迁移的旧 uid 整体退出投影）→ 同一逻辑买家只计 1 人。
 */
async function reconcileAllLikeCounts(kv: KVNamespace, processedEntries: { sourceKey: string }[], legacyUid: string): Promise<void> {
  const excluded = await getExcludedLegacyOwners(kv);
  const suffix = `:${legacyUid}`;
  const images = new Set<string>();
  for (const e of processedEntries) {
    if (e.sourceKey.startsWith('like:') && e.sourceKey.endsWith(suffix)) {
      images.add(e.sourceKey.slice('like:'.length, e.sourceKey.length - suffix.length));
    }
  }
  for (const imageId of images) {
    await reconcileLikeCountFor(kv, imageId, excluded);
  }
}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  if (!env.SOCIAL_KV) return corsJson({ ok: true, configured: false, loggedIn: false });
  const { actor, early } = await gateActor(request, env);
  if (early) return early;
  try {
    const legacyUid = await emailToUid(actor!.email);
    if (!legacyUid) return corsJson({ ok: true, loggedIn: true, migrated: false, reason: 'no-legacy-identity' });
    const result = await migrateLegacySocialData(env.SOCIAL_KV, actor!.id, legacyUid, actor!.email);
    if (result.inFlight) {
      // best-effort single-flight：另一运行进行中，本次零副作用；下次登录重试收敛
      return corsJson({ ok: true, loggedIn: true, migrated: false, inFlight: true, copied: 0, entitlementsActivated: false });
    }
    const map = result.map!;
    // likecnt 重算（CONCERN-M5 共用口径）：仅对本次已知 like sourceKey 的精确 imageId，
    // 共享迁移排除名单；完成索引补齐后同样重算（排除生效计数才收敛为 1）
    if (result.copied > 0 || result.failed > 0 || result.indexFailed === false) {
      await reconcileAllLikeCounts(env.SOCIAL_KV, result.entries, legacyUid);
    }
    const indexFailed = result.indexFailed === true;
    const hasFailures = result.failed > 0 || indexFailed;
    return corsJson({
      ok: !hasFailures,
      loggedIn: true,
      migrated: map.done,
      legacyUidMatched: map.legacyUid === legacyUid,
      // 诚实计数：copied 仅计数据写入实际成功者；failed 不计 copied（CONCERN-M1/M2）
      copied: result.copied,
      skipped: result.skipped,
      failed: result.failed,
      previouslyMigrated: result.previouslyMigrated === true,
      // 权益未激活：迁移只搬运数据记录，积分/推荐展示仍是 not enabled（P1 口径）
      entitlementsActivated: false,
      ...(hasFailures
        ? {
            retryable: true,
            // 可区分：数据记录失败 vs 完成索引失败（不伪造 source record 计数）
            ...(indexFailed
              ? { indexFailure: true, error: 'Migration completion index could not be written. Will retry next sign-in.' }
              : { error: 'Some legacy records could not be migrated. Will retry next sign-in.' }),
          }
        : {}),
    }, { status: hasFailures ? 503 : 200 });
  } catch {
    return corsJson({ ok: false, error: 'Migration temporarily unavailable. Will retry next sign-in.', retryable: true, loggedIn: true }, { status: 503 });
  }
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  // 只读：返回当前买家映射状态（供前端幂等判断）
  const { actor, early } = await gateActor(request, env);
  if (early) return early;
  const map = env.SOCIAL_KV ? await import('./_social-store').then((m) => m.getMigrationMap(env.SOCIAL_KV!, actor!.id)) : null;  return corsJson({ ok: true, loggedIn: true, migrated: !!map?.done, legacyUid: map?.legacyUid || null, migratedAt: map?.migratedAt || null });
};
