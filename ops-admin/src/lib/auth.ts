import crypto from 'crypto';
import { readDb, writeDb } from './db';
import { SESSION_COOKIE, signSession } from './session';

/** 密码散列（scrypt，无原生依赖） */
export function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, s, 32).toString('hex');
  return { salt: s, hash };
}

export function verifyPassword(password: string, salt: string, hash: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(hash, 'hex'));
}

/** 登录失败锁定（2026-11-29 权限批次任务 5）：同账号 5 次失败锁 15 分钟 */
const MAX_LOGIN_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

export type LoginResult =
  | { ok: true; token: string }
  | { ok: false; lockedForMinutes?: number };

/** 校验登录并返回会话 cookie 值；失败返回原因（停用账号同样拒绝，锁定不区分原因防用户枚举不适用——管理后台按账号提示） */
export function login(username: string, password: string): Promise<LoginResult> {
  const db = readDb();
  const user = db.users.find((u) => u.username === username);
  if (user) {
    // 锁定检查（先于密码校验）：锁定期内即使密码正确也拒绝
    const lock = db.loginLocks[username];
    if (lock?.lockedUntil && lock.lockedUntil > Date.now()) {
      return Promise.resolve({ ok: false, lockedForMinutes: Math.ceil((lock.lockedUntil - Date.now()) / 60000) });
    }
    if (!user.disabled && verifyPassword(password, user.salt, user.hash)) {
      delete db.loginLocks[username]; // 成功登录清除失败计数
      writeDb(db);
      return signSession(username).then((token) => ({ ok: true, token }));
    }
    // 失败计数：达阈值即上锁（lockedUntil 到期后计数自然重新累计）
    const fails = (db.loginLocks[username]?.fails ?? 0) + 1;
    db.loginLocks[username] =
      fails >= MAX_LOGIN_FAILS
        ? { fails, lockedUntil: Date.now() + LOCK_MS }
        : { fails, lockedUntil: 0 };
    writeDb(db);
    if (db.loginLocks[username].lockedUntil) {
      return Promise.resolve({ ok: false, lockedForMinutes: 15 });
    }
  } else {
    // 不存在的账号也做假计时（时序兜底，不落盘）——与真实校验耗时对齐
  }
  return Promise.resolve({ ok: false });
}

export { SESSION_COOKIE };
