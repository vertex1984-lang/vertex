'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { customerGet, getCustomerToken, clearCustomerToken, type CustomerProfile } from '@/lib/customer';
import { v2url } from '@/lib/v2paths';

/**
 * 账号页面共享 hook（批次 2）：mount 读 token → customerGet 拉全量资料。
 * - 无本地 token 或 API 凭证失效（UNAUTHORIZED）→ 清 token 踢回 /login（带 next 回跳）
 * - redirectOnFail: false（2026-12-08，/account 概览页）→ 不踢人，profile=null 交由
 *   页面渲染游客态（轻账号区 AccountSocialModules 照常可用，第二期块 5 设计口径）
 * - 返回 loading 状态供骨架屏；refresh() 供增删改后重拉
 */
export function useCustomer(opts?: { redirectOnFail?: boolean }) {
  const redirectOnFail = opts?.redirectOnFail !== false;
  const router = useRouter();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clearAndRedirect = () => {
    import('@/lib/customer').then(({ clearCustomerToken }) => clearCustomerToken());
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    router.replace(v2url(`/login/?next=${next}&expired=1`));
  };

  const load = async () => {
    const token = getCustomerToken();
    if (!token) {
      if (redirectOnFail) {
        clearAndRedirect();
        return;
      }
      setProfile(null);
      setLoading(false);
      return;
    }
    const r = await customerGet(token.accessToken);
    if (!r.ok) {
      if (r.code === 'UNAUTHORIZED') {
        clearCustomerToken();
        if (redirectOnFail) {
          clearAndRedirect();
          return;
        }
        setProfile(null);
        setError(null);
        setLoading(false);
        return;
      }
      setError(r.message);
      setLoading(false);
      return;
    }
    setProfile(r.data);
    setError(null);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { profile, loading, error, refresh: load };
}
