import { NextResponse } from 'next/server';
import { readAudit } from '@/lib/audit';
import { requireAdmin } from '@/lib/rbac';

/**
 * 审计日志只读查看（2026-11-29 权限批次任务 4）：仅 admin。
 * ?limit=N（默认 200，最大 1000），最新在前。
 */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if ('error' in guard) return guard.error;
  const limitRaw = Number(new URL(req.url).searchParams.get('limit') || 200);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 1000) : 200;
  return NextResponse.json({ entries: readAudit(limit) });
}
