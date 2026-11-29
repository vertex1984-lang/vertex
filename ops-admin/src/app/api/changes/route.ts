import { NextRequest, NextResponse } from 'next/server';
import { appendAudit } from '@/lib/audit';
import { readDb, removeChange } from '@/lib/db';
import { requirePublisher } from '@/lib/rbac';

/** 变更清单：pending + published + 新品记录 */
export async function GET() {
  const db = readDb();
  return NextResponse.json({
    pending: db.changes.filter((c) => c.status === 'pending'),
    published: db.changes.filter((c) => c.status === 'published'),
    newPending: db.newProducts.filter((r) => r.status === 'pending'),
    newPublished: db.newProducts.filter((r) => r.status === 'published'),
  });
}

/** 撤销一条修改（2026-11-29 权限批次：撤销与发布同口径——admin/approver 可撤销，ops 403） */
export async function DELETE(req: NextRequest) {
  const guard = await requirePublisher(req);
  if ('error' in guard) return guard.error;
  const { id } = await req.json().catch(() => ({}));
  if (!id) return NextResponse.json({ error: '缺少 id' }, { status: 400 });
  const db = readDb();
  const entry = db.changes.find((c) => c.id === String(id));
  const ok = removeChange(String(id));
  if (ok) {
    appendAudit(
      guard.user.username,
      guard.user.role,
      'revert',
      entry ? `${entry.handle}::${entry.field}` : String(id),
      entry ? `${entry.oldValue || '（空）'} → ${entry.newValue}` : undefined
    );
  }
  return NextResponse.json({ ok, removed: ok ? String(id) : null });
}
