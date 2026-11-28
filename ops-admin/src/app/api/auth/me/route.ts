import { NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/session';

/**
 * 当前登录者查询（2026-11-28 UI 修复批次）：前端从会话取实际登录用户名——
 * 供 AdminShell 左下角账号名展示与用户管理页防自锁（自己那行不渲染"停用"按钮）。
 * 未登录 / 会话失效 → 401。
 */
export async function GET(req: Request) {
  const token = req.headers.get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  const session = await verifySession(token);
  if (!session) return NextResponse.json({ error: '未登录' }, { status: 401 });
  return NextResponse.json({ ok: true, username: session.u });
}
