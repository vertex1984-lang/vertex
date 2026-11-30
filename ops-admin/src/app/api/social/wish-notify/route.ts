import { NextRequest, NextResponse } from 'next/server';
import { appendAudit } from '@/lib/audit';
import { readDb, writeDb } from '@/lib/db';
import { RESEND_API_KEY } from '@/lib/env';
import { requirePublisher } from '@/lib/rbac';
import { resendSend, wishUnlockedEmail } from '@/lib/resend';
import { loadSnapshot } from '@/lib/snapshot';

/**
 * 心愿达标邮件（2026-11-30 社交二期块 3，方案 §6，admin 手动按钮起步）：
 * POST { productId } → 给该商品心愿池邮箱（wishlistCaptures 台账，游客留资）发"解锁了"邮件。
 * - 权限：admin + approver（运营触达动作，ops 不可触发）
 * - RESEND_API_KEY 留空 → { ok:false, error:'邮件服务未配置' }（友好降级，绝不 500）
 * - 幂等：同 productId 已成功发送过 → 409 防重发（?force=1 可重发，审计留痕）
 * - 台账：db.wishNotifies 记每次触发（含失败原因）
 */
const SITE_BASE = process.env.PUBLIC_SITE_BASE || 'https://www.makimoohome.com';
const MAX_RECIPIENTS = 200;

export async function POST(req: NextRequest) {
  const guard = await requirePublisher(req);
  if ('error' in guard) return guard.error;
  const body = (await req.json().catch(() => null)) as { productId?: unknown; force?: unknown } | null;
  const productId = String(body?.productId || '').trim();
  const force = body?.force === true;
  if (!productId) return NextResponse.json({ error: '缺少 productId' }, { status: 400 });

  if (!RESEND_API_KEY) {
    return NextResponse.json({ ok: false, error: '邮件服务未配置（RESEND_API_KEY 留空）' }, { status: 200 });
  }

  const db = readDb();
  const norm = productId.trim().toLowerCase();
  if (!force && db.wishNotifies.some((n) => n.productId.toLowerCase() === norm && n.sent > 0)) {
    return NextResponse.json({ ok: false, error: '该商品的心愿达标邮件已发送过（避免重复打扰；确需重发请 force）' }, { status: 409 });
  }

  // 收件人 = 该商品游客留资邮箱（去重；账号心愿只有 customerId 无邮箱，隐私设计不发）
  const recipients = Array.from(
    new Set(db.wishlistCaptures.filter((c) => c.productId.toLowerCase() === norm).map((c) => c.email))
  ).slice(0, MAX_RECIPIENTS);
  if (recipients.length === 0) {
    return NextResponse.json({ ok: false, error: '该商品心愿池暂无留资邮箱（游客留资为 0）' }, { status: 400 });
  }

  // 商品名/链接：快照 join（asin 大小写不敏感），join 不到用 id 兜底
  let title = productId;
  let handlePath = '/best-sellers/';
  try {
    const snap = loadSnapshot();
    const asin = productId.replace(/^makimoo-/i, '');
    const p = snap.products.find((x) => x.asin.toLowerCase() === asin.toLowerCase());
    if (p) {
      title = p.title;
      handlePath = `/products/${p.handle}/`;
    }
  } catch {
    // 快照缺失用兜底链接
  }

  let sent = 0;
  let failed = 0;
  for (const to of recipients) {
    const r = await resendSend(to, `${title} is now available`, wishUnlockedEmail(title, `${SITE_BASE}${handlePath}`));
    if (r.sent) sent += 1;
    else failed += 1;
  }

  db.wishNotifies.push({
    productId,
    at: new Date().toISOString(),
    recipients: recipients.length,
    sent,
    ...(failed > 0 ? { reason: `${failed} failed` } : {}),
    by: guard.user.username,
    role: guard.user.role,
  });
  writeDb(db);
  appendAudit(guard.user.username, guard.user.role, 'wish-notify', productId, `recipients=${recipients.length}, sent=${sent}`);

  return NextResponse.json({ ok: true, recipients: recipients.length, sent, failed });
}

/** GET：心愿达标邮件发送台账（看板展示用，最新在前） */
export async function GET() {
  const db = readDb();
  return NextResponse.json({ notifies: [...db.wishNotifies].reverse() });
}
