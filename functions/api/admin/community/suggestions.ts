/**
 * GET /api/admin/community/suggestions —— 建议管理列表（4C 步骤 f，方案 8.5D）。
 * ?drop=&status=&tag=&format=json|csv（CSV：UTF-8 BOM + CRLF，Excel 直开）。
 * pending 优先；含 ops 状态与采用记录。tag 筛选 = tags JSON LIKE（%{key}:"value"%）。
 * 鉴权与 /api/admin/* 完全一致（adminAuthorized）。
 */
import { corsJson, corsPreflight } from '../../_cors';
import { adminAuthorized, type BuyerApiEnv } from '../../_buyer';
import type { CommunityEnv } from '../../community/_http';
import { listSuggestionsForAdmin, type SuggestionRow } from '../../community/_community-d1';
import { publicAuthor } from '../../social/_comments-d1';

interface Env extends BuyerApiEnv, CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

function csvCell(v: unknown): string {
  // S-1：剥控制字符；以 = + - @ 或制表符开头的单元格前缀单引号，防 Excel 公式注入
  let s = String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows: SuggestionRow[]): string {
  const header = ['id', 'drop_id', 'status', 'ops_status', 'ops_note', 'customer_id', 'author_label', 'body', 'tags', 'inspire_r2_key', 'wishlist_handle', 'request_id', 'created_at'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push([
      r.id, r.drop_id, r.status, r.ops_status ?? '', r.ops_note ?? '', r.customer_id, publicAuthor(r.customer_id),
      r.body, r.tags, r.inspire_r2_key ?? '', r.wishlist_handle ?? '', r.request_id, String(r.created_at),
    ].map(csvCell).join(','));
  }
  // UTF-8 BOM（Excel 直开）+ CRLF（fromCharCode 避免 TS/转译层对 \u 转义的口径差异）
  return String.fromCharCode(0xfeff) + lines.join('\r\n') + '\r\n';
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  try {
    const url = new URL(request.url);
    const dropId = url.searchParams.get('drop') ?? undefined;
    const status = url.searchParams.get('status') ?? undefined;
    const tag = url.searchParams.get('tag') ?? undefined;
    const format = url.searchParams.get('format') ?? 'json';
    let rows = await listSuggestionsForAdmin(env.SOCIAL_D1, { dropId, status });
    if (tag) {
      const needle = `"${tag.toLowerCase().replace(/["%]/g, '')}"`;
      rows = rows.filter((r) => {
        try {
          const tags = JSON.parse(r.tags) as Record<string, string>;
          return Object.values(tags).some((v) => String(v).toLowerCase() === needle.replace(/"/g, ''));
        } catch {
          return false;
        }
      });
    }
    if (format === 'csv') {
      return new Response(toCsv(rows), {
        status: 200,
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const items = rows.map((r) => ({
      id: r.id,
      dropId: r.drop_id,
      status: r.status,
      opsStatus: r.ops_status ?? undefined,
      opsNote: r.ops_note ?? undefined,
      customerId: r.customer_id,
      authorLabel: publicAuthor(r.customer_id),
      body: r.body,
      tags: safeTags(r.tags),
      inspireR2Key: r.inspire_r2_key ?? undefined,
      wishlistHandle: r.wishlist_handle ?? undefined,
      requestId: r.request_id,
      createdAt: r.created_at,
      moderatedAt: r.moderated_at ?? undefined,
      moderatedBy: r.moderated_by ?? undefined,
    }));
    return corsJson({ ok: true, items, storage: 'd1' });
  } catch {
    return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  }
};

function safeTags(raw: string): Record<string, string> {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
