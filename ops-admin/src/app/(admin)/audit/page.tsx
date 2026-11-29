'use client';

import { useEffect, useState } from 'react';

interface AuditEntry {
  at: string;
  username: string;
  role: string;
  action: string;
  target: string;
  detail?: string;
}

const ROLE_LABEL: Record<string, string> = { admin: '管理员', approver: '审批员', ops: '运营' };

const ACTION_LABEL: Record<string, string> = {
  publish: '发布',
  revert: '撤销',
  edit: '编辑保存',
  'user-create': '新增账号',
  'user-disable': '停用账号',
  'user-enable': '启用账号',
  'user-reset-password': '重置密码',
};

export default function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/audit?limit=300')
      .then((r) => (r.ok ? r.json() : { entries: [] }))
      .then((d) => setEntries(d.entries || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1 className="text-xl font-semibold">审计日志 🛡️</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-500">
        敏感动作全记录：发布 / 撤销 / 编辑保存（改价改标题等）/ 账号管理。仅管理员可查看（最新 300 条）。
      </p>
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-40" />
            <col className="w-28" />
            <col className="w-20" />
            <col className="w-24" />
            <col className="w-56" />
            <col />
          </colgroup>
          <thead className="bg-zinc-50 text-left text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-5 py-3">时间</th>
              <th className="px-5 py-3">账号</th>
              <th className="px-5 py-3">角色</th>
              <th className="px-5 py-3">动作</th>
              <th className="px-5 py-3">对象</th>
              <th className="px-5 py-3">详情</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td className="px-5 py-6 text-zinc-400" colSpan={6}>加载中…</td></tr>
            ) : entries.length === 0 ? (
              <tr><td className="px-5 py-6 text-zinc-400" colSpan={6}>暂无审计记录</td></tr>
            ) : (
              entries.map((e, i) => (
                <tr key={e.at + e.action + e.target + i} className="border-t border-zinc-100">
                  <td className="px-5 py-2 text-xs text-zinc-500">{new Date(e.at).toLocaleString('zh-CN')}</td>
                  <td className="px-5 py-2 font-medium">{e.username}</td>
                  <td className="px-5 py-2 text-zinc-500">{ROLE_LABEL[e.role] || e.role}</td>
                  <td className="px-5 py-2">{ACTION_LABEL[e.action] || e.action}</td>
                  <td className="truncate px-5 py-2 text-zinc-600" title={e.target}>{e.target}</td>
                  <td className="px-5 py-2 break-all text-xs text-zinc-400">{e.detail || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
