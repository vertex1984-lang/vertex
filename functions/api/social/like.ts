/**
 * 点赞（P0 2026-12-15 安全改造：唯一身份 = verified Shopify customerId）。
 *
 * KV key：
 *   like:{imageId}:{customerId}   = '1' —— 每买家每图点赞记录（liked 状态权威来源）
 *   likecnt:{imageId}             = 计数字符串（投影，非权威；见 reconcileLikeCount）
 *   anonlike:{imageId}:{yyyymmdd} = 游客匿名点击计数（保留原口径）
 *   likeaction:{customerId}:{actionId} = 预点赞规范 journal（24h 硬 TTL，按买家隔离）
 *   likeintent:{imageId}:{customerId}  = 期望状态水位时间戳（30 天 TTL）
 *
 * 规范 journal（lead 2026-12-15 口径）：单 actionId 一条逻辑记录，绑定
 *   customerId + actionId + imageId + desiredLiked:true；字段含
 *   status(processing/done) / result(liked/already/stale) / createdAt / expiresAt /
 *   attempts(每次命中+1，含重放) / counted(是否已计入投影)。
 *   同 actionId 不同负载 → 400；重放只读当前态 + 崩溃修复，绝不 toggle/重复计数。
 *
 * 并发诚实口径（无 Durable Object，KV 无事务/CAS）：
 * - 每买家 liked 状态由 like 记录决定，动作幂等由 journal + 记录共同收敛；
 *   顺序重试/刷新/callback 重放绝不产生二次效果。
 * - 计数是投影：记录迁移只在 无记录→有记录（或反向）时增减，避免顺序重试重复计数；
 *   每次成功变更后 waitUntil 触发 reconcileLikeCount() —— KV list 前缀
 *   like:{imageId}: 精确重算并覆盖 likecnt，跨 isolate 并发造成的计数漂移随
 *   后续变更 reconcile 收敛到精确值（last-writer-wins 精确重算）。
 *   真正同时首写的极短窗口内 count 可能暂时偏大/偏小，UI 只作展示；
 *   不承诺计数 exactly-once。P3 可跑全量对账。
 *
 * GET  ?ids=a,b,c → { ok, counts, liked, degraded? }（liked 仅 Shopify 会话；逗号分隔）
 * POST { imageId }                → 登录：toggle；未登录 401 + 匿名计数
 * POST { imageId, liked:boolean } → 显式目标态（幂等）
 * POST { imageId, liked:true, source:'prelogin', actionId, createdAt }
 *      → 预点赞重放：≥24h 过期拒绝（expired）；较旧动作 stale 不覆盖较新状态。
 * 所有 POST 过 sameOriginGuard（Origin 精确同源 + Sec-Fetch-Site 白名单）。
 * refresh/KV 临时故障 → 503 retryable（不记匿名、不伪装未登录）。
 */
import { corsJson, corsPreflight, sameOriginGuard } from '../_cors';
import { requestIp, type SocialEnv } from './_shared';
import { resolveActorDetailed, type Actor, type ShopifyAuthEnv } from '../shopify-auth/_shopify-auth';
// CONCERN-M5 集成（2026-12-16）：计数投影与迁移共用同一去重口径（已迁移旧 uid 排除）。
// 仅计数投影调整——P0 身份/action journal/防重放/本人 liked 语义零改动。
import { getExcludedLegacyOwners, reconcileLikeCountFor, addLikesIndex, removeLikesIndex, LIKES_INDEX_PREFIX } from '../social/_social-store';

interface Env extends SocialEnv, ShopifyAuthEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

const ACTION_JOURNAL_TTL_SEC = 24 * 3600;
const INTENT_WATERMARK_TTL = 30 * 86400;

interface ActionJournal {
  actionId: string;
  customerId: string;
  imageId: string;
  desiredLiked: true;
  createdAt: number;
  expiresAt: number;
  status: 'processing' | 'done';
  result: 'liked' | 'already' | 'stale' | null;
  attempts: number;
  counted: boolean;
  updatedAt: number;
}

async function readCount(kv: KVNamespace, imageId: string): Promise<number> {
  return Number((await kv.get(`likecnt:${imageId}`)) || 0);
}

async function writeCount(kv: KVNamespace, imageId: string, n: number): Promise<void> {
  await kv.put(`likecnt:${imageId}`, String(Math.max(0, n)));
}

/** 计数投影精确重算（CONCERN-M5 共用口径）：list 该图全部买家记录，owner 前缀切片
 * 精确比对（绝不 lastIndexOf 解析含 gid 键），已迁移旧 uid 排除（同逻辑买家计 1）；
 * last-writer-wins 覆盖。 */
async function reconcileLikeCount(kv: KVNamespace, imageId: string): Promise<number> {
  const excluded = await getExcludedLegacyOwners(kv);
  return reconcileLikeCountFor(kv, imageId, excluded);
}

function intentKey(imageId: string, uid: string): string {
  return `likeintent:${imageId}:${uid}`;
}

async function readWatermark(kv: KVNamespace, imageId: string, uid: string): Promise<number> {
  return Number((await kv.get(intentKey(imageId, uid))) || 0);
}

async function writeWatermark(kv: KVNamespace, imageId: string, uid: string, ts: number): Promise<void> {
  await kv.put(intentKey(imageId, uid), String(ts), { expirationTtl: INTENT_WATERMARK_TTL });
}

/** 记录迁移驱动投影增减；返回迁移后的最新投影计数。
 *  迁移前重查存在性：并发同动作写者只允许一个计数（修复批 FAIL#2 配套）。
 *  缺口三：写入同时维护买家侧场景索引 likes:{customerId}（提示用途，失败不阻断）。 */
async function applyLike(kv: KVNamespace, imageId: string, actor: Actor): Promise<number> {
  const key = `like:${imageId}:${actor.id}`;
  if (await kv.get(key)) return readCount(kv, imageId); // 并发写者已落记录：不重复 +1
  await kv.put(key, '1');
  await addLikesIndex(kv, actor.id, imageId);
  const count = (await readCount(kv, imageId)) + 1;
  await writeCount(kv, imageId, count);
  return count;
}

async function applyUnlike(kv: KVNamespace, imageId: string, actor: Actor): Promise<number> {
  const key = `like:${imageId}:${actor.id}`;
  if (!(await kv.get(key))) {
    const current = await readCount(kv, imageId);
    return Math.max(0, current);
  }
  await kv.delete(key);
  await removeLikesIndex(kv, actor.id, imageId);
  const count = (await readCount(kv, imageId)) - 1;
  await writeCount(kv, imageId, count);
  return Math.max(0, count);
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  // 缺口三（2026-12-16）：?mine=1 → 本人点赞场景列表（仅 verified Shopify 会话）。
  // 索引 likes:{customerId} 只是提示：逐项回查权威 like: 记录，多余项丢弃。
  const url = new URL(request.url);
  if (url.searchParams.get('mine') === '1') {
    const blocked = sameOriginGuard(request); // 身份端点与写接口同口径（跨源 403）
    if (blocked) return blocked;
    if (!env.SOCIAL_KV) return corsJson({ ok: true, configured: false, loggedIn: false });
    const { actor, degraded } = await resolveActorDetailed(request, env);
    if (degraded) {
      return corsJson({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true, loggedIn: false }, { status: 503 });
    }
    if (!actor) return corsJson({ ok: true, loggedIn: false });
    try {
      const idx = await env.SOCIAL_KV.get<string[]>(`${LIKES_INDEX_PREFIX}${actor.id}`, 'json');
      const arr = Array.isArray(idx) ? idx : [];
      const liked: string[] = [];
      for (const imageId of arr) {
        if (await env.SOCIAL_KV.get(`like:${imageId}:${actor.id}`)) liked.push(imageId);
      }
      return corsJson({ ok: true, loggedIn: true, liked });
    } catch {
      return corsJson({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true, loggedIn: true }, { status: 503 });
    }
  }
  if (!env.SOCIAL_KV) return corsJson({ ok: true, degraded: true, counts: {}, liked: {} });
  const ids = (url.searchParams.get('ids') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 60);
  const counts: Record<string, number> = {};
  for (const id of ids) counts[id] = await readCount(env.SOCIAL_KV, id);
  const { actor, degraded } = await resolveActorDetailed(request, env);
  const liked: Record<string, boolean> = {};
  if (actor) {
    for (const id of ids) {
      if (await env.SOCIAL_KV.get(`like:${id}:${actor.id}`)) liked[id] = true;
    }
  }
  return corsJson({ ok: true, counts, liked, ...(degraded ? { authDegraded: true } : {}) });
};

interface LikeBody {
  imageId?: unknown;
  liked?: unknown;
  actionId?: unknown;
  source?: unknown;
  createdAt?: unknown;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;

  const body = (await request.json().catch(() => null)) as LikeBody | null;
  const imageId = String(body?.imageId || '').trim().slice(0, 200);
  if (!imageId) return corsJson({ ok: false, error: 'Missing imageId' }, { status: 400 });
  if (!env.SOCIAL_KV) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });

  const { actor, degraded } = await resolveActorDetailed(request, env);
  if (degraded) {
    // 会话存在但 refresh/KV 临时故障：可重试降级；不记匿名、不清 pending、不报 401
    return corsJson({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, { status: 503 });
  }
  if (!actor) {
    // 游客（含旧 JWT/旧 uid 会话，一律不鉴权）：记匿名点击后 401 + 登录引导
    try {
      const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const key = `anonlike:${imageId}:${day}`;
      await env.SOCIAL_KV.put(key, String(Number((await env.SOCIAL_KV.get(key)) || 0) + 1), { expirationTtl: 30 * 86400 });
    } catch {
      // 计数失败不影响主流程
    }
    return corsJson({ ok: false, error: 'Sign in to like', needLogin: true }, { status: 401 });
  }

  const kv = env.SOCIAL_KV;
  const desired = typeof body?.liked === 'boolean' ? body.liked : undefined;
  const isPrelogin = body?.source === 'prelogin';

  try {
    const res = await applyAuthenticatedLike(kv, actor, imageId, body, desired, isPrelogin);
    // 每次成功变更后精确重算投影（后台；失败不影响已提交的权威记录）
    if (res.status === 200) {
      waitUntil(reconcileLikeCount(kv, imageId).catch(() => undefined));
    }
    return res;
  } catch (e) {
    // KV 部分失败：诚实报可重试，不伪造成功；前端保留 pending 条目
    console.error('[like] mutation failed', imageId, (e as Error).message);
    return corsJson({ ok: false, error: 'Service temporarily unavailable. Please retry.', retryable: true }, { status: 503 });
  }
};

async function saveJournal(kv: KVNamespace, journal: ActionJournal): Promise<void> {
  journal.updatedAt = Date.now();
  // 用剩余 TTL 写回：expiresAt 是硬边界，重放/重试不得续命
  const remaining = Math.max(60, Math.ceil((journal.expiresAt - Date.now()) / 1000));
  await kv.put(`likeaction:${journal.customerId}:${journal.actionId}`, JSON.stringify(journal), {
    expirationTtl: remaining,
  });
}

async function applyAuthenticatedLike(
  kv: KVNamespace,
  actor: Actor,
  imageId: string,
  body: LikeBody | null,
  desired: boolean | undefined,
  isPrelogin: boolean
): Promise<Response> {
  const likeKey = `like:${imageId}:${actor.id}`;

  if (isPrelogin) {
    const actionId = String(body?.actionId || '');
    const createdAt = Number(body?.createdAt);
    if (desired !== true || !/^[A-Za-z0-9_-]{8,80}$/.test(actionId)) {
      return corsJson({ ok: false, error: 'Pre-login replay requires liked:true and a valid actionId' }, { status: 400 });
    }
    // 未来 createdAt 收紧（验证 CONCERN → 一并收紧）：仅容忍 60s 客户端时钟偏移
    if (!Number.isFinite(createdAt) || createdAt <= 0 || createdAt > Date.now() + 60 * 1000) {
      return corsJson({ ok: false, error: 'Pre-login replay requires a valid createdAt' }, { status: 400 });
    }
    // 24h 硬边界（lead 2026-12-15）：>=24h 即过期；23:59:59 仍有效；过期不自动执行
    if (Date.now() - createdAt >= ACTION_JOURNAL_TTL_SEC * 1000) {
      return corsJson(
        { ok: false, error: 'This saved like has expired — please tap the heart again.', expired: true },
        { status: 400 }
      );
    }
    const actionKey = `likeaction:${actor.id}:${actionId}`;
    const priorRaw = await kv.get(actionKey);
    if (priorRaw) {
      let prior: ActionJournal;
      try {
        prior = JSON.parse(priorRaw) as ActionJournal;
      } catch {
        return corsJson({ ok: false, error: 'actionId payload conflict' }, { status: 400 });
      }
      // journal 绑定校验（修复批 FAIL#3）：customerId + actionId + imageId + desiredLiked
      // + createdAt + expiresAt 全一致才可重放；改报 createdAt 一律 400 冲突。
      if (
        prior.imageId !== imageId ||
        prior.desiredLiked !== true ||
        prior.customerId !== actor.id ||
        prior.actionId !== actionId ||
        prior.createdAt !== createdAt ||
        prior.expiresAt !== prior.createdAt + ACTION_JOURNAL_TTL_SEC * 1000
      ) {
        return corsJson({ ok: false, error: 'actionId payload conflict' }, { status: 400 });
      }
      if (Date.now() >= prior.expiresAt) {
        return corsJson(
          { ok: false, error: 'This saved like has expired — please tap the heart again.', expired: true },
          { status: 400 }
        );
      }
      // 水位线判定与写回一律用 journal 内的 prior.createdAt（请求值已校验一致）
      const actionCreated = prior.createdAt;
      prior.attempts += 1;
      if (prior.status === 'done') {
        // 修复批 FAIL#1：done 分支修复前必须比对水位线——较新手动 unlike（水位线后移）
        // 后重放老动作，绝不恢复 like / 绝不 +1，只标记 stale。
        const watermark = await readWatermark(kv, imageId, actor.id);
        if (actionCreated < watermark) {
          prior.status = 'done';
          prior.result = 'stale';
          await saveJournal(kv, prior);
          return corsJson({ ok: true, liked: !!(await kv.get(likeKey)), count: await readCount(kv, imageId), replayed: true, stale: true });
        }
        // 重放/刷新/callback 重放：只读当前态；done=liked 但记录缺失（曾部分崩溃）→ 修复
        if (prior.result === 'liked' && !(await kv.get(likeKey))) {
          await kv.put(likeKey, '1');
          await addLikesIndex(kv, actor.id, imageId); // 缺口三：崩溃修复路径同步维护索引
          if (!prior.counted) {
            await writeCount(kv, imageId, (await readCount(kv, imageId)) + 1);
            prior.counted = true;
          }
        }
        await saveJournal(kv, prior);
        return corsJson({
          ok: true,
          liked: !!(await kv.get(likeKey)),
          count: await readCount(kv, imageId),
          replayed: true,
          ...(prior.result === 'stale' ? { stale: true } : {}),
        });
      }
      // status=processing：上次执行中断，按同一负载继续完成（counted 防重复计数）
      const watermark = await readWatermark(kv, imageId, actor.id);
      if (actionCreated < watermark) {
        prior.status = 'done';
        prior.result = 'stale';
        await saveJournal(kv, prior);
        return corsJson({ ok: true, liked: !!(await kv.get(likeKey)), count: await readCount(kv, imageId), stale: true });
      }
      let count = await readCount(kv, imageId);
      if (!(await kv.get(likeKey))) {
        await kv.put(likeKey, '1');
        await addLikesIndex(kv, actor.id, imageId); // 缺口三：中断续做路径同步维护索引
        if (!prior.counted) {
          count += 1;
          await writeCount(kv, imageId, count);
          prior.counted = true;
        }
      }
      prior.status = 'done';
      prior.result = 'liked';
      await saveJournal(kv, prior);
      await writeWatermark(kv, imageId, actor.id, Math.max(actionCreated, watermark));
      return corsJson({ ok: true, liked: !!(await kv.get(likeKey)), count: await readCount(kv, imageId) });
    }

    // 首次执行：较旧动作不得覆盖较新期望状态（如用户之后手动取消）
    const watermark = await readWatermark(kv, imageId, actor.id);
    const journal: ActionJournal = {
      actionId,
      customerId: actor.id,
      imageId,
      desiredLiked: true,
      createdAt,
      expiresAt: createdAt + ACTION_JOURNAL_TTL_SEC * 1000,
      status: 'processing',
      result: null,
      attempts: 1,
      counted: false,
      updatedAt: Date.now(),
    };
    if (createdAt < watermark) {
      journal.status = 'done';
      journal.result = 'stale';
      await saveJournal(kv, journal);
      return corsJson({ ok: true, liked: !!(await kv.get(likeKey)), count: await readCount(kv, imageId), stale: true });
    }
    await saveJournal(kv, journal); // processing 先行：中断后重放按同负载续做
    // 修复批 FAIL#2 —— actionId 并发去重：journal 落盘后回读校验属主 payload。
    // 同 actionId 并发首写（含冲突 payload）时，KV 单键 last-writer-wins 使两个
    // 写者回读到同一条 canonical journal；payload 不一致者放弃执行 → 只允许一个
    // 执行、一条 canonical journal。KV 无事务，极端真实并发仍以 journal 审计兜底
    // （诚实文档口径，不宣称分布式 exactly-once）。
    const ownedRaw = await kv.get(actionKey);
    let owned: ActionJournal | null = null;
    try {
      owned = ownedRaw ? (JSON.parse(ownedRaw) as ActionJournal) : null;
    } catch {
      owned = null;
    }
    if (
      !owned ||
      owned.imageId !== imageId ||
      owned.createdAt !== createdAt ||
      owned.customerId !== actor.id ||
      owned.actionId !== actionId
    ) {
      // 该 actionId 已被不同 payload 占用：本请求不执行任何 mutation
      return corsJson({ ok: false, error: 'actionId payload conflict' }, { status: 400 });
    }
    if (await kv.get(likeKey)) {
      // 已赞过：确认目标态即可，绝不 toggle 取消 / 不重复计数
      journal.status = 'done';
      journal.result = 'already';
      await saveJournal(kv, journal);
      await writeWatermark(kv, imageId, actor.id, Math.max(createdAt, watermark));
      return corsJson({ ok: true, liked: true, count: await readCount(kv, imageId) });
    }
    const count = await applyLike(kv, imageId, actor);
    journal.status = 'done';
    journal.result = 'liked';
    journal.counted = true;
    await saveJournal(kv, journal);
    await writeWatermark(kv, imageId, actor.id, Math.max(createdAt, watermark));
    return corsJson({ ok: true, liked: true, count });
  }

  const existing = await kv.get(likeKey);
  // 无 liked 字段 = 旧式 toggle；有 liked = 显式目标态（幂等）
  const target = desired === undefined ? !existing : desired;
  if (target !== !!existing) {
    const count = target ? await applyLike(kv, imageId, actor) : await applyUnlike(kv, imageId, actor);
    // 直接操作记服务端时间水位，阻止较旧预点赞动作覆盖较新状态
    await writeWatermark(kv, imageId, actor.id, Date.now());
    return corsJson({ ok: true, liked: target, count });
  }
  return corsJson({ ok: true, liked: target, count: await readCount(kv, imageId) });
};
