/* ============================================================================
 * 轻账号/社交前端封装（2026-11-30 第二期，设计书 Drop 预售社交元素）。
 * 生产同域 /api/social/*（CF Pages Functions）；本地/预览可用
 * NEXT_PUBLIC_SOCIAL_API 指向其它地址（如 wrangler pages dev）。
 * 会话：mk_session httpOnly cookie（服务端签发），前端只判 loggedIn。
 * 降级口径：接口返回 { ok:false, error } 时调用方展示友好提示，不抛异常。
 * ========================================================================== */

const SOCIAL_API =
  process.env.NEXT_PUBLIC_SOCIAL_API || '/api/social';

export interface SocialMe {
  loggedIn: boolean;
  uid?: string;
  email?: string;
}

type Result<T> = { ok: true } & T;

async function post<T>(path: string, body: unknown): Promise<Result<T> | { ok: false; error: string }> {
  try {
    const res = await fetch(`${SOCIAL_API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || json.ok !== true) {
      return { ok: false, error: String(json.error || `请求失败（${res.status}）`) };
    }
    return json as Result<T>;
  } catch {
    return { ok: false, error: '网络异常，请稍后再试' };
  }
}

/** 当前轻账号（未登录/降级一律 loggedIn:false，不打日志） */
export async function socialMe(): Promise<SocialMe> {
  try {
    const res = await fetch(`${SOCIAL_API}/me`);
    const json = (await res.json().catch(() => ({}))) as SocialMe & { ok?: boolean };
    return { loggedIn: json.loggedIn === true, uid: json.uid, email: json.email };
  } catch {
    return { loggedIn: false };
  }
}

/** 请求 OTP。devMode=true 表示邮件服务未配置（本地测试模式，验证码由响应 devCode 携带） */
export async function requestOtp(
  email: string
): Promise<{ ok: true; devMode?: boolean; devCode?: string } | { ok: false; error: string }> {
  const r = await post<{ sent?: boolean; devCode?: string }>('/auth-request', { email });
  if (!r.ok) return r;
  return 'devCode' in r && r.devCode ? { ok: true, devMode: true, devCode: r.devCode } : { ok: true };
}

/** OTP 换会话（成功 = 服务端已 Set-Cookie） */
export async function verifyOtp(
  email: string,
  code: string
): Promise<{ ok: true; email?: string; isNew?: boolean } | { ok: false; error: string }> {
  return post<{ email?: string; isNew?: boolean }>('/auth-verify', { email, code });
}

/** 退出轻账号 */
export async function socialLogout(): Promise<void> {
  try {
    await fetch(`${SOCIAL_API}/auth-logout`, { method: 'POST' });
  } catch {
    // 静默：cookie 清理失败无碍（30 天自动过期兜底）
  }
}
