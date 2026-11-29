import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { appendAudit } from '@/lib/audit';
import { readDb, writeDb } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { ROLES, requireAdmin, type Role, type SessionUser } from '@/lib/rbac';
import { SESSION_COOKIE, verifySession } from '@/lib/session';

/**
 * 多后台用户管理：列表 / 新增 / 停用 / 启用 / 改密码。
 * 2026-11-29 权限批次（问题 #1/#2 修复 + 三级角色）：
 * - **全部操作（含列表）服务端强制 admin 角色**——ops 曾实证可停用 admin 账号（越权接管链），已封死；
 * - 新增账号支持三级角色下拉（admin/approver/ops，默认 ops）；
 * - 守卫：不能停用自己；不能停用最后一个可用账号；停用/启停/改密/新增全记审计日志。
 */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if ('error' in guard) return guard.error;
  const db = readDb();
  return NextResponse.json({
    users: db.users.map((u) => ({ username: u.username, role: u.role, disabled: !!u.disabled })),
  });
}

export async function POST(req: Request) {
  const guard = await requireAdmin(req);
  if ('error' in guard) return guard.error;
  const { username, password, role } = await req.json().catch(() => ({}));
  const name = String(username || '').trim();
  const pass = String(password || '');
  const newRole: Role = ROLES.includes(role as Role) ? (role as Role) : 'ops';
  if (!/^[a-zA-Z0-9_-]{3,32}$/.test(name)) {
    return NextResponse.json({ error: '用户名需 3-32 位字母/数字/下划线/中划线' }, { status: 400 });
  }
  if (pass.length < 8) {
    return NextResponse.json({ error: '密码至少 8 位' }, { status: 400 });
  }
  const db = readDb();
  if (db.users.some((u) => u.username === name)) {
    return NextResponse.json({ error: `用户名已存在：${name}` }, { status: 409 });
  }
  const { salt, hash } = hashPassword(pass);
  db.users.push({ username: name, hash, salt, role: newRole, disabled: false });
  writeDb(db);
  appendAudit(guard.user.username, guard.user.role, 'user-create', name, `role=${newRole}`);
  return NextResponse.json({ ok: true, username: name, role: newRole });
}

export async function PATCH(req: Request) {
  const guard = await requireAdmin(req);
  if ('error' in guard) return guard.error;
  const operator: SessionUser = guard.user;
  const { username, disabled, password } = await req.json().catch(() => ({}));
  const name = String(username || '').trim();
  const db = readDb();
  const user = db.users.find((u) => u.username === name);
  if (!user) return NextResponse.json({ error: `用户不存在：${name}` }, { status: 404 });

  // 改密码（2026-11-30 问题 15：admin 账号不再提供重置密码入口——改密由窗口直接改数据库；
  // 服务端拒绝防绕过 UI 直发 API。approver/ops 不受影响。admin 锁定最长 15 分钟自动解，无死锁）
  if (typeof password === 'string' && password) {
    if (user.role === 'admin') {
      return NextResponse.json({ error: 'admin 账号不支持后台重置密码（改密由开发窗口直接改数据库）' }, { status: 403 });
    }
    if (password.length < 8) return NextResponse.json({ error: '密码至少 8 位' }, { status: 400 });
    const { salt, hash } = hashPassword(password);
    user.salt = salt;
    user.hash = hash;
    delete db.loginLocks[name]; // 重置密码同步清除失败锁定（管理员解锁通道）
    writeDb(db);
    appendAudit(operator.username, operator.role, 'user-reset-password', name);
    return NextResponse.json({ ok: true, username: name, action: 'password' });
  }

  // 停用 / 启用
  if (typeof disabled === 'boolean') {
    // 防自锁：当前登录账号不能停用自己——会话取操作者，服务端硬守卫
    // （前端已隐藏自己的"停用"按钮，这里兜底防直发请求）
    const cookieToken = req.headers
      .get('cookie')
      ?.split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${SESSION_COOKIE}=`))
      ?.slice(SESSION_COOKIE.length + 1);
    const session = await verifySession(cookieToken);
    if (session && disabled && session.u === name) {
      return NextResponse.json({ error: '不能停用当前登录账号自己' }, { status: 400 });
    }
    const enabledOthers = db.users.filter((u) => u.username !== name && !u.disabled).length;
    if (disabled && enabledOthers === 0) {
      return NextResponse.json({ error: '不能停用最后一个可用账号' }, { status: 400 });
    }
    user.disabled = disabled;
    writeDb(db);
    appendAudit(operator.username, operator.role, disabled ? 'user-disable' : 'user-enable', name);
    return NextResponse.json({ ok: true, username: name, disabled });
  }

  return NextResponse.json({ error: '无有效操作字段' }, { status: 400 });
}

/** 删除账号（2026-11-29 策划对策 #9）：仅 admin；守卫三条——不能删自己 / 最后一个可用账号 / 最后一个 admin */
export async function DELETE(req: Request) {
  const guard = await requireAdmin(req);
  if ('error' in guard) return guard.error;
  const operator: SessionUser = guard.user;
  const { username } = await req.json().catch(() => ({}));
  const name = String(username || '').trim();
  if (!name) return NextResponse.json({ error: '缺少 username' }, { status: 400 });
  const db = readDb();
  const user = db.users.find((u) => u.username === name);
  if (!user) return NextResponse.json({ error: `用户不存在：${name}` }, { status: 404 });

  if (name === operator.username) {
    return NextResponse.json({ error: '不能删除当前登录账号自己' }, { status: 400 });
  }
  const enabledOthers = db.users.filter((u) => u.username !== name && !u.disabled).length;
  if (!user.disabled && enabledOthers === 0) {
    return NextResponse.json({ error: '不能删除最后一个可用账号' }, { status: 400 });
  }
  if (user.role === 'admin') {
    const otherAdmins = db.users.filter((u) => u.username !== name && u.role === 'admin' && !u.disabled).length;
    if (otherAdmins === 0) {
      return NextResponse.json({ error: '不能删除最后一个管理员（admin）' }, { status: 400 });
    }
  }

  db.users = db.users.filter((u) => u.username !== name);
  delete db.loginLocks[name]; // 同步清失败锁定
  writeDb(db);
  // 审计追加式记录：被删账号的历史审计条目保留不抹（audit-log.json 只增不减）
  appendAudit(operator.username, operator.role, 'user-delete', name, `role=${user.role}${user.disabled ? ' (已停用)' : ''}`);
  return NextResponse.json({ ok: true, username: name, deleted: true });
}
