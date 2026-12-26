'use client';

/**
 * 我的内容（4B 步骤 f2，方案 7.4）：本人全部状态帖 + 驳回原因 + 编辑重投 + 删除。
 * 数据 = GET /api/community/mine；重投 = PATCH /api/community/posts/[id]（回 pending）；
 * 删除 = DELETE（软删）。未登录 → 登录引导；空态诚实。
 */

import { useCallback, useEffect, useState } from 'react';
import { v2url } from '@/lib/v2paths';

interface MyPost {
  id: string;
  status: string;
  statusDisplay: string;
  body: string;
  roomType: string;
  verifiedPurchase: boolean;
  commentCount: number;
  rejectionNote?: string;
  createdAt: number;
  images: Array<{ id: string; r2Key: string; position: number; status: string }>;
  products: Array<{ handle: string; relation: 'exact' | 'similar'; verified: boolean }>;
}

export default function CommunityMyContent() {
  const [items, setItems] = useState<MyPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [needLogin, setNeedLogin] = useState(false);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const r = await fetch('/api/community/mine', { credentials: 'same-origin' });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; items?: MyPost[]; needLogin?: boolean } | null;
      if (r.status === 401 || j?.needLogin) {
        setNeedLogin(true);
      } else if (r.ok && j?.ok) {
        setItems(j.items ?? []);
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function resubmit(id: string) {
    if (!editBody.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(`/api/community/posts/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: editBody.trim() }),
      });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!r.ok || !j?.ok) {
        setError(j?.error || 'Could not re-submit — please try again.');
        return;
      }
      setEditing(null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(`/api/community/posts/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!r.ok) {
        setError('Could not delete — please try again.');
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (needLogin) {
    return (
      <div className="px-6 py-24 text-center">
        <p className="text-sm text-charcoal-light">Sign in to see your shared spaces.</p>
        <a href={v2url('/login/')} className="mt-4 inline-block rounded-full bg-brand px-6 py-3 text-xs font-semibold text-white hover:opacity-90">
          Sign in
        </a>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand">My content</p>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-charcoal lg:text-3xl">Your shared spaces</h1>

      {loading && <p className="mt-10 text-sm text-charcoal-light">Loading…</p>}
      {failed && <p className="mt-10 text-sm text-charcoal-light">Couldn&apos;t load right now — please refresh.</p>}
      {!loading && !failed && items.length === 0 && (
        <div className="mt-10 text-center">
          <p className="text-sm text-charcoal-light">You haven&apos;t shared any spaces yet.</p>
          <a href={v2url('/community/new')} className="mt-4 inline-block rounded-full bg-brand px-6 py-3 text-xs font-semibold text-white hover:opacity-90">
            Share your space
          </a>
        </div>
      )}

      <div className="mt-8 space-y-4">
        {items.map((p) => (
          <div key={p.id} className="rounded-2xl border border-warm-gray bg-white p-5">
            <div className="flex items-center justify-between">
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                  p.status === 'approved'
                    ? 'bg-green-100 text-green-800'
                    : p.status === 'rejected'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-off-white text-charcoal'
                }`}
              >
                {p.statusDisplay}
              </span>
              <span className="text-[11px] text-charcoal-light">{p.commentCount} comment{p.commentCount === 1 ? '' : 's'}</span>
            </div>
            {p.rejectionNote && <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs leading-relaxed text-red-700">Review note: {p.rejectionNote}</p>}
            {editing === p.id ? (
              <div className="mt-3">
                <textarea
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  maxLength={500}
                  rows={3}
                  className="w-full rounded-xl border border-warm-gray p-3 text-sm text-charcoal"
                />
                <div className="mt-2 flex gap-3 text-xs font-semibold">
                  <button onClick={() => void resubmit(p.id)} disabled={busy} className="rounded-full bg-brand px-5 py-2 text-white disabled:opacity-50">
                    Re-submit for review
                  </button>
                  <button onClick={() => setEditing(null)} className="text-charcoal-light hover:text-charcoal">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-charcoal">{p.body}</p>
            )}
            <p className="mt-3 text-[11px] text-charcoal-light">
              {p.products.length} linked product{p.products.length === 1 ? '' : 's'}
              {p.verifiedPurchase ? ' · Verified purchase' : ''}
            </p>
            {/* 验收缺口 9：缩略图（作者分支可读自己的待审图；removed 图不渲染、onError 隐藏防破图——复测 6） */}
            {p.images.filter((img) => img.status !== 'removed').length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {p.images
                  .filter((img) => img.status !== 'removed')
                  .map((img) => (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      key={img.id}
                      src={`/api/community/images/${encodeURIComponent(img.r2Key)}`}
                      alt={`Photo ${img.position}`}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="h-16 w-16 rounded-lg border border-warm-gray object-cover"
                    />
                  ))}
              </div>
            )}
            {editing !== p.id && (
              <div className="mt-3 flex gap-3 text-[11px] font-semibold">
                {(p.status === 'rejected' || p.status === 'unpublished') && (
                  <button
                    onClick={() => {
                      setEditing(p.id);
                      setEditBody(p.body);
                    }}
                    className="text-brand hover:underline"
                  >
                    Edit & re-submit
                  </button>
                )}
                {/* F5：Pending（含 draft）帖也可删除——发布页承诺 "delete it anytime"（方案 7.4） */}
                {p.status !== 'approved' && (
                  <button onClick={() => void remove(p.id)} className="text-charcoal-light hover:text-charcoal">
                    Delete
                  </button>
                )}
                {p.status === 'approved' && (
                  <>
                    <button onClick={() => void remove(p.id)} className="text-charcoal-light hover:text-charcoal">
                      Delete
                    </button>
                    <a href={v2url(`/community/?p=${encodeURIComponent(p.id)}`)} className="text-charcoal-light hover:text-charcoal">
                      View public page
                    </a>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {error && <p className="mt-4 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  );
}
