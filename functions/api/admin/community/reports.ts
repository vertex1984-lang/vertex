/**
 * GET    /api/admin/community/reports —— 内容举报列表（4C 步骤 g；?status=open|resolved|dismissed，open 优先）。
 * POST   同路由 —— 处置：{ id, action: 'resolve' | 'dismiss', note?, moderator }
 *        （+ 可选对被举报内容直接执行 moderate 动作由运营在 VPS Admin 界面另行调用）。
 * 鉴权与审计口径与 /api/admin/* 一致（adminAuthorized + public_api_audit 同批）。
 */
import { corsJson, corsPreflight } from '../../_cors';
import { publicAuditStatement, publicError, readJsonBody, adminAuthorized, type BuyerApiEnv } from '../../_buyer';
import type { CommunityEnv } from '../../community/_http';
import { listReportsForAdmin, resolveCommunityReportStatement } from '../../community/_community-d1';

interface Env extends BuyerApiEnv, CommunityEnv {}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  try {
    const status = new URL(request.url).searchParams.get('status') ?? undefined;
    const rows = await listReportsForAdmin(env.SOCIAL_D1, { status });
    return corsJson({
      ok: true,
      items: rows.map((r) => ({
        id: r.id,
        targetType: r.target_type,
        targetId: r.target_id,
        reporterCustomerId: r.reporter_customer_id,
        reason: r.reason,
        status: r.status,
        createdAt: r.created_at,
        resolvedAt: r.resolved_at ?? undefined,
        resolvedBy: r.resolved_by ?? undefined,
        resolutionNote: r.resolution_note ?? undefined,
      })),
      storage: 'd1',
    });
  } catch {
    return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const body = await readJsonBody(request);
    const id = typeof body.id === 'string' ? body.id : '';
    const action = typeof body.action === 'string' ? body.action : '';
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 500) : null;
    const moderator = typeof body.moderator === 'string' && body.moderator.trim() ? body.moderator.trim().slice(0, 64) : 'admin';
    if (!id || (action !== 'resolve' && action !== 'dismiss')) {
      return corsJson({ ok: false, error: 'id and action (resolve|dismiss) are required' }, { status: 400 });
    }
    const reportStatus: 'resolved' | 'dismissed' = action === 'resolve' ? 'resolved' : 'dismissed';
    const now = Date.now();
    // D-7：先查举报是否存在——不存在 → 404 且不写 accepted 审计（零副作用）
    const reportCheck = await env.SOCIAL_D1
      .prepare(`SELECT id FROM community_reports WHERE id = ? AND status = 'open'`)
      .bind(id)
      .first();
    if (!reportCheck) return corsJson({ ok: false, error: 'Report not found (or already handled)' }, { status: 404 });
    const statements = [
      resolveCommunityReportStatement(env.SOCIAL_D1, id, reportStatus, moderator, note, now),
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: `community.report_${action}`,
        entityType: 'community_report',
        entityId: id,
        outcome: 'accepted',
        metadata: { moderator, note },
      }),
    ];
    const results = await env.SOCIAL_D1.batch(statements);
    const changed = (results[0]?.meta as { changes?: number } | undefined)?.changes ?? 0;
    if (changed === 0) return corsJson({ ok: false, error: 'Report not found (or already handled)' }, { status: 404 });
    return corsJson({ ok: true, id, action, moderatedBy: moderator, audited: true });
  } catch (error) {
    return publicError(error);
  }
};
