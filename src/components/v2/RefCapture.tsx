'use client';

/**
 * RefCapture —— 推荐归因首触捕获（2026-12-13 收口批 R6 前端部分，挂 (v2)/layout 全站）。
 * URL 带 ?ref={uid} → 写 30 天 cookie `mk-ref`（首触优先：已有 cookie 不覆盖——
 * 归因口径「30 天首触」）。服务端首单支付触发时读该 cookie 完成归因（防自邀三查在发放侧）。
 * 无 PII：cookie 值 = 推荐人 uid（sha256 前 16 位，不可逆）。
 */
import { useEffect } from 'react';

const COOKIE = 'mk-ref';
const DAYS = 30;

export default function RefCapture() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_REFERRAL_ENABLED !== '1') return;
    try {
      const ref = new URLSearchParams(window.location.search).get('ref');
      if (!ref || !/^[0-9a-f]{16}$/.test(ref)) return;
      const existing = document.cookie
        .split(';')
        .map((s) => s.trim())
        .find((s) => s.startsWith(`${COOKIE}=`));
      if (existing) return; // 首触优先，不覆盖
      document.cookie = `${COOKIE}=${encodeURIComponent(ref)}; Max-Age=${DAYS * 86400}; Path=/; SameSite=Lax; Secure`;
    } catch {
      // 隐私模式等 cookie 不可写场景：静默
    }
  }, []);
  return null;
}
