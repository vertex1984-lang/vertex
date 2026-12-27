/**
 * GET /api/admin/community/theme-summary —— 按主题需求汇总（4C 步骤 f，方案 8.5D）。
 * ?drop=next-01：主建议/回复分开统计 + 标签流行度（productType/room/color/material/size，
 * 仅统计 approved 建议的 tags JSON）+ 精选/采用记录。行数 ≤200 量级，JS 侧聚合。
 * 鉴权与 /api/admin/* 完全一致。
 */
import { corsJson, corsPreflight } from '../../_cors';
import { adminAuthorized, type BuyerApiEnv } from '../../_buyer';
import type { CommunityEnv } from '../../community/_http';
import { listSuggestionsForAdmin, themeCounts } from '../../community/_community-d1';

interface Env extends BuyerApiEnv, CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

const TAG_KEYS = ['productType', 'room', 'color', 'material', 'size'] as const;

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  try {
    const drop = new URL(request.url).searchParams.get('drop') ?? 'next-01';
    const rows = await listSuggestionsForAdmin(env.SOCIAL_D1, { dropId: drop });
    const approved = rows.filter((r) => r.status === 'approved');
    const popularity: Record<string, Record<string, number>> = {};
    for (const key of TAG_KEYS) popularity[key] = {};
    for (const r of approved) {
      let tags: Record<string, string> = {};
      try {
        const parsed = JSON.parse(r.tags);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) tags = parsed;
      } catch {
        /* 容错 */
      }
      for (const key of TAG_KEYS) {
        const v = tags[key];
        if (v) popularity[key][v] = (popularity[key][v] || 0) + 1;
      }
    }
    // 排序：流行度降序
    const sorted: Record<string, Array<{ value: string; count: number }>> = {};
    for (const key of TAG_KEYS) {
      sorted[key] = Object.entries(popularity[key])
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count);
    }
    const counts = await themeCounts(env.SOCIAL_D1, drop);
    const featured = approved.filter((r) => r.ops_status === 'selected');
    return corsJson({
      ok: true,
      drop,
      suggestionCount: counts.suggestionCount,
      replyCount: counts.replyCount,
      approvedCount: approved.length,
      pendingCount: rows.filter((r) => r.status === 'pending').length,
      tagPopularity: sorted,
      selected: featured.map((r) => ({ id: r.id, body: r.body, opsNote: r.ops_note, customerId: r.customer_id })),
    });
  } catch {
    return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  }
};
