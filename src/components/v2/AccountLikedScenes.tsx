'use client';

import { useEffect, useState } from 'react';
import V2LikeHeart, { toggleLike } from './V2LikeHeart';
import { v2url } from '@/lib/v2paths';
import { useShopifyStatus } from '@/lib/use-shopify-status';

export interface LikedSceneMeta {
  href: string;
  image: string;
  alt: string;
}

/**
 * /account "Scenes you liked" 区块（缺口三，2026-12-16）：
 * - GET /api/social/like?mine=1（verified 会话）→ 逐项回查后的权威 liked 列表
 * - imageId → 场景卡（服务端 mergedLookbookItems 映射经 props 传入），点击进场景页
 * - 每张卡 V2LikeHeart 可取消点赞，取消后即时移出列表
 * - 游客不渲染；空态引导去 Inspiration；加载失败诚实可重试，无死循环
 */
export default function AccountLikedScenes({ scenesByImage }: { scenesByImage: Record<string, LikedSceneMeta> }) {
  const { status, loading } = useShopifyStatus();
  const [liked, setLiked] = useState<string[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [fetching, setFetching] = useState(false);

  async function load() {
    if (fetching) return;
    setFetching(true);
    setUnavailable(false);
    try {
      const r = await fetch('/api/social/like?mine=1', { credentials: 'same-origin', cache: 'no-store' });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; loggedIn?: boolean; liked?: string[]; unavailable?: boolean } | null;
      if (!r.ok || !j || j.unavailable) {
        setUnavailable(true);
        setLiked(null);
        return;
      }
      setLiked(j.loggedIn ? j.liked || [] : null);
    } catch {
      setUnavailable(true);
      setLiked(null);
    } finally {
      setFetching(false);
    }
  }

  useEffect(() => {
    if (status?.loggedIn && liked === null && !unavailable) void load();
    if (status && status.loggedIn === false) {
      setLiked(null);
      setUnavailable(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.loggedIn, status?.customerId]);

  async function unlike(imageId: string) {
    const r = await toggleLike(imageId, false);
    if (r.ok) setLiked((cur) => (cur || []).filter((id) => id !== imageId));
  }

  if (loading || !status?.loggedIn) return null; // 游客不显示该区块

  const scenes = (liked || []).map((id) => ({ id, meta: scenesByImage[id] })).filter((s) => !!s.meta);

  return (
    <section className="rounded-2xl border border-warm-gray bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-charcoal">Scenes you liked</h2>
        <a href={v2url('/inspiration/')} className="text-xs font-semibold text-brand hover:underline underline-offset-2">
          Browse Inspiration
        </a>
      </div>

      {unavailable ? (
        <div className="mt-3 rounded-xl bg-cream p-3">
          <p className="text-xs text-charcoal-light">
            We couldn&apos;t load your liked scenes just now — your likes are safe. Please retry.
          </p>
          <button
            onClick={() => void load()}
            disabled={fetching}
            className="mt-2 rounded-full border-2 border-brand px-4 py-1 text-xs font-semibold text-brand transition hover:bg-brand hover:text-cream disabled:opacity-50"
          >
            {fetching ? 'Loading…' : 'Retry'}
          </button>
        </div>
      ) : liked !== null && scenes.length === 0 ? (
        <p className="mt-3 text-xs text-charcoal-light">
          No liked scenes yet — explore Inspiration and tap a heart to save a look you love.
        </p>
      ) : liked !== null ? (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {scenes.map(({ id, meta }) => (
            <li key={id} className="relative overflow-hidden rounded-xl border border-warm-gray">
              <a href={v2url(meta.href)} className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={meta.image} alt={meta.alt} className="aspect-[4/3] w-full object-cover" />
                <span className="absolute bottom-2 left-2 max-w-[75%] rounded-lg bg-charcoal/80 px-2 py-1 text-[10px] font-semibold text-cream">
                  View scene
                </span>
              </a>
              <div className="absolute right-2 top-2">
                <V2LikeHeart imageId={id} count={0} liked onToggle={() => void unlike(id)} />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
