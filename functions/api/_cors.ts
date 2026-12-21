/** Pages Functions 共用 CORS 工具（2026-11-23 买家侧 API 迁移到 CF）。
 * 生产走同域（/api/...），CORS 仅作兜底（预览域名、本地联调）。
 * Allow-Headers 必须覆盖所有自定义头（x-wishlist-token 等），与 admin cors.ts 铁律一致。
 */

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-wishlist-token, x-rewards-token, x-review-token, x-notify-token, x-points-admin-secret, x-admin-api-secret',
  'Access-Control-Max-Age': '86400',
};

export function corsJson(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
      ...(init.headers || {}),
    },
  });
}

export function corsPreflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * 登录态写接口同源校验（P0 新增，纯增量——不改变上述 CORS 兜底行为）。
 * 规则（2026-12-15 lead 收紧口径）：
 * - Origin 存在 → 必须精确等于 request origin（scheme+host+port），same-site 不算同源；
 * - Origin 缺失 → 仅接受 Sec-Fetch-Site: same-origin / none（可证明同源或导航安全）；
 *   其余取值（same-site / cross-site）一律拒绝；
 * - 两者都缺失 → 拒绝（无法证明来源；非浏览器客户端须显式带 Origin 或 Sec-Fetch-Site）。
 * 通过 → null；拒绝 → 403 JSON。跨域通配 ACAO:* 不构成鉴权，写接口以此为准。
 */
export function sameOriginGuard(request: Request): Response | null {
  const reject = (error: string) =>
    new Response(JSON.stringify({ ok: false, error }), {
      status: 403,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  const origin = request.headers.get('Origin');
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return reject('Cross-origin request rejected');
      }
    } catch {
      return reject('Invalid Origin');
    }
    // Origin 精确同源后，Sec-Fetch-Site 若存在且为 cross-site 仍拒绝（矛盾信号）
    if (fetchSite === 'cross-site') return reject('Cross-site request rejected');
    return null;
  }
  if (fetchSite === 'same-origin' || fetchSite === 'none') return null;
  return reject('Unverifiable request origin');
}
