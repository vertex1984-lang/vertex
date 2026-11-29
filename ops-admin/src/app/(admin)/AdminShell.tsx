'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const NAV: { href: string; label: string; icon: string; adminOnly?: boolean }[] = [
  { href: '/dashboard', label: '仪表盘', icon: '📊' },
  { href: '/products', label: '商品管理', icon: '📦' },
  { href: '/preorder', label: '预售管理', icon: '🏷️' },
  { href: '/orders', label: '订单管理', icon: '📋' },
  { href: '/promotions', label: '促销活动', icon: '🎉' },
  { href: '/reviews', label: '评价管理', icon: '⭐' },
  { href: '/rewards', label: '券码发放', icon: '🎟️' },
  { href: '/notifies', label: '到货通知', icon: '🔔' },
  { href: '/wishlist', label: '心愿单选品', icon: '💗' },
  { href: '/changes', label: '变更与发布', icon: '🚀' },
  { href: '/health', label: '数据健康', icon: '🩺' },
  // 仅 admin 可见（2026-11-29 权限批次：用户管理/审计日志服务端同样仅 admin，导航隐藏只是第一层）
  { href: '/users', label: '用户管理', icon: '👥', adminOnly: true },
  { href: '/audit', label: '审计日志', icon: '🛡️', adminOnly: true },
];

// 角色中文标签（2026-11-29 权限批次任务 3）：admin→管理员 / approver→审批员 / ops→运营
const ROLE_LABEL: Record<string, string> = {
  admin: '管理员',
  approver: '审批员',
  ops: '运营',
};

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // 实际登录用户名 + 实时角色（2026-11-29 权限批次）：从会话接口读取，不再写死 admin/管理员
  const [me, setMe] = useState('');
  const [role, setRole] = useState('ops');

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.username) setMe(d.username);
        if (d?.role) setRole(d.role);
      })
      .catch(() => {});
  }, []);

  const isAdmin = role === 'admin';

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-white">
        <div className="px-5 py-5">
          <div className="text-lg font-semibold">Makimoo 运营后台</div>
          {/* 2026-11-28 UI 修复批次：副标题"本地演示版"已按领导要求删除 */}
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.filter((n) => !n.adminOnly || isAdmin).map((n) => {
            const active = pathname.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                  active ? 'bg-brand-50 font-medium text-brand-700' : 'text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                <span>{n.icon}</span>
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-zinc-200 px-5 py-4">
          <div className="mb-2 text-xs text-zinc-400">{me ? `${me} · ${ROLE_LABEL[role] || role}` : '…'}</div>
          <button onClick={logout} className="text-sm text-zinc-500 hover:text-red-600">
            退出登录
          </button>
        </div>
      </aside>
      <main className="flex-1 p-8">{children}</main>
    </div>
  );
}
