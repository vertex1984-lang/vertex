/**
 * 积分商城配置与数据助手（2026-12-11 积分兑换落地批，规则口径=领导 12.8 拍板，不可改）。
 *
 * KV key（SOCIAL_KV）：
 *   pointslog:{uid}:{ts}:{rand} = { delta, reason, ts }     —— 积分流水（delta 可正可负）
 *   ent:{uid}:{entId}           = 权益记录（type/title/code/minSpent/status/createdAt/…）
 *   redeemrate:{uid}:{yyyymm}   = 当月已兑换次数（≤ REDEEM_MONTHLY_LIMIT）
 *
 * 12 个月滚动过期：余额 = Σ(12 个月内 delta>0) − Σ(全部 delta<0)，读时按 ts 过滤。
 * 每单限一种积分权益：Shopify 折扣码 combinesWith 全关（见 _shopify.ts）。
 * 每月兑换上限 REDEEM_MONTHLY_LIMIT 次/账号（全档合并计数）。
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
  { type: 'freeship', cost: 80, title: 'Free shipping', desc: 'Free standard shipping on one order', kind: 'freeship' },
  { type: 'gift', cost: 500, title: 'Gift with order', desc: 'Matching pillowcase / storage bag, shipped with your order (1 per order)', kind: 'gift' },
  { type: 'vote', cost: 100, title: 'Wishlist boost', desc: '+5 wanted votes for a wishlist item', kind: 'vote' },
];

export const REDEEM_MONTHLY_LIMIT = 2;
/** 赚分月上限（社交行为口径；本批仅作常量与校验基础，赚分端后续批接入） */
export const EARN_MONTHLY_CAP = 500;
/** 注册奖励建议值（领导未拍板 → 默认关闭） */
export const SIGNUP_BONUS = 100;
export const SIGNUP_BONUS_ENABLED = false;

export const EXPIRY_WINDOW_MS = 365 * 24 * 3600 * 1000; // 12 个月滚动过期

export function tierByType(type: string): RedeemTier | undefined {
  return REDEEM_TIERS.find((t) => t.type === type);
}

export function monthKey(d = new Date()): string {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export interface PointEntry {
  delta: number;
  reason: string;
  ts: number;
}

/** 余额 = Σ(12 个月内正项) − Σ(全部负项)。entries = KV 列出的该账号全部流水 */
export function computeBalance(entries: PointEntry[], now = Date.now()): number {
  let balance = 0;
  for (const e of entries) {
    if (e.delta >= 0) {
      if (now - e.ts <= EXPIRY_WINDOW_MS) balance += e.delta;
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
