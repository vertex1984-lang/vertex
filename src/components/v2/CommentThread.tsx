'use client';

import { useCallback, useEffect, useState } from 'react';
import { v2url } from '@/lib/v2paths';
import { trackEvent } from '@/lib/gtag';
import { useShopifyStatus } from '@/lib/use-shopify-status';

/**
 * CommentThread —— 统一评论组件（4A 任务6，方案 6.3/8.5E）。
 *
 * - 目标无关：props 传 targetType/targetId（scene | community_post | drop_theme），
 *   后续场景详情页替换 SceneComments、4B/4C 详情页复用同一组件。
 * - 游客可读 approved 公开列表；发表/举报需登录（401 → 统一登录入口，不发独立会话）。
 * - 提交 = pending，审核后公开（响应/界面如实告知，不冒充已公开）；
 *   幂等 requestId（一次提交一个，防重复）；单层回复；作者可软删除自己的评论；
 *   举报需登录 + 必填原因。
 * - 纯文本渲染（body 按纯文本插入，无 HTML）；不公开邮箱或 Customer ID（作者显示 Member ####）。
 * - 数据源：/api/social/comment-thread + /api/social/comment-report（D1，动态读取，
 *   新评论/审核变化不触发主站重建——方案 10.2）。
 */

export interface PublicCommentView {
  id: string;
  parentId: string | null;
  body: string;
  author: string;
  createdAt: number;
  isAuthorReply: boolean;
}

/** 请求路径常量（测试窗口对照用）：列表/发表/删除 = THREAD_API，举报 = REPORT_API */
export const THREAD_API = '/api/social/comment-thread';
export const REPORT_API = '/api/social/comment-report';

function fmtTime(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

export default function CommentThread({ targetType, targetId }: { targetType: string; targetId: string }) {
  const { status } = useShopifyStatus();
  const loggedIn = status?.loggedIn === true;
  const [items, setItems] = useState<PublicCommentView[]>([]);
  // 4B f1（方案 7.9）：登录用户自己的 pending/rejected 评论（仅本人可见，API `mine` 字段）
  const [mine, setMine] = useState<Array<{ id: string; body: string; status: string; createdAt: number; author: string }>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');

  const requestIdRef = useCallback(() => crypto.randomUUID(), []);

  const load = useCallback(
    async (p: number, append: boolean) => {
      setLoading(true);
      setLoadFailed(false);
      try {
        const r = await fetch(
          `${THREAD_API}?target_type=${encodeURIComponent(targetType)}&target_id=${encodeURIComponent(targetId)}&page=${p}`,
          { credentials: 'same-origin' }
        );
        const j = (await r.json().catch(() => null)) as
          | { ok?: boolean; comments?: PublicCommentView[]; total?: number; hasMore?: boolean; mine?: Array<{ id: string; body: string; status: string; createdAt: number; author: string }> }
          | null;
        if (r.ok && j?.ok) {
          setItems((prev) => (append ? [...prev, ...(j.comments ?? [])] : j.comments ?? []));
          setMine(j.mine ?? []);
          setTotal(j.total ?? 0);
          setHasMore(j.hasMore === true);
          setPage(p);
        } else {
          setLoadFailed(true);
        }
      } catch {
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [targetType, targetId]
  );

  useEffect(() => {
    void load(1, false);
  }, [load]);

  async function submit() {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(THREAD_API, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType,
          targetId,
          body: clean,
          parentId: replyTo ?? undefined,
          requestId: requestIdRef(),
        }),
      });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;
      if (r.status === 401) {
        setError('Sign in to comment.');
        return;
      }
      if (!r.ok || !j?.ok) {
        setError(j?.error || 'Something went wrong. Please try again.');
        return;
      }
      trackEvent('comment_submit', { targetType });
      setText('');
      setReplyTo(null);
      setNotice(j.message || 'Comment submitted.');
      void load(1, false);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch(`${THREAD_API}?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (r.ok) {
        setNotice('Your comment was removed.');
        void load(1, false);
      }
    } finally {
      setBusy(false);
    }
  }

  async function report() {
    if (!reportTarget || !reportReason.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(REPORT_API, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentId: reportTarget, reason: reportReason.trim() }),
      });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; message?: string } | null;
      if (r.status === 401) {
        setError('Sign in to report a comment.');
        return;
      }
      setNotice(j?.ok ? j.message || 'Report submitted.' : j?.error || 'Something went wrong.');
      setReportTarget(null);
      setReportReason('');
    } finally {
      setBusy(false);
    }
  }

  const topLevel = items.filter((c) => !c.parentId);
  const repliesOf = (id: string) => items.filter((c) => c.parentId === id);

  return (
    <section className="mx-auto max-w-3xl px-4 pt-10">
      <h2 className="text-lg lg:text-xl font-bold text-charcoal">
        Comments {total > 0 && <span className="text-sm font-normal text-charcoal-light">({total})</span>}
      </h2>

      {/* 发表区（登录后；游客给统一登录入口，不发独立会话） */}
      {loggedIn ? (
        <div className="mt-4">
          {replyTo && (
            <p className="mb-2 text-xs text-charcoal-light">
              Replying to a comment.{' '}
              <button onClick={() => setReplyTo(null)} className="font-semibold text-brand hover:underline">
                Cancel
              </button>
            </p>
          )}
          <label htmlFor="ct-body" className="sr-only">Your comment</label>
          <textarea
            id="ct-body"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Ask about colors, sizes or styling — plain text only."
            className="w-full rounded-xl border border-warm-gray p-3 text-sm text-charcoal outline-none focus:border-brand"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs text-charcoal-light">{text.length}/500 · Reviewed before publishing</span>
            <button
              onClick={() => void submit()}
              disabled={busy || text.trim().length === 0}
              className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-cream transition hover:bg-brand-dark disabled:opacity-60"
            >
              {busy ? 'Sending…' : replyTo ? 'Post reply' : 'Post comment'}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-charcoal-light">
         {' '}
          <a href={typeof window !== 'undefined' ? v2url('/login/?redirect=' + encodeURIComponent(window.location.pathname)) : v2url('/login/')} className="font-semibold text-brand hover:underline">
            Sign in
          </a>{' '}
          to join the discussion.
        </p>
      )}

      {notice && <p className="mt-3 rounded-xl bg-cream p-3 text-xs text-charcoal-light">{notice}</p>}
      {error && <p className="mt-3 rounded-xl bg-cream p-3 text-xs text-charcoal">{error}</p>}

      {/* 列表（approved 公开；主楼 + 单层回复） */}
      <div className="mt-6 space-y-5">
        {loading && page === 1 && <div className="animate-pulse text-xs text-charcoal-light">Loading comments…</div>}
        {/* 4B f1：自己的 pending/rejected 评论（仅登录本人可见，API mine 字段；方案 7.9） */}
        {mine.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-charcoal-light">Your comments awaiting review</p>
            {mine.map((m) => (
              <div key={m.id} className="rounded-2xl border border-dashed border-warm-gray bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-charcoal-light">
                    {m.status === 'pending' ? 'Awaiting review' : 'Rejected — see review note in your account'}
                    <span className="ml-2 font-normal text-charcoal-light">{fmtTime(m.createdAt)}</span>
                  </p>
                  <button onClick={() => void remove(m.id)} className="text-[11px] text-charcoal-light hover:text-charcoal">
                    Delete
                  </button>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-charcoal-light">{m.body}</p>
              </div>
            ))}
          </div>
        )}
        {loadFailed && (
          <p className="text-sm text-charcoal-light">
            Couldn&apos;t load comments right now — please try again later.
          </p>
        )}
        {!loading && !loadFailed && topLevel.length === 0 && (
          <p className="text-sm text-charcoal-light">
            No comments yet. Be the first to comment.
          </p>
        )}
        {topLevel.map((c) => (
          <div key={c.id} className="rounded-2xl border border-warm-gray bg-white p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-charcoal">
                {c.author}
                <span className="ml-2 font-normal text-charcoal-light">{fmtTime(c.createdAt)}</span>
              </p>
              <div className="flex items-center gap-3 text-[11px] text-charcoal-light">
                {/* Reply：已审核评论对任何登录用户开放（单层回复）；游客点 Reply 走统一登录 */}
                {loggedIn ? (
                  <button onClick={() => setReplyTo(c.id)} className="hover:text-brand">
                    Reply
                  </button>
                ) : (
                  <a href={typeof window !== 'undefined' ? v2url('/login/?redirect=' + encodeURIComponent(window.location.pathname)) : v2url('/login/')} className="hover:text-brand">
                    Reply
                  </a>
                )}
                {loggedIn && (
                  <button onClick={() => setReportTarget(c.id)} className="hover:text-charcoal">
                    Report
                  </button>
                )}
                {c.isAuthorReply && (
                  <button onClick={() => void remove(c.id)} className="hover:text-charcoal">
                    Delete
                  </button>
                )}
              </div>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-charcoal">{c.body}</p>

            {/* 单层回复（approved） */}
            {repliesOf(c.id).map((rc) => (
              <div key={rc.id} className="mt-3 rounded-xl bg-cream/60 p-3">
                <p className="text-xs font-semibold text-charcoal">
                  {rc.author}
                  <span className="ml-2 font-normal text-charcoal-light">{fmtTime(rc.createdAt)}</span>
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-charcoal">{rc.body}</p>
              </div>
            ))}
          </div>
        ))}
      </div>

      {hasMore && (
        <div className="mt-5 text-center">
          <button
            onClick={() => void load(page + 1, true)}
            className="rounded-full border-2 border-brand px-5 py-2 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream"
          >
            Load more
          </button>
        </div>
      )}

      {/* 举报弹层（需登录 + 原因必填） */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/40 lg:items-center" onClick={() => setReportTarget(null)}>
          <div className="w-full max-w-md rounded-t-2xl bg-cream p-4 shadow-2xl lg:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm font-semibold text-charcoal">Report this comment</p>
            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              maxLength={300}
              rows={3}
              placeholder="Tell us what's wrong with this comment (required)."
              className="mt-3 w-full rounded-xl border border-warm-gray p-3 text-sm outline-none focus:border-brand"
            />
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => void report()}
                disabled={busy || reportReason.trim().length === 0}
                className="h-10 flex-1 rounded-full bg-brand text-sm font-semibold text-cream disabled:opacity-60"
              >
                Submit report
              </button>
              <button
                onClick={() => setReportTarget(null)}
                className="h-10 flex-1 rounded-full border border-warm-gray text-sm font-semibold text-charcoal-light"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
