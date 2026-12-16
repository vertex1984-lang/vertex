/**
 * P2（2026-12-15）：customerId 键化社交数据访问层（新结构，只增不改 P0 语义）。
 *
 * 目标键结构（新数据一律如此；旧键只读不写，迁移属 P3）：
 *   comment:{sceneSlug}:{customerId}     评论（pending，UGC 发布仍是 gate）
 *   wishlist:{customerId}:{handle}       云心愿单逐项键（verified 会话读写）
 *   pointslog:{customerId}:{entryId}     积分流水（仅结构，不发放）
 *   ent:{customerId}:{entitlementId}     权益记录（仅结构，不激活）
 *   referral:{customerId}                推荐记录（仅结构，不奖励）
 *   ugc:{postId}                         UGC 归属（customerId 字段）
 *
 * 铁律：一切端点经 sameOriginGuard + resolveActorDetailed（verified Shopify 会话），
 * 绝不接受 caller-supplied customerId；KV 不可用 → 友好降级，绝不 500。
 */
import { corsJson, sameOriginGuard } from '../_cors';
import { resolveActorDetailed, type ShopifyAuthEnv } from '../shopify-auth/_shopify-auth';

export interface SocialStoreEnv extends ShopifyAuthEnv {}

/** 端点公共前置：同源守卫 + 身份解析；返回 null 响应（直接返回）或 actor */
export async function gateActor(
  request: Request,
  env: SocialStoreEnv
): Promise<{ actor: { id: string; email: string } | null; early?: Response }> {
  const blocked = sameOriginGuard(request);
  if (blocked) return { actor: null, early: blocked };
  if (!env.SOCIAL_KV) {
    return { actor: null, early: corsJson({ ok: true, configured: false, loggedIn: false }) };
  }
  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) {
    return {
      actor: null,
      early: corsJson({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true, loggedIn: false }, { status: 503 }),
    };
  }
  if (!actor) return { actor: null, early: corsJson({ ok: true, loggedIn: false }) };
  return { actor: { id: actor.id, email: actor.email } };
}

// ── 键构造（唯一入口，防散落字符串）──

export const commentKey = (sceneSlug: string, customerId: string) => `comment:${sceneSlug}:${customerId}`;
export const pointslogKey = (customerId: string, entryId: string) => `pointslog:${customerId}:${entryId}`;
export const entKey = (customerId: string, entitlementId: string) => `ent:${customerId}:${entitlementId}`;
export const referralKey = (customerId: string) => `referral:${customerId}`;
export const ugcKey = (postId: string) => `ugc:${postId}`;

export async function readJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  return kv.get<T>(key, 'json').catch(() => null);
}

/** 严格读取：区分「键不存在」（null）与「KV 读故障」（抛错）。读故障绝不按空表处理。 */
async function readJsonStrict<T>(kv: KVNamespace, key: string): Promise<T | null> {
  return kv.get<T>(key, 'json'); // KV get 抛错 → 向调用方传播（fail-closed，不覆盖写）
}

export async function writeJson(kv: KVNamespace, key: string, value: unknown, ttl?: number): Promise<boolean> {
  try {
    await kv.put(key, JSON.stringify(value), ttl ? { expirationTtl: ttl } : undefined);
    return true;
  } catch {
    return false;
  }
}

/**
 * 心愿单键结构 v2（预防性加固 FAIL-C，2026-12-16）：
 * 逐项键 `wishlist:{customerId}:{handle}`（put/delete/list 天然逐项幂等），取代
 * 单文档读—改—写——并发 addA/addB、add/remove、重复 merge 不再可能静默丢更新。
 * 功能未部署，无生产新结构数据迁移负担（交付文档已说明结构变化）。
 * 读 = 完整分页列举（不静默截断、不设隐藏上限）；写 = 逐项 put，部分失败诚实上报，
 * 重试逐项收敛。
 */
const WISHLIST_ITEM_PREFIX = (customerId: string) => `wishlist:${customerId}:`;

/** 完整分页列举本人全部心愿项（KV 读故障 → null，端点 503 不假空表） */
export async function readWishlistHandles(kv: KVNamespace, customerId: string): Promise<string[] | null> {
  const prefix = WISHLIST_ITEM_PREFIX(customerId);
  const handles: string[] = [];
  try {
    let cursor: string | undefined;
    do {
      const page = await kv.list({ prefix, cursor, limit: 1000 });
      for (const k of page.keys) handles.push(k.name.slice(prefix.length));
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return handles.sort();
  } catch {
    return null; // 读故障：端点必须 503，不得按空表返回
  }
}

/** 逐项幂等合并：每项独立 put('1')；返回真实写入结果（added/failed 绝不双报） */
export async function mergeWishlistItems(
  kv: KVNamespace,
  customerId: string,
  handles: string[]
): Promise<{ added: string[]; failed: string[] }> {
  const prefix = WISHLIST_ITEM_PREFIX(customerId);
  const added: string[] = [];
  const failed: string[] = [];
  for (const h of handles) {
    try {
      await kv.put(`${prefix}${h}`, '1');
      added.push(h);
    } catch {
      failed.push(h); // 该项未写入：绝不计成功
    }
  }
  return { added, failed };
}

/** 逐项删除：delete 天然幂等；KV 故障 → false（调用方 503） */
export async function removeWishlistItem(kv: KVNamespace, customerId: string, handle: string): Promise<boolean> {
  try {
    await kv.delete(`${WISHLIST_ITEM_PREFIX(customerId)}${handle}`);
    return true;
  } catch {
    return false;
  }
}

// ── P3 迁移：旧 uid（email sha256 前 16 位）→ customerId 只读复制 ──

export const MIGRATE_MAP_PREFIX = 'migratemap:';
export const MIGRATION_LOG_PREFIX = 'migrationlog:';
/** 点赞场景索引（缺口三，2026-12-16）：likes:{customerId} = JSON 数组（imageId 列表）。
 * 仅提示用途——权威仍是 like:{imageId}:{customerId} 记录，mine 读取时逐项回查，
 * 索引多余项一律丢弃（取消点赞后列表必消失）。 */
export const LIKES_INDEX_PREFIX = 'likes:';

export async function addLikesIndex(kv: KVNamespace, customerId: string, imageId: string): Promise<void> {
  try {
    const cur = await kv.get<string[]>(`${LIKES_INDEX_PREFIX}${customerId}`, 'json');
    const arr = Array.isArray(cur) ? cur : [];
    if (!arr.includes(imageId)) {
      arr.push(imageId);
      await kv.put(`${LIKES_INDEX_PREFIX}${customerId}`, JSON.stringify(arr));
    }
  } catch {
    // 索引写失败不阻断主流程（权威 like 记录已落盘；mine 读取回查过滤）
  }
}

export async function removeLikesIndex(kv: KVNamespace, customerId: string, imageId: string): Promise<void> {
  try {
    const cur = await kv.get<string[]>(`${LIKES_INDEX_PREFIX}${customerId}`, 'json');
    if (Array.isArray(cur) && cur.includes(imageId)) {
      await kv.put(`${LIKES_INDEX_PREFIX}${customerId}`, JSON.stringify(cur.filter((i) => i !== imageId)));
    }
  } catch {
    // 同上：索引失败不阻断
  }
}
/** 迁移完成索引（CONCERN-M5）：migrateuid:{legacyUid} = customerId。
 * 仅 done:true 时写入——已完成迁移的旧 uid 点赞记录在计数投影中整体排除
 * （同一逻辑买家只计 1 人；旧记录只读保留不删除；新身份取消后旧记录不复活）。
 * 未迁移旧 uid 无此键 → 正常计数。 */
export const MIGRATE_UID_PREFIX = 'migrateuid:';

/** 已完成迁移的旧 uid 集合（计数投影排除名单；完整分页） */
export async function getExcludedLegacyOwners(kv: KVNamespace): Promise<Set<string>> {
  const set = new Set<string>();
  try {
    let cursor: string | undefined;
    do {
      const page = await kv.list({ prefix: MIGRATE_UID_PREFIX, cursor, limit: 1000 });
      for (const k of page.keys) set.add(k.name.slice(MIGRATE_UID_PREFIX.length));
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  } catch {
    // 排除名单读故障：宁可不排除（计数可能暂时偏大，延迟收敛口径），不阻断
  }
  return set;
}

/** 共用计数投影（CONCERN-M5 集成口径）：前缀切片精确取 owner（绝不 lastIndexOf 解析含 gid 键），
 * 已迁移旧 uid 整体排除；完整分页；精确覆盖 likecnt。 */
export async function reconcileLikeCountFor(kv: KVNamespace, imageId: string, excludedOwners: Set<string>): Promise<number> {
  const prefix = `like:${imageId}:`;
  let total = 0;
  let cursor: string | undefined;
  do {
    const page = await kv.list({ prefix, cursor, limit: 1000 });
    for (const k of page.keys) {
      const owner = k.name.slice(prefix.length); // 精确切片，不含解析歧义
      if (!excludedOwners.has(owner)) total += 1;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  try {
    await kv.put(`likecnt:${imageId}`, String(Math.max(0, total)));
  } catch {
    // 投影写失败：权威记录未动，下次变更 reconcile 再收敛
  }
  return total;
}

export interface MigrationMapDoc {
  customerId: string;
  legacyUid: string;
  email: string;
  migratedAt: string;
  done: boolean;
}

export interface MigrationLogEntry {
  sourceKey: string;
  targetKey: string;
  at: string;
  result: 'copied' | 'target-exists' | 'skipped' | 'failed';
}

export async function getMigrationMap(kv: KVNamespace, customerId: string): Promise<MigrationMapDoc | null> {
  return readJson<MigrationMapDoc>(kv, `${MIGRATE_MAP_PREFIX}${customerId}`);
}

/**
 * 幂等迁移：旧 uid 键 → customerId 键，只读复制（旧数据绝不删除/改写）。
 *
 * 预防性加固（CONCERN-M1/M2，2026-12-16）：
 * - **逐项日志** `migrationlog:{customerId}:{sourceKey}`：不再整档读—改—写覆盖
 *   （并发/重试不再丢日志条目）；写入前先查该条日志——已存在 = 其他运行已处理 → skip。
 * - **best-effort single-flight**：`migratelock:{customerId}` 记录时间戳；60 秒新鲜度
 *   窗口内检测到进行中 → inFlight 早退（copied=0）。该窗口不是 KV TTL 自动过期承诺；
 *   正常结束主动删锁，异常遗留锁在时间戳过期后可重试。KV 无事务，极端并发仍可能
 *   双跑，但逐项 target-exists + 逐项日志保证副作用与审计最终收敛——**绝不宣称绝对 exactly-once**。
 * - **诚实计数**：copied 仅计数据写入实际成功者；数据写失败 → result 'failed'，
 *   绝不计 copied/完成（调用方 503 retryable，重试仅补失败项）；target-exists 不计 copied。
 * - **UGC（M2）**：复制写失败不计 copied，重试幂等且不覆盖用户后来产生的目标数据
 *   （目标含 customerId 即跳过）。
 * - 迁移复制数据 ≠ 激活权益。wl:*（旧云心愿）按工作单明确不做，永不触碰。
 */
export const MIGRATE_LOCK_PREFIX = 'migratelock:';

interface CopyOutcome {
  entries: MigrationLogEntry[];
  copied: number;
  skipped: number;
  failed: number;
}

export async function migrateLegacySocialData(
  kv: KVNamespace,
  customerId: string,
  legacyUid: string,
  email: string
): Promise<{
  map: MigrationMapDoc | null;
  entries: MigrationLogEntry[];
  copied: number;
  skipped: number;
  failed: number;
  previouslyMigrated?: true;
  inFlight?: true;
  /** 完成索引（migrateuid）写失败：done 未标记，端点必须 503 retryable（M5 完成边界）。
   * true = 本次索引写失败；false = 索引已成功写/无需写（供端点判断是否补算计数） */
  indexFailed?: boolean;
}> {
  const existingMap = await getMigrationMap(kv, customerId);
  if (existingMap && existingMap.done && existingMap.legacyUid === legacyUid) {
    // 幂等早退：零重复执行；copied=0 表示本次无新复制
    return { map: existingMap, entries: [], copied: 0, skipped: 0, failed: 0, previouslyMigrated: true as const };
  }
  // best-effort single-flight：进行中 → 本次不重复执行（KV 无锁语义，尽力而为）
  const lockRaw = await readJson<{ at: number }>(kv, `${MIGRATE_LOCK_PREFIX}${customerId}`);
  if (lockRaw && Date.now() - lockRaw.at < 60_000) {
    return { map: existingMap, entries: [], copied: 0, skipped: 0, failed: 0, inFlight: true as const };
  }
  await writeJson(kv, `${MIGRATE_LOCK_PREFIX}${customerId}`, { at: Date.now() });

  const entries: MigrationLogEntry[] = [];
  let copied = 0;
  let skipped = 0;
  let failed = 0;
  const at = new Date().toISOString();
  const logKey = (sourceKey: string) => `${MIGRATION_LOG_PREFIX}${customerId}:${sourceKey}`;

  /** 单条记录处理：日志已存在 → skip；目标存在 → target-exists；复制失败 → failed（不计 copied） */
  const processRecord = async (
    sourceKey: string,
    computeTarget: () => Promise<string | null>,
    doCopy: () => Promise<boolean>,
    targetKeyForLog: string
  ): Promise<void> => {
    const prior = await readJson<MigrationLogEntry>(kv, logKey(sourceKey));
    if (prior && prior.result !== 'failed') {
      skipped += 1; // 逐项日志已存在（非失败）：其他运行已处理，绝不重复副作用/双报
      entries.push(prior.result === 'copied' ? { ...prior } : { sourceKey, targetKey: targetKeyForLog, at, result: 'skipped' });
      return;
    }
    const target = await computeTarget();
    if (target === null) {
      skipped += 1;
      entries.push({ sourceKey, targetKey: targetKeyForLog, at, result: 'skipped' });
      return;
    }
    const existing = await kv.get(target);
    let result: MigrationLogEntry['result'];
    if (existing != null) {
      result = 'target-exists'; // 不覆盖用户/并发已产生的目标数据
    } else {
      const ok = await doCopy();
      if (ok) {
        result = 'copied';
        copied += 1;
      } else {
        result = 'failed'; // 写失败：绝不记 copied/完成
        failed += 1;
      }
    }
    if (result === 'target-exists') skipped += 1;
    const entry: MigrationLogEntry = { sourceKey, targetKey: result === 'copied' || result === 'failed' ? target : targetKeyForLog, at, result };
    entries.push(entry);
    await writeJson(kv, logKey(sourceKey), entry); // 逐项日志：last-writer-wins 同内容，不丢条目
  };

  // 列举前缀 + 尾缀精确匹配 uid（uid 是键尾段；避免误匹配相似 uid 前缀）
  const endsWithUid = (key: string) => key.endsWith(`:${legacyUid}`);

  // 点赞 like:{imageId}:{uid} → like:{imageId}:{customerId}；复制后计数由调用方 reconcile
  let cursor: string | undefined;
  do {
    const page = await kv.list({ prefix: 'like:', cursor, limit: 1000 });
    for (const k of page.keys) {
      if (!endsWithUid(k.name)) continue;
      await processRecord(
        k.name,
        async () => `${k.name.slice(0, k.name.length - legacyUid.length)}${customerId}`,
        async () => {
          // 原值保真复制（raw put，不做二次 JSON 编码）；缺口三：同步维护买家侧场景索引
          const v = await kv.get(k.name);
          if (v == null) return false;
          const target = `${k.name.slice(0, k.name.length - legacyUid.length)}${customerId}`;
          try {
            await kv.put(target, v);
            await addLikesIndex(kv, customerId, target.slice('like:'.length, -(`:${customerId}`.length)));
            return true;
          } catch {
            return false;
          }
        },
        `${k.name.slice(0, k.name.length - legacyUid.length)}${customerId}`
      );
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  // 键形态规则：comment/referral 尾缀 uid；pointslog/ent 中段 uid（{prefix}:{uid}:{entryId}）
  const keyRules: { prefix: string; match: (k: string) => boolean; target: (k: string) => string }[] = [
    { prefix: 'comment:', match: endsWithUid, target: (k) => `${k.slice(0, k.length - legacyUid.length)}${customerId}` },
    { prefix: 'pointslog:', match: (k) => k.startsWith(`pointslog:${legacyUid}:`), target: (k) => `pointslog:${customerId}:${k.slice(`pointslog:${legacyUid}:`.length)}` },
    { prefix: 'ent:', match: (k) => k.startsWith(`ent:${legacyUid}:`), target: (k) => `ent:${customerId}:${k.slice(`ent:${legacyUid}:`.length)}` },
    { prefix: 'referral:', match: endsWithUid, target: (k) => `${k.slice(0, k.length - legacyUid.length)}${customerId}` },
  ];
  for (const rule of keyRules) {
    let c2: string | undefined;
    do {
      const page = await kv.list({ prefix: rule.prefix, cursor: c2, limit: 1000 });
      for (const k of page.keys) {
        if (!rule.match(k.name)) continue;
        await processRecord(
          k.name,
          async () => {
            const v = await kv.get(k.name);
            return v == null ? null : rule.target(k.name);
          },
          async () => {
            const v = await kv.get(k.name);
            if (v == null) return false;
            // 原值保真复制（raw put，不做二次 JSON 编码）
            try {
              await kv.put(rule.target(k.name), v);
              return true;
            } catch {
              return false;
            }
          },
          rule.target(k.name)
        );
      }
      c2 = page.list_complete ? undefined : page.cursor;
    } while (c2);
  }

  // ugc:{postId}（文档内容归属 legacyUid）
  {
    let c2: string | undefined;
    do {
      const page = await kv.list({ prefix: 'ugc:', cursor: c2, limit: 1000 });
      for (const k of page.keys) {
        const value = await kv.get(k.name);
        if (value == null) continue;
        let doc: Record<string, unknown> | null = null;
        try {
          doc = JSON.parse(value) as Record<string, unknown>;
        } catch {
          continue;
        }
        if (!doc || doc.legacyUid !== legacyUid || doc.customerId) continue;
        const target = `${k.name}:migrated:${customerId}`;
        await processRecord(
          k.name,
          async () => target,
          async () => writeJson(kv, target, { ...doc, customerId, migratedFrom: legacyUid }),
          target
        );
      }
      c2 = page.list_complete ? undefined : page.cursor;
    } while (c2);
  }

  // 注意：wl:*（旧云心愿）按工作单明确不做 —— 上面前缀列表刻意不含 'wl:'。
  // FAIL-H（2026-12-16）：failed>0 绝不标 done=true——早退仅对真正完成（done:true）生效；
  // 部分失败写 done:false（未完成），重试按逐项日志补失败项（copied 项 skip 不双报）。
  // 运行结束即释放 single-flight 锁（lock 只保护运行中的并发，不得阻塞后续重试）。
  // M5 完成边界终封（lead 终审）：**先成功写 migrateuid 索引，再写 done:true**——
  // 索引写失败绝不允许 done:true（否则 done 早退后永远缺排除索引 → 旧/新点赞双计）；
  // 索引失败 → done:false + indexFailed:true（端点 503 retryable，可区分完成索引故障，
  // 不伪造 source record copied/failed）；重试只补索引（数据逐项日志 skip 不双报）。
  let indexOk = true;
  if (failed === 0) {
    try {
      await kv.put(`${MIGRATE_UID_PREFIX}${legacyUid}`, customerId);
    } catch {
      indexOk = false; // 完成索引缺失：绝不标记完成
    }
  }
  const map: MigrationMapDoc = { customerId, legacyUid, email, migratedAt: at, done: failed === 0 && indexOk };
  await writeJson(kv, `${MIGRATE_MAP_PREFIX}${customerId}`, map);
  await kv.delete(`${MIGRATE_LOCK_PREFIX}${customerId}`).catch(() => undefined);
  return { map, entries, copied, skipped, failed, indexFailed: !indexOk };
}
