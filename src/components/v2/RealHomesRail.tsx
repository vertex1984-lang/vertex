'use client';

/**
 * RealHomesRail —— Drop 主主页真实空间区（4A 任务4 接口；4B f-验收项 7 接真实数据）。
 *
 * 数据 = 客户端拉 /api/community/posts（运行时 D1，静态导出不进构建）。
 * 推荐顺序（方案 7.6，诚实降级）：当前 Drop 的 Exact item 内容 → 历史/未标注内容（仍为
 * 审核通过的真实买家帖）→ 无内容整块不渲染（不放假内容）。COMMUNITY_ENABLED 为构建期
 * 常量：关闭时本组件不渲染任何东西、无请求发出（零死代码）。
 */

import { useEffect, useState } from 'react';
import { COMMUNITY_ENABLED } from '@/data/community-flag';
import { resolveUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';

interface PostCard {
  id: string;
  body: string;
  roomType: string;
  verifiedPurchase: boolean;
  commentCount: number;
  author: string;
  publishedAt: number;
  images: Array<{ id: string; url: string; alt: string | null }>;
  products: Array<{ handle: string; relation: 'exact' | 'similar' }>;
}

export default function RealHomesRail() {
  const [posts, setPosts] = useState<PostCard[] | null>(null);

  useEffect(() => {
    if (!COMMUNITY_ENABLED) return;
    let alive = true;
    (async () => {
      try {
        const r = await fetch('/api/community/posts?type=real_home&limit=12&sort=latest', { credentials: 'same-origin' });
        const j = (await r.json().catch(() => null)) as { ok?: boolean; posts?: PostCard[] } | null;
        if (!alive) return;
        if (r.ok && j?.ok) {
          const all = j.posts ?? [];
          // 7.6：Exact item 内容优先（有商品关联的帖子在前），其余审核通过内容随后
          const withProduct = all.filter((p) => p.products.some((x) => x.relation === 'exact'));
          const rest = all.filter((p) => !withProduct.includes(p));
          setPosts([...withProduct, ...rest].slice(0, 8));
        } else {
          setPosts([]);
        }
      } catch {
        if (alive) setPosts([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!COMMUNITY_ENABLED) return null;
  if (!posts || posts.length === 0) return null;

  return (
    <div className="mt-12">
      <div className="px-6 lg:px-10 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl lg:text-[32px] font-extrabold tracking-tight text-charcoal">
            Real Homes
            <span className="block lg:inline mt-1 lg:mt-0 text-lg lg:text-2xl font-semibold text-brand">
              {' '}From the Makimoo community.
            </span>
          </h2>
          <p className="mt-2 text-xs text-charcoal-light">Original spaces, reviewed before publishing.</p>
        </div>
        <a href={v2url('/community/')} className="shrink-0 text-xs font-semibold text-brand hover:underline">
          Browse all →
        </a>
      </div>
      <div className="mt-6 flex snap-x gap-4 overflow-x-auto px-6 lg:px-10 pb-4">
        {posts.map((p) => (
          <a
            key={p.id}
            href={v2url(`/community/?p=${encodeURIComponent(p.id)}`)}
            className="group w-64 shrink-0 snap-start text-left"
          >
            <div className="overflow-hidden rounded-2xl bg-off-white">
              {p.images[0] ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={resolveUrl(p.images[0].url)}
                  alt={p.images[0].alt || `Real home by ${p.author}`}
                  loading="lazy"
                  className="aspect-[4/5] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                />
              ) : (
                <div className="aspect-[4/5] w-full bg-warm-gray/30" />
              )}
            </div>
            <p className="mt-2 truncate text-xs font-semibold text-charcoal">
              {p.author}
              {p.verifiedPurchase && <span className="ml-1.5 text-brand">· Verified purchase</span>}
            </p>
            <p className="truncate text-xs text-charcoal-light">{p.roomType || 'Home'}</p>
          </a>
        ))}
      </div>
    </div>
  );
}
