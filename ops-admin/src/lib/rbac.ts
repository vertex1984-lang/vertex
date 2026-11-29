import { NextResponse } from 'next/server';
import { readDb } from './db';
import { SESSION_COOKIE, verifySession } from './session';

/**
 * 三级角色权限模型（2026-11-29 领导定稿）：
 * - admin（管理员，开发自留）：全部权限，唯一可管理账号的角色
 * - approver（审批员，运营负责人）：内容编辑 ✅、批准发布 ✅、用户管理 ❌
 * - ops（运营）：内容编辑 ✅、发布 ❌（保存 = 提交待审批）、用户管理 ❌
 *
 * 会话载荷只带 {u, exp}（签名防篡改），角色**实时查 db**——角色变更/停用立即生效，
 * 不存在"改角色后旧会话仍持旧角色"的窗口。所有角色校验都在接口层强制（不只藏按钮）。
 */
export type Role = 'admin' | 'approver' | 'ops';

export const ROLES: Role[] = ['admin', 'approver', 'ops'];

export const ROLE_LABEL: Record<Role, string> = {
  admin: '管理员',
  approver: '审批员',
  ops: '运营',
};

export interface SessionUser {
  username: string;
  role: Role;
}

/** 会话 → 当前用户（含实时角色）；未登录/会话失效/账号已停用 → null */
export async function getSessionUser(req: Request): Promise<SessionUser | null> {
  const token = req.headers
    .get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  const session = await verifySession(token);
  if (!session) return null;
  const user = readDb().users.find((u) => u.username === session.u);
  if (!user || user.disabled) return null;
  const role = ROLES.includes(user.role as Role) ? (user.role as Role) : 'ops';
  return { username: user.username, role };
}

function forbidden(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 });
}

/**
 * 用户管理写操作守卫（问题 #1/#2 修复）：仅 admin。
 * ops/approver 一律 403——修复"ops 停用 admin 账号"的越权接管链。
 */
export async function requireAdmin(req: Request): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const user = await getSessionUser(req);
  if (!user || user.role !== 'admin') {
    return { error: forbidden('仅管理员（admin）可管理账号') };
  }
  return { user };
}

/**
 * 发布/撤销守卫：admin + approver 可发布，ops 403（提示"需审批员以上审批发布"）。
 * ops 的保存动作仍是内容编辑（进待发布清单），只是不能点发布。
 */
export async function requirePublisher(
  req: Request
): Promise<{ user: SessionUser } | { error: NextResponse }> {
  const user = await getSessionUser(req);
  if (!user || user.role === 'ops') {
    return { error: forbidden('需审批员以上（approver/admin）审批发布') };
  }
  return { user };
}
