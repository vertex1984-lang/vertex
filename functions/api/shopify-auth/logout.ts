/**
 * /api/shopify-auth/logout —— 统一登出（POST-only，2026-12-15 lead 复核口径）。
 * GET 不执行任何状态变更（SameSite=Lax 下跨站顶层导航会带 cookie，GET 删会话
 * 即 logout CSRF）→ 405 + Allow: POST。
 * POST：sameOriginGuard → 读会话（不刷新）取最新 id_token → 删服务端 KV 会话 →
 * 清 mk_shopify_session / 旧 mk_session / OAuth cookie → 返回 JSON { ok, logoutUrl, shopify }。
 *
 * Shopify 官方 Customer Account API logout：id_token_hint 为 required。
 * - 有 idToken + end_session_endpoint：logoutUrl = end_session?id_token_hint=…&
 *   post_logout_redirect_uri={origin}/account，shopify:true（统一退出）。
 * - 无 idToken / 无 end_session / discovery 失败：明确降级 shopify:false，
 *   logoutUrl=/account/?logout=local（仅本站会话注销，不虚假宣称 Shopify 统一退出成功）。
 * - id_token 只在 KV 与 logoutUrl 中出现：绝不写 localStorage/日志/分析；
 *   logoutUrl 仅经同源 POST 的 JSON 返回本浏览器前端。id_token_hint 在 URL 中是
 *   官方流程要求；浏览器历史/Referer 暴露面按官方流程接受并在交付文档记录
 *   （id_token 已过期场景除外均为短期凭据，且会话已在服务端删除）。
 */
import { clearSessionCookieHeader } from '../social/_shared';
import { sameOriginGuard } from '../_cors';
import {
  authJson,
  clearOauthStateCookieHeader,
  clearShopifySessionCookieHeader,
  deleteShopifySession,
  readShopifySession,
  shopifyDiscovery,
  type ShopifyAuthEnv,
} from './_shopify-auth';

interface Env extends ShopifyAuthEnv {}

export const onRequestGet: PagesFunction<Env> = () =>
  authJson(
    { ok: false, error: 'Use POST to sign out. GET does not change session state (CSRF protection).' },
    { status: 405, headers: { Allow: 'POST' } }
  );

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const blocked = sameOriginGuard(request);
  if (blocked) return blocked;
  const origin = new URL(request.url).origin;
  const cookies = [clearShopifySessionCookieHeader(), clearSessionCookieHeader(), clearOauthStateCookieHeader()];
  // 删 KV 前取最新 id_token（logout 不触发 refresh，避免临期会话无谓旋转）
  const current = env.SOCIAL_KV ? await readShopifySession(request, env, { refresh: false }) : null;
  // KV delete 失败必须诚实：服务端会话仍在，绝不报 ok:true / 绝不下发
  // id_token_hint（Shopify 已退出而本地 SID 仍活 = 会话不一致）。返回可重试错误。
  if (env.SOCIAL_KV) {
    let deleted = false;
    try {
      await deleteShopifySession(request, env);
      deleted = true;
    } catch {
      // KV 临时故障：保留会话，cookie 已失效但 SID 在 TTL 内仍可用 → 可重试
    }
    if (!deleted) {
      return authJson(
        { ok: false, error: 'Sign-out could not complete on the server. Please retry.', retryable: true, shopify: false },
        { status: 503, setCookies: cookies }
      );
    }
  }
  let logoutUrl = `${origin}/account/?logout=local`;
  let shopify = false;
  try {
    const disc = await shopifyDiscovery(env);
    if (disc.end_session_endpoint && current?.sess.idToken) {
      const url = new URL(disc.end_session_endpoint);
      url.searchParams.set('id_token_hint', current.sess.idToken);
      url.searchParams.set('post_logout_redirect_uri', `${origin}/account`);
      logoutUrl = url.toString();
      shopify = true;
    }
  } catch {
    // discovery 临时失败：保持本地降级，不阻断本站退出
  }
  return authJson({ ok: true, logoutUrl, shopify }, { setCookies: cookies });
};
