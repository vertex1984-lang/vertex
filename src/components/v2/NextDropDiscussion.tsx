'use client';

/**
 * Next Drop 建议区（4C e2）：提交表单（登录/截止/每账号一条幂等）+ 建议分页列表 +
 * 每条建议的回复讨论（comment-thread drop_theme）。占位主题降级见 /next-drop 页面注释。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { trackEvent } from '@/lib/gtag';

interface Suggestion {
  id: string;
  body: string;
  tags: Record<string, string>;
  inspireImageUrl: string | null;
  wishlistHandle: string | null;
  author: string;
  createdAt: number;
}

export default function NextDropDiscussion() {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [counts, setCounts] = useState<{ suggestionCount: number; replyCount: number } | null>(null);
  void counts; // 计数在 drop-home 模块展示；本组件保留状态供后续回复计数展示
  const [placeholder, setPlaceholder] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestIdRef = useRef(crypto.randomUUID());

  const load = useCallback(async (p: number, append: boolean) => {
    setLoading(true);
    try {
      const r = await fetch(`/api/community/suggestions?page=${p}&limit=10`, { credentials: 'same-origin' });
      const j = (await r.json().catch(() => null)) as
        | { ok?: boolean; suggestions?: Suggestion[]; counts?: { suggestionCount: number; replyCount: number }; hasMore?: boolean; theme?: { placeholder?: boolean } }
        | null;
      if (r.ok && j?.ok) {
        setItems((prev) => (append ? [...prev, ...(j.suggestions ?? [])] : j.suggestions ?? []));
        setCounts(j.counts ?? null);
        setHasMore(j.hasMore === true);
        setPlaceholder(j.theme?.placeholder === true);
        setPage(p);
      } else {
        setItems([]);
      }
    } catch {
      setItems([]);
      setCounts(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(1, false);
  }, [load]);

  async function submit() {
    const clean = body.trim();
    if (!clean || busy) return;
    setError('');
    trackEvent('suggestion_submit_start');
    setBusy(true);
    try {
      const r = await fetch('/api/community/suggestions', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: requestIdRef.current, body: clean }),
      });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; duplicate?: boolean; status?: string; error?: string } | null;
      if (r.status === 401) {
        setError('Sign in to submit a suggestion.');
        return;
      }
      if (r.status === 410) {
        setError('The suggestion window is closed for this theme.');
        return;
      }
      if (!r.ok || !j?.ok) {
        setError(j?.error || 'Something went wrong — please try again.');
        return;
      }
      trackEvent('suggestion_submit', { duplicate: j.duplicate === true });
      setSubmitted(true);
      setBody('');
      await load(1, false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="discussion" className="mt-12 border-t border-warm-gray pt-10 scroll-mt-24">
      <h2 className="text-lg font-extrabold text-charcoal">What should we make next?</h2>
      {placeholder && (
        <p className="mt-2 text-xs text-charcoal-light">
          The theme is still being finalized — suggestions are welcome anytime.
        </p>
      )}

      {/* 提交表单（登录/截止/幂等由接口保证；401/410 如实提示） */}
      {submitted ? (
        <p className="mt-4 rounded-xl bg-off-white p-4 text-sm text-charcoal">
          Your suggestion was submitted for review. You can edit it anytime on this page.
        </p>
      ) : (
        <div className="mt-4">
          <textarea
            id="nds-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="What should we make next? Colors, materials, sizes…"
            className="w-full rounded-xl border border-warm-gray bg-white p-4 text-sm text-charcoal focus:border-brand focus:outline-none"
          />
          {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
          <div className="mt-3 flex items-center justify-between">
            <span className="text-[11px] text-charcoal-light">{body.length}/500 · one suggestion per account</span>
            <button
              onClick={() => void submit()}
              disabled={busy || !body.trim()}
              className="rounded-full bg-brand px-6 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Submitting…' : 'Submit suggestion'}
            </button>
          </div>
        </div>
      )}

      {/* 建议列表（approved；分页） */}
      <div className="mt-8 space-y-4">
        {loading && page === 1 && <p className="text-xs text-charcoal-light">Loading suggestions…</p>}
        {!loading && items.length === 0 && (
          <p className="text-sm text-charcoal-light">No approved suggestions yet — be the first.</p>
        )}
        {items.map((s) => (
          <div key={s.id} className="rounded-2xl border border-warm-gray bg-white p-4">
            <p className="text-xs font-semibold text-charcoal">
              {s.author}
              <span className="ml-2 font-normal text-charcoal-light">{new Date(s.createdAt).toISOString().slice(0, 10)}</span>
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-charcoal">{s.body}</p>
            {Object.keys(s.tags).length > 0 && (
              <p className="mt-2 text-[11px] text-charcoal-light">
                {Object.entries(s.tags).map(([k, v]) => (
                  <span key={k} className="mr-2 inline-block rounded-full bg-off-white px-2.5 py-0.5 font-semibold">
                    {k}: {v}
                  </span>
                ))}
              </p>
            )}
          </div>
        ))}
      </div>
      {hasMore && (
        <div className="mt-6 text-center">
          <button
            onClick={() => void load(page + 1, true)}
            className="rounded-full border border-charcoal px-6 py-2.5 text-xs font-semibold text-charcoal hover:bg-charcoal hover:text-white"
          >
            Load more
          </button>
        </div>
      )}
    </section>
  );
}
