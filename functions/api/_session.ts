/**
 * 统一会话辅助函数（2026-12-17 D1 合并批，lead 工作单第三节约定）。
 *
 * 供店主 D1 接口（如 functions/api/wishlist.ts 的 verifyBuyer()）接入
 * Shopify Customer Accounts cookie 会话，替代原 Bearer token 鉴权：
 *
 * - 浏览器只保存 HttpOnly 会话 ID cookie（`mk_shopify_session`）；
 * - access token / refresh token 只存在于服务端 KV（`shsess:{sid}`），
 *   永不下发到浏览器；
 * - 临期/过期会话自动用 refresh_token 刷新（含旋转保护），逻辑全部
 *   复用 shopify-auth/_shopify-auth.ts 的 readShopifySessionDetailed，
 *   不在此文件重复实现。
 *
 * 返回 null 的含义：无 cookie / 会话不存在 / 已撤销 / 已过期（应视为未登录，
 * 通常映射 401）。临时故障（KV 读写失败、discovery/refresh 网络错误、5xx）
 * 不返回 null——请改用 readVerifiedSessionDetailed 区分 degraded 并返回
 * 503 可重试，避免把临时故障误判成未登录。
 */

import {
  readShopifySessionDetailed,
  type ShopifySessionRead,
} from './shopify-auth/_shopify-auth';

/** 已验证会话的最小身份集（不含 token 之外的敏感字段，token 不出服务端边界） */
export interface VerifiedSession {
  customerId: string;
  email: string;
  /** Shopify Customer Accounts access token；仅限服务端调用 Shopify API 使用 */
  accessToken: string;
  /** token 过期时间（epoch ms；服务端已保证临期自动刷新） */
  expiresAt: number;
}

/** 与 VerifiedSession 同形的读取结果分型（ok / none / degraded） */
export type VerifiedSessionRead =
  | { status: 'ok'; session: VerifiedSession }
  | { status: 'none' }
  | { status: 'degraded' };

/**
 * 读 cookie 会话 → KV 校验 → 必要时刷新 token；有效返回身份集，否则 null。
 *
 * @example
 * const session = await readVerifiedSession(request, env);
 * if (!session) return json({ ok: false, error: 'unauthorized' }, 401);
 * // 之后用 session.customerId 作为 D1 数据键；accessToken 只在服务端用
 */
export async function readVerifiedSession(
  request: Request,
  env: { SOCIAL_KV?: unknown }
): Promise<VerifiedSession | null> {
  const r = await readVerifiedSessionDetailed(request, env as never);
  return r.status === 'ok' ? r.session : null;
}

/**
 * 分型版本：none（真未登录/失效）与 degraded（临时故障，应 503 可重试）可区分。
 * 直接透传 readShopifySessionDetailed 的三态语义。
 */
export async function readVerifiedSessionDetailed(
  request: Request,
  env: Parameters<typeof readShopifySessionDetailed>[1]
): Promise<VerifiedSessionRead> {
  const r: ShopifySessionRead = await readShopifySessionDetailed(request, env);
  if (r.status === 'degraded') return { status: 'degraded' };
  if (r.status !== 'ok') return { status: 'none' };
  return {
    status: 'ok',
    session: {
      customerId: r.sess.customerId,
      email: r.sess.email,
      accessToken: r.sess.accessToken,
      expiresAt: r.sess.expiresAt,
    },
  };
}
