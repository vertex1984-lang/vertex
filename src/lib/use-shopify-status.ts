'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  flushPendingLikes,
  getShopifyStatus,
  type PendingFlushResult,
  type ShopifyAuthStatus,
} from '@/lib/shopify-auth';

/**
 * 全站统一 Shopify Customer Accounts 状态 hook（P0 2026-12-15）。
 * - loading：10s 超时由 getShopifyStatus 控制，绝不无限骨架
 * - unavailable：网络/refresh 临时故障 → UI 给 Retry，不误导为未登录、不清会话
 * - configured=false：owner 未配置 → 明确 unconfigured 态
 * - 登录确认后自动 flush 预点赞（身份绑定/跨买家隔离在 shopify-auth.ts 内保证），
 *   结果通过 lastFlush 暴露给账号页提示
 */
export function useShopifyStatus() {
  const [status, setStatus] = useState<ShopifyAuthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastFlush, setLastFlush] = useState<PendingFlushResult | null>(null);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      let s = await getShopifyStatus();
      if (s.unavailable) {
        // 瞬时故障自动重试一次（2026-12-24 问题3）：两连败才落降级态，
        // 单次抖动不再闪现 "Account service temporarily unavailable"。
        await new Promise((r) => setTimeout(r, 1200));
        s = await getShopifyStatus(true);
      }
      setStatus(s);
      if (s.loggedIn && s.customerId) {
        // 预点赞 flush 转后台（2026-12-24 问题5）：不再串行阻塞 loading——
        // 登录按钮/账号区等 status 一到就渲染，flush 结果经 lastFlush 异步补充。
        void flushPendingLikes(s.customerId)
          .then(setLastFlush)
          .catch(() => undefined);
      }
    } finally {
      setLoading(false);
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { status, loading, refresh, lastFlush };
}
