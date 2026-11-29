import fs from 'fs';
import path from 'path';
import { DATA_DIR } from './env';
import type { Role } from './rbac';

/**
 * 审计日志（2026-11-29 权限批次任务 4）：敏感动作全记——
 * 发布/撤销发布/停用启用账号/重置密码/新增账号/改价改标题等编辑覆盖。
 * 存储 data/audit-log.json（追加写，超上限裁最旧）；只读查看走 /api/audit（仅 admin）。
 */
export interface AuditEntry {
  at: string;
  /** 操作者账号 */
  username: string;
  role: Role;
  /** 动作：publish / revert / user-create / user-disable / user-enable / user-reset-password / edit 等 */
  action: string;
  /** 动作对象：handle、字段、目标账号等 */
  target: string;
  /** 补充说明（旧值→新值等），可空 */
  detail?: string;
}

const AUDIT_PATH = path.join(DATA_DIR, 'audit-log.json');
const MAX_ENTRIES = 5000;

export function appendAudit(username: string, role: Role, action: string, target: string, detail?: string): void {
  let entries: AuditEntry[] = [];
  try {
    const parsed = JSON.parse(fs.readFileSync(AUDIT_PATH, 'utf8')) as AuditEntry[];
    if (Array.isArray(parsed)) entries = parsed;
  } catch {
    entries = [];
  }
  const entry: AuditEntry = { at: new Date().toISOString(), username, role, action, target };
  if (detail) entry.detail = detail;
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) entries = entries.slice(entries.length - MAX_ENTRIES);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(AUDIT_PATH, JSON.stringify(entries, null, 2));
}

/** 最新在前（查看页直接用） */
export function readAudit(limit = 500): AuditEntry[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(AUDIT_PATH, 'utf8')) as AuditEntry[];
    return (Array.isArray(parsed) ? parsed : []).slice(-limit).reverse();
  } catch {
    return [];
  }
}
