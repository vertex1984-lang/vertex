/**
 * 积分商城（2026-12-11 积分兑换落地批）。
 *
 * GET  /api/social/points                → 登录态概览：余额（12 个月滚动）/ 流水（近 50）/ 权益列表 / 当月已兑换次数 / 档位配置
 * POST /api/social/points  { tier, handle? } → 兑换：
 *     coupon/freeship → 扣分 + Shopify Admin API 生成真折扣码（MKPTS- 前缀）回写权益
 *     gift            → 扣分 + 权益（status: manual-pending，人工随单寄出）
 *     vote            → 扣分 + 权益 + 心愿池助力计数（wishvote:{handle}，+5；对接真实心愿池待领导口径）
 *     校验：登录态 → 档位合法 → 余额充足（12 个月滚动口径）→ 当月兑换 ≤2 次 → 扣分 → 生成/落权益
 *     幂等：entId = {type}:{yyyymm}:{rand}（券可多次但受月限）；防并发 = 扣分先行 + 月限计数（千人级窗口可接受，与 like 同口径）
 * 未登录 → 401 needLogin；SOCIAL_KV / SHOPIFY_* 缺失 → 友好降级，绝不 500。
 */
import { corsJson, corsPreflight } from '../_cors';
import { verifySessionCookie, type SocialEnv } from './_shared';
import {
  REDEEM_TIERS,
  tierByType,
  monthKey,
  computeBalance,
  generateCode,
  listEntries,
  getRulesConfig,
  type PointEntry,
  type RedeemTier,
} from './_points';
import { createFixedDiscountCode, createFreeShippingCode, shopifyUnavailable, type ShopifyEnv } from './_shopify';

interface Env extends SocialEnv, ShopifyEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

function maskUid(uid: string): string {
  return uid.slice(0, 8);
}

/** 配置档位（cost/amount/minSpent 后台可调）× 代码档位元数据（title/desc/kind 固定）合并 */
function effectiveTiers(rules: { tiers: Array<{ type: string; cost: number; minSpent?: string; amount?: number }> }): Array<RedeemTier & { cost: number; minSpent?: string; amount?: number }> {
  return rules.tiers.map((cfg) => {
    const meta = tierByType(cfg.type);
    return {
      type: cfg.type,
      kind: meta?.kind ?? 'coupon',
      title: meta?.title ?? cfg.type,
      desc: meta?.desc ?? '',
      cost: cfg.cost,
      minSpent: cfg.minSpent ?? meta?.minSpent,
      amount: cfg.amount ?? meta?.amount,
    };
  });
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET);
  if (!session) return corsJson({ ok: false, error: 'Sign in required', needLogin: true }, { status: 401 });
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: true, degraded: true, balance: 0, log: [], entitlements: [], monthRedeemed: 0, tiers: REDEEM_TIERS });
  const rules = await getRulesConfig(kv);
  const tiers = effectiveTiers(rules);

  const entries = await listEntries(kv, session.uid);
  const balance = computeBalance(entries, Date.now(), rules.expiryMonths);

  // 权益列表（ent:{uid}:* 倒序）
  const ents: Array<Record<string, unknown>> = [];
  let cursor: string | undefined;
  do {
    const page = await kv.list({ prefix: `ent:${session.uid}:`, cursor, limit: 500 });
    for (const k of page.keys) {
      const raw = await kv.get(k.name);
      if (!raw) continue;
      try {
        ents.push(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        // 脏数据跳过
      }
    }
    cursor = page.list_complete ? undefined : (page as { cursor?: string }).cursor;
  } while (cursor);
  ents.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));

  const monthRedeemed = Number((await kv.get(`redeemrate:${session.uid}:${monthKey()}`)) || 0);

  return corsJson({
    ok: true,
    balance,
    log: entries.slice(0, 50),
    entitlements: ents,
    monthRedeemed,
    monthlyLimit: rules.redeemMonthlyLimit,
    tiers,
    expiryNote: `Points expire ${rules.expiryMonths} months after they are earned.`,
    uid: maskUid(session.uid),
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET);
  if (!session) return corsJson({ ok: false, error: 'Sign in required', needLogin: true }, { status: 401 });
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });
  const rules = await getRulesConfig(kv);

  const body = (await request.json().catch(() => null)) as { tier?: unknown; handle?: unknown } | null;
  const tierCfg = rules.tiers.find((t) => t.type === String(body?.tier || ''));
  if (!tierCfg) return corsJson({ ok: false, error: 'Unknown reward tier' }, { status: 400 });
  const tier = { ...tierCfg, ...tierByType(tierCfg.type), cost: tierCfg.cost } as RedeemTier & { cost: number };
  const handle = String(body?.handle || '').trim().toLowerCase().slice(0, 120);
  if (tier.kind === 'vote' && !handle) {
    return corsJson({ ok: false, error: 'Pick a wishlist item to boost' }, { status: 400 });
  }

  const now = Date.now();
  const mkey = monthKey(new Date(now));

  // 当月兑换上限（后台可调，全档合并）
  const monthRedeemed = Number((await kv.get(`redeemrate:${session.uid}:${mkey}`)) || 0);
  if (monthRedeemed >= rules.redeemMonthlyLimit) {
    return corsJson({ ok: false, error: `Monthly redemption limit reached (${rules.redeemMonthlyLimit}/month)` }, { status: 200 });
  }

  // 余额（滚动过期口径，有效期月数后台可调）
  const entries = await listEntries(kv, session.uid);
  const balance = computeBalance(entries, now, rules.expiryMonths);
  if (balance < tier.cost) {
    return corsJson({ ok: false, error: `Not enough points — you have ${balance}, this costs ${tier.cost}` }, { status: 200 });
  }

  // 1) 先扣分（流水负项）
  const spendEntId = `${now}-${Math.floor(Math.random() * 1e6)}`;
  const spend: PointEntry = { delta: -tier.cost, reason: `Redeem: ${tier.title}`, ts: now };
  await kv.put(`pointslog:${session.uid}:${spendEntId}`, JSON.stringify(spend));

  // 1b) 双花防护：扣分后复算余额，为负 = 并发窗口超额 → 补偿回滚（删本条扣分流水 + 回退月限）
  const postEntries = await listEntries(kv, session.uid);
  const postBalance = computeBalance(postEntries, now, rules.expiryMonths);
  if (postBalance < 0) {
    await kv.delete(`pointslog:${session.uid}:${spendEntId}`);
    await kv.put(`redeemrate:${session.uid}:${mkey}`, String(monthRedeemed));
    return corsJson({ ok: false, error: `Not enough points — you have ${Math.max(0, postBalance + tier.cost)}, this costs ${tier.cost}` }, { status: 200 });
  }

  // 2) 月限计数
  await kv.put(`redeemrate:${session.uid}:${mkey}`, String(monthRedeemed + 1));

  // 3) 生成权益
  const entId = `${tier.type}:${mkey}:${Math.floor(Math.random() * 1e6)}`;
  const entKey = `ent:${session.uid}:${entId}`;

  if (tier.kind === 'coupon' || tier.kind === 'freeship') {
    // Shopify 真折扣码（未配置 → 返还扣分，绝不吞分）
    if (!env.SHOPIFY_ADMIN_SHOP || !env.SHOPIFY_ADMIN_CLIENT_ID || !env.SHOPIFY_ADMIN_CLIENT_SECRET) {
      await kv.put(`pointslog:${session.uid}:${spendEntId}`, JSON.stringify({ ...spend, delta: tier.cost, reason: `Refund: redeem unavailable (${tier.title})`, ts: now }));
      await kv.put(`redeemrate:${session.uid}:${mkey}`, String(monthRedeemed));
      return shopifyUnavailable();
    }
    const code = generateCode(tier.kind === 'coupon' ? 'MKPTS' : 'MKSHIP');
    const title = `Points reward — ${tier.title} (${maskUid(session.uid)})`;
    const gen = tier.kind === 'coupon'
      ? await createFixedDiscountCode(env, { code, amount: tier.amount ?? 5, minSpent: tier.minSpent, title })
      : await createFreeShippingCode(env, { code, title });
    if (!gen.ok) {
      console.error('[points] 折扣码生成失败，返还积分', gen.errors);
      await kv.put(`pointslog:${session.uid}:${spendEntId}`, JSON.stringify({ ...spend, delta: tier.cost, reason: `Refund: code generation failed (${tier.title})`, ts: now }));
      await kv.put(`redeemrate:${session.uid}:${mkey}`, String(monthRedeemed));
      return corsJson({ ok: false, error: 'Discount code creation failed — points refunded, please try again later', detail: gen.errors?.[0] }, { status: 200 });
    }
    const ent = {
      id: entId,
      uid: session.uid,
      type: tier.type,
      kind: tier.kind,
      title: tier.title,
      code,
      minSpent: tier.minSpent ?? '0.00',
      amount: tier.amount ?? 0,
      status: 'active',
      expiresAt: new Date(now + 90 * 24 * 3600 * 1000).toISOString(),
      createdAt: new Date(now).toISOString(),
    };
    await kv.put(entKey, JSON.stringify(ent));
    return corsJson({ ok: true, entitlement: ent, balance: balance - tier.cost, monthRedeemed: monthRedeemed + 1 });
  }

  if (tier.kind === 'gift') {
    const ent = {
      id: entId,
      uid: session.uid,
      type: tier.type,
      kind: tier.kind,
      title: tier.title,
      status: 'manual-pending',
      note: 'Shipped with your next order by our team.',
      createdAt: new Date(now).toISOString(),
    };
    await kv.put(entKey, JSON.stringify(ent));
    return corsJson({ ok: true, entitlement: ent, balance: balance - tier.cost, monthRedeemed: monthRedeemed + 1 });
  }

  // vote：心愿池助力（KV 计数，+5；与真实心愿池的对接口径待领导确认，先独立计数不污染静态池）
  if (tier.kind === 'vote') {
    const vkey = `wishvote:${handle}`;
    const cur = Number((await kv.get(vkey)) || 0);
    await kv.put(vkey, String(cur + 5), { expirationTtl: 180 * 86400 });
    const ent = {
      id: entId,
      uid: session.uid,
      type: tier.type,
      kind: tier.kind,
      title: tier.title,
      handle,
      boost: 5,
      status: 'applied',
      createdAt: new Date(now).toISOString(),
    };
    await kv.put(entKey, JSON.stringify(ent));
    return corsJson({ ok: true, entitlement: ent, balance: balance - tier.cost, monthRedeemed: monthRedeemed + 1 });
  }

  return corsJson({ ok: false, error: 'Unknown tier kind' }, { status: 400 });
};
