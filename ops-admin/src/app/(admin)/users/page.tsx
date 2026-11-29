'use client';

import { useCallback, useEffect, useState } from 'react';

interface UserItem {
  username: string;
  role: string;
  disabled: boolean;
}

// 三级角色（2026-11-29 权限批次）：admin=管理员（开发自留）/ approver=审批员（运营负责人）/ ops=运营
const ROLE_OPTIONS: { value: string; label: string; desc: string }[] = [
  { value: 'ops', label: '运营（ops）', desc: '内容编辑；保存 = 提交待审批，不能发布、不能管理账号' },
  { value: 'approver', label: '审批员（approver）', desc: '内容编辑 + 批准发布；不能管理账号' },
  { value: 'admin', label: '管理员（admin）', desc: '全部权限（开发自留，慎选）' },
];

const ROLE_LABEL: Record<string, string> = { admin: '管理员', approver: '审批员', ops: '运营' };

export default function UsersPage() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [newRole, setNewRole] = useState('ops');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/users');
    const data = await res.json();
    setUsers(data.users || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    // 当前登录者（防自锁：自己那行不渲染"停用"按钮）
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.username && setMe(d.username))
      .catch(() => {});
  }, [load]);

  async function addUser(e: React.FormEvent) {
    e.preventDefault();
    // #8 建管理员警示：选管理员角色时强确认（明示全部权限；不强制唯一——多 admin + 审计追责更稳，自锁风险更低）
    if (newRole === 'admin') {
      if (!window.confirm('即将创建「管理员（admin）」账号：管理员拥有全部权限（含用户管理、审计日志、发布与账号操作）。\n推荐形态：1 个日常 admin + N 审批员 + N 运营。\n确认创建？')) {
        return;
      }
    }
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, role: newRole }),
    });
    const data = await res.json();
    setBusy(false);
    if (data.ok) {
      setMsg(`已添加：${data.username} ✓`);
      setUsername('');
      setPassword('');
      load();
    } else {
      setMsg(`失败：${data.error}`);
    }
  }

  async function toggleDisabled(u: UserItem) {
    // 停用/启用二次确认（2026-11-29 权限批次任务 5）
    const action = u.disabled ? '启用' : '停用';
    if (!window.confirm(`确认${action}账号「${u.username}」？${!u.disabled ? '停用后该账号立即无法登录。' : ''}`)) {
      return;
    }
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u.username, disabled: !u.disabled }),
    });
    const data = await res.json();
    setBusy(false);
    if (data.ok) {
      setMsg(`${u.username} 已${data.disabled ? '停用' : '启用'} ✓`);
      load();
    } else {
      setMsg(`失败：${data.error}`);
    }
  }

  async function deleteUser(u: UserItem) {
    // #9 删除用户：二次确认 = 手动输入该用户名（防误删/防手滑），服务端另有三条守卫
    const typed = window.prompt(`⚠ 高危操作：删除账号「${u.username}」不可恢复。\n请输入该用户名以确认删除：`);
    if (typed === null) return;
    if (typed.trim() !== u.username) {
      setMsg(`已取消：输入的用户名不匹配「${u.username}」`);
      return;
    }
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/users', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u.username }),
    });
    const data = await res.json();
    setBusy(false);
    if (data.ok) {
      setMsg(`已删除：${data.username} ✓（其历史审计记录保留）`);
      load();
    } else {
      setMsg(`失败：${data.error}`);
    }
  }

  async function resetPassword(u: UserItem) {
    const pwd = window.prompt(`为 ${u.username} 设置新密码（至少 8 位）：`);
    if (!pwd) return;
    setBusy(true);
    setMsg('');
    const res = await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u.username, password: pwd }),
    });
    const data = await res.json();
    setBusy(false);
    setMsg(data.ok ? `${u.username} 密码已重置 ✓` : `失败：${data.error}`);
  }

  return (
    <div className="max-w-3xl">
      <h1 className="mb-1 text-xl font-semibold">用户管理</h1>
      <p className="mb-6 text-sm text-zinc-500">
        后台登录账号管理。三级角色：管理员（全部权限）/ 审批员（可发布）/ 运营（编辑待审批）；
        停用立即生效（该账号无法再登录）。
      </p>

      <form onSubmit={addUser} className="mb-8 flex items-end gap-3 rounded-xl border border-zinc-200 bg-white p-5">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">用户名</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-44 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            placeholder="字母数字，3-32 位"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">密码</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-52 rounded-lg border border-zinc-300 px-3 py-2 text-sm"
            placeholder="至少 8 位"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">角色</span>
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            className="w-48 rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
          <span className="mt-1 block max-w-48 text-xs text-zinc-400">
            {ROLE_OPTIONS.find((r) => r.value === newRole)?.desc}
          </span>
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-brand px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? '处理中…' : '添加用户'}
        </button>
      </form>

      {msg && <div className="mb-4 rounded-lg bg-brand-50 px-4 py-2 text-sm text-brand-700">{msg}</div>}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-5 py-3">用户名</th>
              <th className="px-5 py-3">角色</th>
              <th className="px-5 py-3">状态</th>
              <th className="px-5 py-3">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td className="px-5 py-6 text-zinc-400" colSpan={4}>加载中…</td></tr>
            ) : (
              users.map((u) => (
                <tr key={u.username} className="border-t border-zinc-100">
                  <td className="px-5 py-3 font-medium">
                    {u.username}
                    {me === u.username && (
                      <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-500">当前登录</span>
                    )}
                  </td>
                  <td className="px-5 py-3">{ROLE_LABEL[u.role] || u.role}</td>
                  <td className="px-5 py-3">
                    {u.disabled ? (
                      <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-600">已停用</span>
                    ) : (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-600">可用</span>
                    )}
                  </td>
                  <td className="space-x-3 px-5 py-3">
                    {/* 防自锁（2026-11-28）：当前登录账号自己的行不渲染"停用/启用"按钮；重置密码保留 */}
                    {me !== u.username ? (
                      <button onClick={() => toggleDisabled(u)} disabled={busy} className="text-zinc-600 hover:text-brand-700 disabled:opacity-50">
                        {u.disabled ? '启用' : '停用'}
                      </button>
                    ) : (
                      <span className="text-xs text-zinc-400">—</span>
                    )}
                    {/* 问题 15：admin 账号不提供重置密码入口（服务端同样拒绝，改密走数据库） */}
                    {u.role !== 'admin' && (
                      <button onClick={() => resetPassword(u)} disabled={busy} className="text-zinc-600 hover:text-brand-700 disabled:opacity-50">
                        重置密码
                      </button>
                    )}
                    {/* #9 删除账号（高危：输入用户名确认）；自己的行不渲染（服务端同样守卫不能删自己） */}
                    {me !== u.username ? (
                      <button onClick={() => deleteUser(u)} disabled={busy} className="text-red-500 hover:text-red-700 disabled:opacity-50">
                        删除
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
