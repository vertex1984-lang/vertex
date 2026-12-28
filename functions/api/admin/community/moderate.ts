/**
 * POST /api/admin/community/moderate —— Community 帖审核操作（4B 步骤 c，方案 7.5）。
 * 鉴权与审计口径与现有 /api/admin/* 一致（adminAuthorized + public_api_audit 同批）。
 * body: { id, action: 'approve' | 'reject' | 'request_changes' | 'unpublish' | 'delete',
 *         moderator, note? }
 * - approve → approved（=Published，公开；图片随批 approved）；
 * - reject / request_changes → rejected（note 必填，写回 rejection_note 供"我的内容"展示；
 *   图片保持 pending 供作者重投）；
 * - unpublish → unpublished（下架，图片随批 removed）；
 * - delete → deleted（删除，图片随批 removed；R2 对象随批 best-effort 删除——F4，
 *   删除失败不阻塞主操作、读路由已 404，由孤儿清理脚本兜底）。
 * 已 deleted 的帖不可再审核（顺手项 6）；moderator 限长 ≤64（顺手项 6）。
 * 操作、图片状态同步、审核流水（community_moderation_audit）与 public_api_audit 同一 D1 batch。
 */
import { corsJson, corsPreflight } from '../../_cors';
import { publicAuditStatement, publicError, readJsonBody, adminAuthorized, type BuyerApiEnv } from '../../_buyer';
import type { CommunityEnv } from '../../community/_http';
import {
  moderationAuditStatement,
  moderatePostStatement,
  setImageStatusForPostStatement,
  type CommunityModerateAction,
} from '../../community/_community-d1';

interface Env extends BuyerApiEnv, CommunityEnv {
  /** 可选部署变量：community_approved 服务端 GA 上报（未配静默跳过） */
  GA_MEASUREMENT_ID?: string;
  GA_API_SECRET?: string;
}

const ACTIONS: readonly CommunityModerateAction[] = ['approve', 'reject', 'request_changes', 'unpublish', 'delete'];

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    const body = await readJsonBody(request);
    const id = typeof body.id === 'string' ? body.id : '';
    const action = typeof body.action === 'string' ? (body.action as CommunityModerateAction) : ('' as CommunityModerateAction);
    const moderator = typeof body.moderator === 'string' && body.moderator.trim() ? body.moderator.trim().slice(0, 64) : 'admin';
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 500) : null;
    if (!id || !ACTIONS.includes(action)) {
      return corsJson({ ok: false, error: 'id and action (approve|reject|request_changes|unpublish|delete) are required' }, { status: 400 });
    }
    if ((action === 'reject' || action === 'request_changes') && !note) {
      return corsJson({ ok: false, error: 'note is required for reject/request_changes (shown to the author)' }, { status: 400 });
    }
    const now = Date.now();
    // 验收复测 4：先查状态——不存在 / 已 deleted 的帖整批不执行（图片不被改成 approved、
    // 不写 accepted 审计）
    const { getPostById, listProductsForPost } = await import('../../community/_community-d1');
    const target = await getPostById(env.SOCIAL_D1, id);
    if (!target || target.status === 'deleted') {
      return corsJson({ ok: false, error: 'Post not found (deleted posts cannot be moderated)' }, { status: 404 });
    }
    // 图片状态随帖同步——建议：只改 inspire_r2_key 对应的那一行（复测修正：不按 post_id 整批，
    // 防止旧 removed 图跟着 approve 一起复活）
    const imageStatus: 'approved' | 'removed' | 'pending' =
      action === 'approve' ? 'approved' : action === 'unpublish' || action === 'delete' ? 'removed' : 'pending';
    // Verified purchase（4B 步骤 e，approve 时第二次重算）：Admin API 失败不阻塞审核，
    // 结果保持提交时值（降级诚实，metadata 记录原因）
    let verifiedStatements: D1PreparedStatement[] = [];
    let verificationMeta: Record<string, unknown> = { moderator, note };
    if (action === 'approve') {
      try {
        const { verifyPostOrders, verificationStatements: buildStatements } = await import('../../community/_verified');
        const products = await listProductsForPost(env.SOCIAL_D1, id);
        if (products.some((p) => p.relation === 'exact')) {
          const result = await verifyPostOrders(env, target.customer_id, id);
          // 顺手项 1：核验出错（Admin 未配置/网络/GraphQL 错）→ 不下发核验语句，
          // 保持提交时的 verified 值，绝不出错把 verified=1 改写成 0
          if (!(result.postVerified === false && result.error)) {
            verifiedStatements = buildStatements(env.SOCIAL_D1, id, products, result, now);
          }
          verificationMeta = { moderator, note, verified: result.postVerified, error: result.error, matched: result.matched };
        }
      } catch (e) {
        verificationMeta = { moderator, note, verifiedError: (e as Error).message?.slice(0, 200) };
      }
    }
    const statements = [
      moderatePostStatement(env.SOCIAL_D1, id, action, moderator, note, now),
      setImageStatusForPostStatement(env.SOCIAL_D1, id, imageStatus),
      // 4C 复测：建议图联动只改 inspire_r2_key 对应行（不整批恢复旧 removed 图）
      ...(await import('../../community/_community-d1').then((m) => {
        return [m.setSuggestionInspireImageStatusStatement(env.SOCIAL_D1, id, null, imageStatus)];
      }).catch(() => [])),
      ...verifiedStatements,
      // 审核专属流水 + public_api_audit（操作人/动作/对象/结果）同批
      moderationAuditStatement(env.SOCIAL_D1, id, action, moderator, note, now),
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: `community.${action}`,
        entityType: 'community_post',
        entityId: id,
        outcome: 'accepted',
        metadata: verificationMeta,
      }),
    ];
    const results = await env.SOCIAL_D1.batch(statements);
    const changed = (results[0]?.meta as { changes?: number } | undefined)?.changes ?? 0;
    if (changed === 0) return corsJson({ ok: false, error: 'Post not found (deleted posts cannot be moderated)' }, { status: 404 });
    // community_approved 服务端上报（4C h，lead 裁决：GA Measurement Protocol，env 未配静默跳过）。
    // 可选部署变量：GA_MEASUREMENT_ID + GA_API_SECRET（docs §8 可选部署变量；不写进必配项）。
    if (action === 'approve' && env.GA_MEASUREMENT_ID && env.GA_API_SECRET) {
      try {
        const mpUrl = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(env.GA_MEASUREMENT_ID)}&api_secret=${encodeURIComponent(env.GA_API_SECRET)}`;
        await fetch(mpUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: 'server-side',
            events: [{ name: 'community_approved', params: { post_id: id, moderator } }],
          }),
        });
      } catch {
        // 上报失败不影响审核结果
      }
    }
    // F4：delete 动作 → R2 对象随批 best-effort 删除（失败不阻塞主操作；审计已落库）
    if (action === 'delete' && env.COMMUNITY_BUCKET) {
      try {
        const { listImagesForPost } = await import('../../community/_community-d1');
        const images = await listImagesForPost(env.SOCIAL_D1, id);
        if (images.length > 0) await env.COMMUNITY_BUCKET.delete(images.map((i) => i.r2_key));
      } catch {
        // 读路由已 404；残留对象由孤儿清理脚本兜底（docs 延后清单）
      }
    }
    return corsJson({ ok: true, id, action, moderatedBy: moderator, audited: true });
  } catch (error) {
    return publicError(error);
  }
};
