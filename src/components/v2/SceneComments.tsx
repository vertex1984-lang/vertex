'use client';

/**
 * SceneComments —— /scenes/[slug] 底部评价区（社交三期 2026-12-08 需求2）。
 * 看：倒序列表，每页 10 条 load more；邮箱脱敏前缀 + 日期 + 内容（纯文本，换行保留）。
 * 写：登录用户可发 1 条（≤500 字双校验，textarea maxLength 截断 + 服务端拒绝）；
 *     未登录 → /account 邮箱验证码登录引导（不报错不跳死链）。
 * 删/改：本期不做。防灌：每人每场景限 1 条（服务端拒绝，前端发表成功后即收起输入框）。
 * 诚实原则：不种假数据，空态 = "Be the first to share your thoughts"；
 * SOCIAL_KV 降级 → "Comments are coming soon."，页面其余部分不受影响。
 * 深链：场景卡带 #comments 跳进来时（需求3 方案A），挂载后自动滚动到本区。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchComments, postComment, type SceneComment } from '@/lib/social';
import { socialMe } from '@/lib/social';

const MAX_LEN = 500;

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function SceneComments({ scene }: { scene: string }) {
  const [items, setItems] = useState<SceneComment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [degraded, setDegraded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);
  const [posted, setPosted] = useState(false); // 本会话已发表（每人每场景限1条）
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const loadMoreRef = useRef<HTMLButtonElement | null>(null);

  const load = useCallback(
    async (p: number, replace: boolean) => {
      setLoading(true);
      const r = await fetchComments(scene, p);
      if (r.ok) {
        setDegraded(r.degraded === true);
        setTotal(r.total);
        setHasMore(r.hasMore);
        setPage(p);
        setItems((prev) => {
          if (replace) return r.comments;
          const seen = new Set(prev.map((comment) => comment.id));
          return [...prev, ...r.comments.filter((comment) => !seen.has(comment.id))];
        });
      } else {
        // 留空降级铁律：接口不可用（KV 缺失/本地静态 404/网络异常）→ 友好提示，不阻塞页面
        setDegraded(true);
      }
      setLoading(false);
    },
    [scene]
  );

  useEffect(() => {
    load(1, true);
    socialMe().then((me) => setLoggedIn(me.loggedIn));
    // 深链滚动（卡面角标 /#comments 进来）：首屏大图加载会顶飞锚点定位（2026-12-09 用户实测
    // 单次 scrollIntoView 落在顶部），改为轮询滚动直到评论区真正到达视口，4 秒上限防劫持手动滚动
    if (typeof window !== 'undefined' && window.location.hash === '#comments') {
      let tries = 0;
      const timer = window.setInterval(() => {
        tries += 1;
        const el = document.getElementById('comments');
        if (!el) return;
        const top = el.getBoundingClientRect().top;
        if (top > -60 && top < window.innerHeight * 0.55) {
          window.clearInterval(timer); // 已到位
          return;
        }
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (tries >= 13) window.clearInterval(timer);
      }, 300);
    }
  }, [load]);

  async function submit() {
    const trimmed = text.trim();
    if (!trimmed) {
      setError('Please write something first.');
      return;
    }
    if (trimmed.length > MAX_LEN) {
      setError(`Reviews are limited to ${MAX_LEN} characters.`);
      return;
    }
    setSubmitting(true);
    setError('');
    const r = await postComment(scene, trimmed);
    if (r.ok) {
      setItems((prev) => [r.comment, ...prev]);
      setTotal((t) => t + 1);
      setText('');
      setPosted(true);
    } else {
      setError(r.error);
    }
    setSubmitting(false);
  }

  return (
    <section id="comments" className="mx-auto max-w-3xl scroll-mt-24 px-4 pt-10 lg:pt-14">
      <h2 className="text-lg lg:text-xl font-bold text-charcoal">
        Reviews{' '}
        {total > 0 && <span className="ml-1 text-sm font-semibold text-charcoal/50">({total})</span>}
      </h2>

      {/* 写评价 */}
      <div className="mt-4">
        {posted ? (
          <p className="rounded-lg border border-warm-gray bg-cream px-4 py-3 text-sm text-charcoal/70">
            Thanks for sharing your thoughts! You can post one review per scene.
          </p>
        ) : loggedIn ? (
          <div className="rounded-lg border border-warm-gray bg-white p-3">
            <textarea
              value={text}
              maxLength={MAX_LEN}
              onChange={(e) => setText(e.target.value)}
              placeholder="Share your thoughts about this room..."
              rows={3}
              className="w-full resize-none rounded-md border border-warm-gray bg-cream/50 p-3 text-sm text-charcoal placeholder:text-charcoal/35 focus:border-brand focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-xs text-charcoal/40">{text.length}/{MAX_LEN}</span>
              <button
                type="button"
                onClick={submit}
                disabled={submitting || !text.trim()}
                className="h-9 shrink-0 rounded-full bg-brand px-5 text-sm font-semibold text-cream transition hover:bg-brand-dark active:scale-[0.98] disabled:opacity-60"
              >
                {submitting ? 'Posting...' : 'Post'}
              </button>
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-warm-gray bg-cream px-4 py-3 text-sm text-charcoal/70">
            <a
              href="/account"
              className="font-semibold text-brand underline underline-offset-4 hover:text-charcoal"
            >
              Sign in
            </a>{' '}
            with your email to share your thoughts.
          </p>
        )}
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </div>

      {/* 评价列表 */}
      <div className="mt-6">
        {degraded ? (
          <p className="py-4 text-sm text-charcoal/50">Comments are coming soon.</p>
        ) : items.length === 0 && !loading ? (
          <p className="py-4 text-sm text-charcoal/50">Be the first to share your thoughts</p>
        ) : (
          <ul className="divide-y divide-warm-gray/60">
            {items.map((c) => (
              <li key={c.id} className="py-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-semibold text-charcoal">{c.email}</span>
                  <span className="text-xs text-charcoal/40">{formatDate(c.createdAt)}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-charcoal/80">
                  {c.text}
                </p>
              </li>
            ))}
          </ul>
        )}
        {hasMore && !loading && (
          <button
            ref={loadMoreRef}
            type="button"
            onClick={() => load(page + 1, false)}
            className="mt-4 block w-full rounded-full border border-charcoal/20 py-2.5 text-sm font-semibold text-charcoal/70 transition hover:border-charcoal/40 hover:text-charcoal"
          >
            Load more
          </button>
        )}
        {loading && <p className="py-3 text-xs text-charcoal/40">Loading…</p>}
      </div>
    </section>
  );
}
