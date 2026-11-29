import { NextRequest, NextResponse } from 'next/server';
import { login, SESSION_COOKIE } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const { username, password } = await req.json().catch(() => ({}));
  if (!username || !password) {
    return NextResponse.json({ error: '请输入账号和密码' }, { status: 400 });
  }
  const result = await login(String(username), String(password));
  if (!result.ok) {
    const locked = 'lockedForMinutes' in result && !!result.lockedForMinutes;
    const message = locked
      ? `失败次数过多，账号已锁定，请约 ${(result as { lockedForMinutes: number }).lockedForMinutes} 分钟后再试`
      : '账号或密码错误';
    return NextResponse.json({ error: message, locked }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 3600,
  });
  return res;
}
