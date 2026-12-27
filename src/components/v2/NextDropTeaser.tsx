'use client';

/**
 * Drop 主页 Next Drop 模块底部（4C e2，方案 8.5B）：只显示建议数 + 回复数 + 1–2 条
 * 精选建议（ops_status=selected 且 approved）+ Join the discussion 入口。
 * 占位主题（description/themeTags 空）→ 降级显示 "Theme coming soon" 但计数/入口照常。
 * COMMUNITY_ENABLED 构建期常量：关闭不渲染、不请求。
 */
import { useEffect, useState } from 'react';
import { COMMUNITY_ENABLED } from '@/data/community-flag';
import { v2url } from '@/lib/v2paths';

interface Suggestion {
  id: string;
  body: string;
  author: string;
  createdAt: number;
}

export default function NextDropTeaser() {
  const [counts, setCounts] = useState<{ suggestionCount: number; replyCount: number } | null>(null);
  const [featured, setFeatured] = useState<Suggestion[]>([]);

  useEffect(() => {
    if (!COMMUNITY_ENABLED) return;
    let alive = true;
    (async () => {
      try {
        const [c, f] = await Promise.all([
          fetch('/api/community/suggestions?limit=1', { credentials: 'same-origin' }),
          fetch('/api/community/suggestions?featured=1&limit=2', { credentials: 'same-origin' }),
        ]);
        const cj = (await c.json().catch(() => null)) as { ok?: boolean; counts?: { suggestionCount: number; replyCount: number } } | null;
        const fj = (await f.json().catch(() => null)) as { ok?: boolean; suggestions?: Suggestion[] } | null;
        if (!alive) return;
        if (cj?.ok) setCounts(cj.counts ?? { suggestionCount: 0, replyCount: 0 });
        if (fj?.ok) setFeatured(fj.suggestions ?? []);
      } catch {
        if (alive) {
          setCounts({ suggestionCount: 0, replyCount: 0 });
          setFeatured([]);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!COMMUNITY_ENABLED) return null;

  return (
    <div className="mt-8 rounded-2xl border border-warm-gray bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm font-semibold text-charcoal">
          {counts
            ? `${counts.suggestionCount} suggestion${counts.suggestionCount === 1 ? '' : 's'} · ${counts.replyCount} repl${counts.replyCount === 1 ? 'y' : 'ies'}`
            : 'Loading discussion…'}
        </div>
        <a
          href={v2url('/next-drop/#discussion')}
          className="rounded-full bg-brand px-6 py-2.5 text-xs font-semibold text-white hover:opacity-90"
        >
          Join the discussion
        </a>
      </div>
      {featured.length > 0 && (
        <div className="mt-4 space-y-3">
          {featured.map((s) => (
            <div key={s.id} className="rounded-xl bg-off-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-brand">Featured suggestion</p>
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-charcoal">{s.body}</p>
              <p className="mt-1.5 text-[11px] text-charcoal-light">{s.author}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
