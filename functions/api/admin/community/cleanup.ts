/**
 * POST /api/admin/community/cleanup —— R2 孤儿对象清理（4B 延后项并入 4C；lead 裁决 5）。
 * Pages Functions 不支持 cron trigger → 管理端手动触发（上线后由店主/我们定期手动跑）。
 * 口径（docs/social-4b-design.md）：孤儿 = community/ 前缀下「无 community_post_images 引用
 * 且无未过期上传会话」的对象。默认 dry-run（只列出候选）；?apply=1 才真删。
 * 每次执行（含 dry-run）写 public_api_audit。
 * 注意：R2 list 一次最多 1000 条，量大时按 cursor 分页遍历（本实现遍历至列完）。
 */
import { corsJson, corsPreflight } from '../../_cors';
import { publicAuditStatement, publicError, adminAuthorized, type BuyerApiEnv } from '../../_buyer';
import type { CommunityEnv } from '../../community/_http';
import { requireCommunityD1 } from '../../community/_community-d1';

interface Env extends BuyerApiEnv, CommunityEnv {}

interface R2ListResult {
  objects: Array<{ key: string }>;
  truncated?: boolean;
  cursor?: string;
}

export const onRequestOptions: PagesFunction<Env> = async () => corsPreflight();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!await adminAuthorized(request, env)) return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
    if (!env.SOCIAL_D1 || !env.COMMUNITY_BUCKET) {
      return corsJson({ ok: false, error: 'D1/R2 is unavailable' }, { status: 503 });
    }
    const apply = new URL(request.url).searchParams.get('apply') === '1';
    const db = requireCommunityD1(env);
    if (!db) return corsJson({ ok: false, error: 'D1 is unavailable' }, { status: 503 });
    // 候选 = community/ 前缀全部对象
    const keys: string[] = [];
    let cursor: string | undefined;
    for (;;) {
      const page = (await env.COMMUNITY_BUCKET.list(cursor ? { cursor } : { prefix: 'community/' })) as unknown as R2ListResult;
      for (const o of page.objects ?? []) keys.push(o.key);
      if (!page.truncated || !page.cursor) break;
      cursor = page.cursor;
    }
    // 引用检查：community_post_images 表 + 未过期上传会话（KV cup:{key}）
    const candidates: string[] = [];
    for (const key of keys) {
      const img = await db
        .prepare(`SELECT id FROM community_post_images WHERE r2_key = ? LIMIT 1`)
        .bind(key)
        .first();
      if (img) continue;
      const session = env.SOCIAL_KV ? await env.SOCIAL_KV.get(`cup:${key}`).catch(() => null) : null;
      if (session) continue;
      candidates.push(key);
    }
    let deleted: string[] = [];
    if (apply && candidates.length > 0) {
      await env.COMMUNITY_BUCKET.delete(candidates);
      deleted = candidates;
    }
    await env.SOCIAL_D1.batch([
      await publicAuditStatement(env, request, {
        requestId: crypto.randomUUID(),
        action: apply ? 'community.cleanup_apply' : 'community.cleanup_dryrun',
        entityType: 'community_post',
        entityId: null,
        outcome: 'accepted',
        metadata: { scanned: keys.length, candidates: candidates.length, deleted: deleted.length },
      }),
    ]);
    return corsJson({
      ok: true,
      apply,
      scanned: keys.length,
      candidates,
      deleted,
      message: apply ? 'Orphaned objects deleted.' : 'Dry run — pass ?apply=1 to delete the candidates.',
    });
  } catch (error) {
    return publicError(error);
  }
};
