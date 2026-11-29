import { NextRequest, NextResponse } from 'next/server';
import { appendAudit } from '@/lib/audit';
import { findEffective, loadSnapshot } from '@/lib/snapshot';
import { getSessionUser } from '@/lib/rbac';
import { readDb, removeChangesByField, upsertChange, type ChangeEntry } from '@/lib/db';

const STATUSES = ['live', 'coming_soon', 'hidden'];

/** PDP 卖点亮片展示口径（与 vertex ProductDetailUpgrade 一致）：描述按句切分取前 5 条 */
function deriveBullets(description: string): string[] {
  return description
    .split(/\.\s+/)
    .filter((s) => s.trim().length > 10)
    .slice(0, 5)
    .map((s) => s.trim().replace(/\s*\.\s*$/, ''));
}

export async function GET(_req: NextRequest, { params }: { params: { handle: string } }) {
  const p = findEffective(params.handle);
  if (!p) return NextResponse.json({ error: '商品不存在' }, { status: 404 });
  const db = readDb();
  const changes = db.changes.filter((c) => c.handle === params.handle);
  return NextResponse.json({
    product: {
      ...p,
      // 卖点亮片回填：覆盖（pending/published 归并）优先，无覆盖按描述切分兜底（前台展示同口径）
      featureBullets: p.featureBullets ?? deriveBullets(p.description ?? ''),
    },
    changes,
  });
}

/** 保存修改：只对真正变化的字段建 pending 条目；与基线相同则清除 pending（等效撤销） */
export async function PATCH(req: NextRequest, { params }: { params: { handle: string } }) {
  const p = findEffective(params.handle);
  if (!p) return NextResponse.json({ error: '商品不存在' }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: '请求格式错误' }, { status: 400 });

  // 操作者（2026-11-29 权限批次：审计日志记真实账号；内容编辑 admin/approver/ops 均可，发布另有限制）
  const operator = await getSessionUser(req);
  const by = operator?.username ?? 'unknown';

  const db = readDb();
  // 基线 = 快照 + 已发布覆盖
  const base: Record<string, string> = {};
  for (const c of db.changes) {
    if (c.handle === params.handle && c.status === 'published') base[c.field] = c.newValue;
  }
  base.title = base.title ?? p.title;
  base.price = base.price ?? String(p.price);
  base.compareAtPrice = base.compareAtPrice ?? (p.compareAtPrice == null ? '' : String(p.compareAtPrice));
  base.status = base.status ?? p.status;

  const results: string[] = [];

  const wantTitle = typeof body.title === 'string' ? body.title.trim() : undefined;
  if (wantTitle !== undefined && wantTitle !== base.title) {
    upsertChange({ handle: params.handle, field: 'title', oldValue: base.title, newValue: wantTitle, note: body.note, by });
    results.push('title');
  } else if (wantTitle !== undefined && wantTitle === base.title) {
    clearPending(params.handle, 'title');
  }

  const num = (v: unknown) => (v === '' || v == null ? '' : String(Number(v)));
  const wantPrice = body.price !== undefined ? num(body.price) : undefined;
  if (wantPrice !== undefined) {
    if (wantPrice === '' || Number.isNaN(Number(wantPrice))) {
      return NextResponse.json({ error: '价格格式不正确' }, { status: 400 });
    }
    if (wantPrice !== base.price) {
      upsertChange({ handle: params.handle, field: 'price', oldValue: base.price, newValue: wantPrice, note: body.note, by });
      results.push('price');
    } else {
      clearPending(params.handle, 'price');
    }
  }

  const wantCompare = body.compareAtPrice !== undefined ? num(body.compareAtPrice) : undefined;
  if (wantCompare !== undefined && wantCompare !== '' && Number.isNaN(Number(wantCompare))) {
    return NextResponse.json({ error: '划线价格式不正确' }, { status: 400 });
  }
  if (wantCompare !== undefined && wantCompare !== base.compareAtPrice) {
    upsertChange({ handle: params.handle, field: 'compareAtPrice', oldValue: base.compareAtPrice, newValue: wantCompare, note: body.note, by });
    results.push('compareAtPrice');
  } else if (wantCompare !== undefined) {
    clearPending(params.handle, 'compareAtPrice');
  }

  const wantStatus = typeof body.status === 'string' ? body.status : undefined;
  if (wantStatus !== undefined) {
    if (!STATUSES.includes(wantStatus)) {
      return NextResponse.json({ error: '状态值不合法' }, { status: 400 });
    }
    if (wantStatus !== base.status) {
      upsertChange({ handle: params.handle, field: 'status', oldValue: base.status, newValue: wantStatus, note: body.note, by });
      results.push('status');
    } else {
      clearPending(params.handle, 'status');
    }
  }

  // 批次 3 任务 3.1/3.2：描述 / 主图覆盖。撤销口径 = 提交空值删除该字段全部条目
  //（pending+published，改回原值=撤销覆盖）；主图 newValue 为 /images/products/<asin>/ 下新上传图的站内 URL
  const wantDescription = typeof body.description === 'string' ? body.description.trim() : undefined;
  if (wantDescription !== undefined) {
    if (wantDescription.length > 5000) {
      return NextResponse.json({ error: '描述过长（≤5000 字符）' }, { status: 400 });
    }
    if (wantDescription.length > 0) {
      // 批次 3+ 快照带基线：oldValue = 当前生效文案（快照+覆盖归并，findEffective 已算好）；
      // 与生效值相同 = 无变化 → 不建/不动 pending（防止把预填文案误存成覆盖）
      const baseDesc = p.description ?? '';
      if (wantDescription !== baseDesc) {
        upsertChange({ handle: params.handle, field: 'description', oldValue: baseDesc, newValue: wantDescription, note: body.note, by });
        results.push('description');
      }
    } else {
      removeChangesByField(params.handle, 'description');
    }
  }

  const wantFeatured = typeof body.featuredImage === 'string' ? body.featuredImage.trim() : undefined;
  if (wantFeatured !== undefined) {
    if (wantFeatured.length > 0) {
      if (!wantFeatured.startsWith('/images/products/')) {
        return NextResponse.json({ error: '主图 URL 非法（应为 /images/products/ 下路径）' }, { status: 400 });
      }
      upsertChange({ handle: params.handle, field: 'featuredImage', oldValue: '', newValue: wantFeatured, note: body.note, by });
      results.push('featuredImage');
    } else {
      removeChangesByField(params.handle, 'featuredImage');
    }
  }

  // 2026-11-29 权限批次任务 6a：卖点亮片（featureBullets）覆盖——编辑页逐条编辑，
  // 前台 PDP 卖点区逐条渲染（原长文案描述字段已从编辑页隐藏）。撤销口径 = 提交空数组。
  const wantBullets = Array.isArray(body?.featureBullets) ? (body.featureBullets as unknown[]) : undefined;
  if (wantBullets !== undefined) {
    const cleaned = wantBullets.map((s) => String(s).trim()).filter((s) => s.length > 0).slice(0, 5);
    if (cleaned.some((s) => s.length > 300)) {
      return NextResponse.json({ error: '单条卖点亮片过长（≤300 字符）' }, { status: 400 });
    }
    if (cleaned.length === 0) {
      // 空数组 = 撤销覆盖（回素材五点基线）
      if (removeChangesByField(params.handle, 'featureBullets') > 0) results.push('featureBullets');
    } else {
      const baseBullets = p.featureBullets ?? deriveBullets(p.description ?? '');
      const same =
        cleaned.length === baseBullets.length && cleaned.every((s, i) => s === baseBullets[i]);
      if (!same) {
        upsertChange({
          handle: params.handle,
          field: 'featureBullets',
          oldValue: JSON.stringify(baseBullets),
          newValue: JSON.stringify(cleaned),
          note: body.note,
          by,
        });
        results.push('featureBullets');
      }
    }
  }

  // 审计日志（任务 4）：改价/改标题/上下架等敏感编辑逐字段记录
  if (results.length > 0 && operator) {
    appendAudit(operator.username, operator.role, 'edit', params.handle, results.join(','));
  }

  return NextResponse.json({ ok: true, changed: results });
}

function clearPending(handle: string, field: ChangeEntry['field'] | string) {
  removeChangesByField(handle, field as ChangeEntry['field']);
}
