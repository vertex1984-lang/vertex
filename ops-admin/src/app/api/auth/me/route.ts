import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/rbac';

/**
 * 当前登录者查询：前端从会话取实际登录用户名与**实时角色**（2026-11-29 权限批次任务 3）——
 * 供 AdminShell 左下角"用户名 · 角色"角标、用户管理页防自锁、变更页按角色渲染。
 * 角色实时查 db（admin/approver/ops），改角色/停用立即生效。未登录 / 会话失效 → 401。
 */
export async function GET(req: Request) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 });
  return NextResponse.json({ ok: true, username: user.username, role: user.role });
}
