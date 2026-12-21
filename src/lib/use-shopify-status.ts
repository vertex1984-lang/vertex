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
      const s = await getShopifyStatus();
      setStatus(s);
      if (s.loggedIn && s.customerId) {
        const r = await flushPendingLikes(s.customerId);
        setLastFlush(r);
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
