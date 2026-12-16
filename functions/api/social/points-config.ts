/**
 * 积分规则配置接口（2026-12-11 补充需求：赚分端后台配置化）。
 * ops-admin /points-rules 页 → 本接口 → KV `config:points-rules`，改完即时生效（发放逻辑每次读配置）。
 *
 * GET  /api/social/points-config → 当前生效配置（默认值合并后）+ 档位常量元数据
 * PUT  /api/social/points-config → 覆盖写入（sanitize 校验；只允许显式传入字段）
 * 鉴权：x-points-admin-secret；本地仅在 LOCAL_ADMIN_TEST_ENABLED=1 且 URL 为 loopback 时放行。
 * 未配 KV → 友好降级绝不 500。改配置不重置已发积分（流水不动）。
 */
import { corsJson, corsPreflight } from '../_cors';
import type { SocialEnv } from './_shared';
import {
  DEFAULT_POINTS_RULES,
  POINTS_CONFIG_KEY,
  getRulesConfig,
  sanitizeRulesPatch,
  pointsAdminAuthorized,
  type PointsRules,
  type PointsRuntimeEnv,
} from './_points';

interface Env extends SocialEnv, PointsRuntimeEnv {}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!pointsAdminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_KV) return corsJson({ ok: true, degraded: true, rules: DEFAULT_POINTS_RULES, defaults: DEFAULT_POINTS_RULES });
  const rules = await getRulesConfig(env.SOCIAL_KV);
  return corsJson({ ok: true, rules, defaults: DEFAULT_POINTS_RULES });
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  if (!pointsAdminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  const kv = env.SOCIAL_KV;
  if (!kv) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' }, { status: 200 });
  const body = (await request.json().catch(() => null)) as { rules?: unknown } | null;
  const patch = sanitizeRulesPatch(body?.rules as Partial<PointsRules>);
  if (Object.keys(patch).length === 0) {
    return corsJson({ ok: false, error: 'No valid rule fields provided' }, { status: 400 });
  }
  // 合并到现有配置（部分更新，不覆盖未传字段）
  const current = await getRulesConfig(kv);
  const merged: PointsRules = {
    ...current,
    ...patch,
    earn: { ...current.earn, ...(patch.earn || {}) },
    earnCaps: { ...current.earnCaps, ...(patch.earnCaps || {}) },
    ...(patch.tiers ? { tiers: patch.tiers } : {}),
  };
  await kv.put(POINTS_CONFIG_KEY, JSON.stringify(merged));
  return corsJson({ ok: true, rules: merged });
};
