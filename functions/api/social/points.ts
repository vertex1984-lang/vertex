import { corsJson, corsPreflight } from '../_cors';
import { verifySessionCookie, type SocialEnv } from './_shared';
import { effectiveTier, effectiveTiers, getRulesConfig, pointsEnabled } from './_points';
import {
  completeRedemption,
  failRedemption,
  findRedemption,
  getPointsOverview,
  reserveRedemption,
} from './_d1';
import { createFixedDiscountCode, createFreeShippingCode, shopifyUnavailable, type ShopifyEnv } from './_shopify';

interface Env extends SocialEnv, ShopifyEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!pointsEnabled(env)) return corsJson({ ok: false, disabled: true, error: 'Points & rewards are currently unavailable' });
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env);
  if (!session) return corsJson({ ok: false, error: 'Sign in required', needLogin: true }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, degraded: true, error: 'Points & rewards are temporarily unavailable' });

  const rules = await getRulesConfig(env.SOCIAL_KV);
  const overview = await getPointsOverview(env.SOCIAL_D1, session.uid);
  return corsJson({
    ok: true,
    ...overview,
    monthlyLimit: rules.redeemMonthlyLimit,
    tiers: effectiveTiers(rules),
    expiryNote: `Points expire ${rules.expiryMonths} months after they are earned.`,
    uid: session.uid.slice(0, 8),
    storage: 'd1',
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!pointsEnabled(env)) return corsJson({ ok: false, disabled: true, error: 'Points & rewards are currently unavailable' });
  // 2026-12-17 统一账号合并（lead + 策划窗口拍板）：买家侧积分写入暂停，等店主落地
  // uid→customerId 映射（店主文档 P2）。verifySessionCookie 垫片返回的 uid 现在是 Shopify
  // customerId（数字 ID），直接写 D1 会与店主的映射撞车。店主接入映射后删除下面这一行即恢复。
  // GET 只读不受影响；points-admin / points/earn 走 admin secret，属店主管理操作，不在本门范围。
  return corsJson(
    { ok: false, disabled: true, error: 'Points redemption is temporarily unavailable while account migration is in progress.' },
    { status: 503 },
  );
  // eslint-disable-next-line no-unreachable
  const session = await verifySessionCookie(request, env.SOCIAL_JWT_SECRET, env);
  if (!session) return corsJson({ ok: false, error: 'Sign in required', needLogin: true }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, degraded: true, error: 'Points & rewards are temporarily unavailable' });

  const rules = await getRulesConfig(env.SOCIAL_KV);
  const body = (await request.json().catch(() => null)) as { tier?: unknown; handle?: unknown; requestId?: unknown } | null;
  const tier = effectiveTier(rules, String(body?.tier || ''));
  if (!tier) return corsJson({ ok: false, error: 'Unknown reward tier' }, { status: 400 });
  const handle = String(body?.handle || '').trim().toLowerCase().slice(0, 120);
  if (tier.kind === 'vote' && !handle) return corsJson({ ok: false, error: 'Pick a wishlist item to boost' }, { status: 400 });
  const requestId = String(body?.requestId || '').trim();
  if (requestId && !/^[A-Za-z0-9:-]{8,100}$/.test(requestId)) {
    return corsJson({ ok: false, error: 'Invalid requestId' }, { status: 400 });
  }

  const reserved = await reserveRedemption(env.SOCIAL_D1, {
    customerId: session.uid,
    clientRequestId: requestId || undefined,
    tier,
    handle: handle || undefined,
    rules,
  });
  if (reserved.completed && reserved.entitlement) {
    return corsJson({ ok: true, entitlement: reserved.entitlement, balance: reserved.balance, monthRedeemed: reserved.monthRedeemed, requestId: reserved.clientRequestId });
  }
  if (reserved.status === 'failed') {
    return corsJson({ ok: false, error: reserved.error || 'Redemption failed', balance: reserved.balance, monthRedeemed: reserved.monthRedeemed, requestId: reserved.clientRequestId });
  }
  if (!reserved.requestDbId || !reserved.entitlement) {
    return corsJson({ ok: false, error: reserved.error || 'Redemption failed', balance: reserved.balance, monthRedeemed: reserved.monthRedeemed });
  }
  if (tier.kind !== 'coupon' && tier.kind !== 'freeship') {
    return corsJson({ ok: false, error: reserved.error || 'Redemption is still processing', requestId: reserved.clientRequestId });
  }

  const entitlement = reserved.entitlement;
  if (!env.SHOPIFY_ADMIN_SHOP || !env.SHOPIFY_ADMIN_CLIENT_ID || !env.SHOPIFY_ADMIN_CLIENT_SECRET) {
    await failRedemption(env.SOCIAL_D1, reserved.requestDbId, 'Shopify Admin API is not configured');
    return shopifyUnavailable();
  }

  const title = `Points reward — ${entitlement.title} (${session.uid.slice(0, 8)})`;
  const generated = entitlement.kind === 'coupon'
    ? await createFixedDiscountCode(env, {
        code: entitlement.code!,
        amount: entitlement.amount ?? tier.amount ?? 5,
        minSpent: entitlement.minSpent ?? tier.minSpent,
        title,
      })
    : await createFreeShippingCode(env, { code: entitlement.code!, title });
  if (!generated.ok || !generated.result?.nodeId) {
    const message = generated.errors?.[0] || 'Shopify did not return a discount node ID';
    await failRedemption(env.SOCIAL_D1, reserved.requestDbId, message);
    return corsJson({ ok: false, error: 'Discount code creation failed — points refunded, please try again later' });
  }

  await completeRedemption(env.SOCIAL_D1, reserved.requestDbId, generated.result.nodeId);
  const completed = await findRedemption(env.SOCIAL_D1, session.uid, reserved.clientRequestId!);
  return corsJson({
    ok: true,
    entitlement: completed?.entitlement,
    balance: completed?.balance,
    monthRedeemed: completed?.monthRedeemed,
    requestId: reserved.clientRequestId,
  });
};
