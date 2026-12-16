/**
 * 积分商城配置与数据助手（2026-12-11 积分兑换落地批，规则口径=领导 12.8 拍板，不可改）。
 *
 * KV key（SOCIAL_KV）：
 *   pointslog:{uid}:{ts}:{rand} = { delta, reason, ts }     —— 积分流水（delta 可正可负）
 *   ent:{uid}:{entId}           = 权益记录（type/title/code/minSpent/status/createdAt/…）
 *   redeemrate:{uid}:{yyyymm}   = 当月已兑换次数
 *
 * 现有 KV 账目仅供隔离测试。POINTS_ENABLED 未显式设为 1 时，所有发分和兑换入口关闭。
 * KV 读改写不具备事务性，正式启用前必须完成 D1 事务化和积分批次到期改造。
 */

export interface RedeemTier {
  type: string;
  cost: number;
  title: string;
  desc: string;
  /** coupon/freeship → Shopify 自动生成折扣码；gift → 人工随单寄出；vote → 心愿池助力 */
  kind: 'coupon' | 'freeship' | 'gift' | 'vote';
  /** 折扣码最低消费（美元字符串）；无门槛档为空 */
  minSpent?: string;
  /** 折扣金额 */
  amount?: number;
}

/** 兑换档位（数值=领导 12.8 拍板；免邮 80 分为建议价，领导可改此常量） */
export const REDEEM_TIERS: RedeemTier[] = [
  { type: 'coupon5', cost: 100, title: '$5 off coupon', desc: '$5 off your order · orders $30+', kind: 'coupon', minSpent: '30.00', amount: 5 },
  { type: 'coupon12', cost: 200, title: '$12 off coupon', desc: '$12 off your order · orders $60+', kind: 'coupon', minSpent: '60.00', amount: 12 },
  { type: 'freeship', cost: 80, title: 'Free shipping', desc: 'Free standard shipping on one order (2026-12-13 领导确认默认值 80 分)', kind: 'freeship' },
  { type: 'gift', cost: 500, title: 'Gift with order', desc: 'Matching pillowcase / storage bag, shipped with your order (1 per order)', kind: 'gift' },
  { type: 'vote', cost: 100, title: 'Wishlist boost', desc: '+5 wanted votes for a wishlist item', kind: 'vote' },
];

export interface PointsRuntimeEnv {
  POINTS_ENABLED?: string;
  SIGNUP_BONUS_ENABLED?: string;
  POINTS_ADMIN_SECRET?: string;
  LOCAL_ADMIN_TEST_ENABLED?: string;
}

export function pointsEnabled(env: PointsRuntimeEnv): boolean {
  return env.POINTS_ENABLED === '1';
}

export function localAdminTest(request: Request, env: PointsRuntimeEnv): boolean {
  if (env.LOCAL_ADMIN_TEST_ENABLED !== '1') return false;
  const hostname = new URL(request.url).hostname;
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

export function pointsAdminAuthorized(request: Request, env: PointsRuntimeEnv): boolean {
  const secret = env.POINTS_ADMIN_SECRET;
  if (secret && request.headers.get('x-points-admin-secret') === secret) return true;
  return localAdminTest(request, env);
}

export function tierByType(type: string): RedeemTier | undefined {
  return REDEEM_TIERS.find((t) => t.type === type);
}

export function monthKey(d = new Date()): string {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/* ============================================================================
 * 规则配置（2026-12-11 补充需求：赚分端后台配置化）。
 * KV `config:points-rules` = JSON 覆盖项；未配置 = DEFAULT_POINTS_RULES。
 * admin 后台（ops-admin /points-rules）经 points-config 接口写入，改完即时生效。
 * ========================================================================== */

export interface PointsRules {
  /** 各行为积分值（0 = 该行为不发分但保留配置位） */
  earn: Record<string, number>;
  /** 各行为每日/每标的封顶（可选；无键 = 无附加封顶） */
  earnCaps: Record<string, number>;
  /** 赚分月上限/账号 */
  earnMonthlyCap: number;
  /** 积分有效期（月，滚动过期） */
  expiryMonths: number;
  /** 兑换月上限/账号 */
  redeemMonthlyLimit: number;
  /** 注册奖励开关（独立于 earn.signup，便于一键停发） */
  signupBonusEnabled: boolean;
  /** 兑换档位（cost/amount/minSpent 后台可调；type/kind 固定） */
  tiers: Array<{ type: string; cost: number; minSpent?: string; amount?: number }>;
}

export const DEFAULT_POINTS_RULES: PointsRules = {
  earn: {
    signup: 50, // 2026-12-13 领导确认默认值，后台 /points-rules 可改
    first_order: 200,
    referral: 150, // 2026-12-13 领导确认默认值（双方）
    ugc_approved: 50,
    ugc_like_milestone: 10, // 每满 10 赞加 10
    review: 20,
    scene_review: 20, // ❓待领导确认
    comment: 5,
    like: 0, // 防刷，不给分
  },
  earnCaps: {
    ugc_like_milestone: 30, // 每帖封顶 +30
    comment: 20, // 每日封顶 20
  },
  earnMonthlyCap: 500,
  expiryMonths: 12,
  redeemMonthlyLimit: 2,
  signupBonusEnabled: false,
  tiers: [
    { type: 'coupon5', cost: 100, minSpent: '30.00', amount: 5 },
    { type: 'coupon12', cost: 200, minSpent: '60.00', amount: 12 },
    { type: 'freeship', cost: 80 },
    { type: 'gift', cost: 500 },
    { type: 'vote', cost: 100 },
  ],
};

export function effectiveTier(rules: PointsRules, type: string): RedeemTier | undefined {
  const meta = tierByType(type);
  const cfg = rules.tiers.find((tier) => tier.type === type);
  if (!meta || !cfg) return undefined;
  return {
    ...meta,
    cost: cfg.cost,
    minSpent: cfg.minSpent ?? meta.minSpent,
    amount: cfg.amount ?? meta.amount,
  };
}

export function effectiveTiers(rules: PointsRules): RedeemTier[] {
  return rules.tiers.map((tier) => effectiveTier(rules, tier.type)).filter((tier): tier is RedeemTier => Boolean(tier));
}

export const POINTS_CONFIG_KEY = 'config:points-rules';

/** 读规则配置（KV 覆盖项浅合并默认值；坏数据回默认） */
export async function getRulesConfig(kv?: KVNamespace): Promise<PointsRules> {
  if (!kv) return DEFAULT_POINTS_RULES;
  try {
    const raw = await kv.get(POINTS_CONFIG_KEY);
    if (!raw) return DEFAULT_POINTS_RULES;
    const patch = JSON.parse(raw) as Partial<PointsRules>;
    return {
      ...DEFAULT_POINTS_RULES,
      ...patch,
      earn: { ...DEFAULT_POINTS_RULES.earn, ...(patch.earn || {}) },
      earnCaps: { ...DEFAULT_POINTS_RULES.earnCaps, ...(patch.earnCaps || {}) },
      tiers: Array.isArray(patch.tiers) && patch.tiers.length > 0 ? patch.tiers : DEFAULT_POINTS_RULES.tiers,
    };
  } catch {
    return DEFAULT_POINTS_RULES;
  }
}

/** 校验后台提交的配置（防脏数据写坏发放逻辑） */
export function sanitizeRulesPatch(patch: Partial<PointsRules> | null | undefined): Partial<PointsRules> {
  if (!patch || typeof patch !== 'object') return {};
  const out: Partial<PointsRules> = {};
  if (patch.earn && typeof patch.earn === 'object') {
    const earn: Record<string, number> = {};
    for (const [k, v] of Object.entries(patch.earn)) {
      const n = Math.floor(Number(v));
      if (/^[a-z_]{2,40}$/.test(k) && Number.isFinite(n) && n >= 0 && n <= 10000) earn[k] = n;
    }
    if (Object.keys(earn).length > 0) out.earn = earn;
  }
  if (patch.earnCaps && typeof patch.earnCaps === 'object') {
    const caps: Record<string, number> = {};
    for (const [k, v] of Object.entries(patch.earnCaps)) {
      const n = Math.floor(Number(v));
      if (/^[a-z_]{2,40}$/.test(k) && Number.isFinite(n) && n >= 0) caps[k] = n;
    }
    if (Object.keys(caps).length > 0) out.earnCaps = caps;
  }
  for (const key of ['earnMonthlyCap', 'expiryMonths', 'redeemMonthlyLimit'] as const) {
    const n = Math.floor(Number((patch as Record<string, unknown>)[key]));
    if (Number.isFinite(n) && n > 0) (out as Record<string, number>)[key] = n;
  }
  if (typeof patch.signupBonusEnabled === 'boolean') out.signupBonusEnabled = patch.signupBonusEnabled;
  if (Array.isArray(patch.tiers)) {
    const allowedTypes = new Set(REDEEM_TIERS.map((tier) => tier.type));
    const tiers = patch.tiers.flatMap((t) => {
      const type = String(t?.type || '');
      const cost = Number(t?.cost);
      const minSpent = t?.minSpent !== undefined ? String(t.minSpent) : undefined;
      const amount = t?.amount !== undefined ? Number(t.amount) : undefined;
      if (!allowedTypes.has(type) || !Number.isInteger(cost) || cost < 1 || cost > 1000000) return [];
      if (minSpent !== undefined && (!/^\d+(\.\d{1,2})?$/.test(minSpent) || Number(minSpent) > 1000000)) return [];
      if (amount !== undefined && (!Number.isFinite(amount) || amount <= 0 || amount > 10000)) return [];
      return [{
        type,
        cost,
        ...(minSpent !== undefined ? { minSpent } : {}),
        ...(amount !== undefined ? { amount } : {}),
      }];
    });
    if (tiers.length > 0) out.tiers = tiers;
  }
  return out;
}

export interface PointEntry {
  delta: number;
  reason: string;
  ts: number;
}

/** 余额 = Σ(有效期窗口内正项) − Σ(全部负项)。entries = KV 列出的该账号全部流水；expiryMonths 后台可调（默认 12） */
export function computeBalance(entries: PointEntry[], now = Date.now(), expiryMonths = 12): number {
  const windowMs = expiryMonths * 30 * 24 * 3600 * 1000;
  let balance = 0;
  for (const e of entries) {
    if (e.delta >= 0) {
      if (now - e.ts <= windowMs) balance += e.delta;
    } else {
      balance += e.delta;
    }
  }
  return balance;
}

/** 生成可读折扣码：MKPTS-XXXXXX（大写字母数字，去易混淆字符） */
export function generateCode(prefix = 'MKPTS'): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  const buf = new Uint8Array(6);
  crypto.getRandomValues(buf);
  for (const b of buf) s += alphabet[b % alphabet.length];
  return `${prefix}-${s}`;
}

/** KV list 全量拉取该 uid 流水（分页游标；账号级数据量小，500/页足够） */
export async function listEntries(kv: KVNamespace, uid: string): Promise<PointEntry[]> {
  const out: PointEntry[] = [];
  let cursor: string | undefined;
  do {
    const page = await kv.list({ prefix: `pointslog:${uid}:`, cursor, limit: 500 });
    for (const k of page.keys) {
      const raw = await kv.get(k.name);
      if (!raw) continue;
      try {
        const rec = JSON.parse(raw) as PointEntry;
        if (typeof rec.delta === 'number') out.push(rec);
      } catch {
        // 脏数据跳过
      }
    }
    cursor = page.list_complete ? undefined : (page as { cursor?: string }).cursor;
  } while (cursor);
  out.sort((a, b) => b.ts - a.ts);
  return out;
}

export interface AwardResult {
  ok: boolean;
  error?: string;
  awarded?: number;
  balance?: number;
  idempotent?: boolean;
}

/**
 * 按行为发放积分（幂等 + 封顶，2026-12-11 补充需求）。
 * 幂等：earngrant:{uid}:{action}:{sourceId} 唯一键（同账号同行为同标的只发 1 次，
 *       沿用 couponGrants hash+reason+sourceId 模式；sourceId 缺省 = 恒定值 'once' → 终身 1 次）。
 * 封顶：earnCaps[action]（如 ugc_like_milestone 每帖 30 / comment 每日 20，由调用方传 scopeId 区分标的）。
 * 返回：ok=false 时附 error；idempotent=true 表示重复触发已发放过（本次不重复加分）。
 */
export async function awardAction(
  kv: KVNamespace,
  uid: string,
  action: string,
  opts: { sourceId?: string; scopeId?: string } = {},
  now = Date.now()
): Promise<AwardResult> {
  const rules = await getRulesConfig(kv);
  const value = rules.earn[action];
  if (value === undefined) return { ok: false, error: `Unknown action: ${action}` };
  if (value <= 0) return { ok: false, error: `Action ${action} awards 0 points` };

  const scopeId = opts.scopeId ?? 'once';
  const idemKey = `earngrant:${uid}:${action}:${opts.sourceId ?? scopeId}`;
  if (await kv.get(idemKey)) return { ok: false, idempotent: true, error: 'Already awarded for this action' };

  // 行为封顶：earnCaps[action]。语义分两档（2026-12-13 G1 落地）：
  //   comment = 每日封顶（只统计当天同 action 正项）
  //   其他（如 ugc_like_milestone）= 按 scopeId 生命周期封顶（统计同 action + 同 scopeId 正项）
  const cap = rules.earnCaps[action];
  if (cap !== undefined) {
    const entries = await listEntries(kv, uid);
    const daily = action === 'comment';
    const scope = opts.scopeId ?? 'once';
    const scopeEarned = entries
      .filter((e) => {
        const me = e as PointEntry & { action?: string; scope?: string };
        if (me.action !== action || me.delta <= 0) return false;
        if (daily) return now - me.ts <= 24 * 3600 * 1000; // 每日封顶：只统计当天
        return me.scope === scope; // 生命周期封顶：同 scopeId
      })
      .reduce((s, e) => s + e.delta, 0);
    if (scopeEarned + value > cap) {
      return { ok: false, error: `Cap reached for ${action} (${scopeEarned}/${cap})` };
    }
  }

  // 赚分月上限
  const mkey = monthKey(new Date(now));
  const monthEarned = Number((await kv.get(`earnrate:${uid}:${mkey}`)) || 0);
  if (monthEarned + value > rules.earnMonthlyCap) {
    return { ok: false, error: `Monthly earn cap reached (${monthEarned}/${rules.earnMonthlyCap})` };
  }

  const entryId = `${now}-${Math.floor(Math.random() * 1e6)}`;
  const entry: PointEntry & { action: string; scope: string } = {
    delta: value,
    reason: `Earned: ${action}${opts.sourceId ? ` (${opts.sourceId.slice(0, 40)})` : ''}`,
    ts: now,
    action,
    scope: opts.scopeId ?? 'once',
  };
  await kv.put(`pointslog:${uid}:${entryId}`, JSON.stringify(entry));
  await kv.put(idemKey, '1', { expirationTtl: 400 * 86400 }); // 幂等键 13 个月（长于积分有效期，防重复领）
  await kv.put(`earnrate:${uid}:${mkey}`, String(monthEarned + value));
  return { ok: true, awarded: value };
}
