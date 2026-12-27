'use client';

/**
 * PDP Real Homes（4B 验收缺口 7，方案 7.6）：当前商品的 Verified purchase 内容 →
 * 当前商品其他 Exact item 内容（?handle= 反查即此语义——verified 行优先由 sort=verified
 * + 客户端排序实现）→ 空整块不渲染（官方场景由 SceneSeenInSpace 承接）。
 * COMMUNITY_ENABLED 构建期常量：关闭时不渲染、不请求。
 */

import { useEffect, useState } from 'react';
import { COMMUNITY_ENABLED } from '@/data/community-flag';
import { resolveUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';

interface PostCard {
  id: string;
  verifiedPurchase: boolean;
  author: string;
  roomType: string;
  publishedAt: number;
  images: Array<{ id: string; url: string; alt: string | null }>;
  products: Array<{ handle: string; relation: 'exact' | 'similar'; verified: boolean }>;
}

export default function CommunityPdpRail({ handle }: { handle: string }) {
  const [posts, setPosts] = useState<PostCard[] | null>(null);

  useEffect(() => {
    if (!COMMUNITY_ENABLED) return;
    let alive = true;
    (async () => {
      try {
        const r = await fetch(`/api/community/posts?type=real_home&handle=${encodeURIComponent(handle)}&limit=6&sort=verified`, {
          credentials: 'same-origin',
        });
        const j = (await r.json().catch(() => null)) as { ok?: boolean; posts?: PostCard[] } | null;
        if (!alive) return;
        if (r.ok && j?.ok) {
          const all = j.posts ?? [];
          // 7.6 PDP：Verified purchase 内容 → 其他 Exact item 内容
          const exactVerified = all.filter((p) => p.products.some((x) => x.handle === handle && x.relation === 'exact' && x.verified));
          const exactOther = all.filter((p) => !exactVerified.includes(p) && p.products.some((x) => x.handle === handle && x.relation === 'exact'));
          const rest = all.filter((p) => !exactVerified.includes(p) && !exactOther.includes(p));
          setPosts([...exactVerified, ...exactOther, ...rest].slice(0, 4));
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
  }, [handle]);

  if (!COMMUNITY_ENABLED) return null;
  if (!posts || posts.length === 0) return null;

  return (
    <section className="mt-14">
      <h2 className="text-lg font-extrabold tracking-tight text-charcoal">
        Real Homes
        <span className="ml-2 text-sm font-semibold text-brand">seen with this item</span>
      </h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {posts.map((p) => (
          <a key={p.id} href={v2url(`/community/?p=${encodeURIComponent(p.id)}`)} className="group">
            <div className="overflow-hidden rounded-xl bg-off-white">
              {p.images[0] ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={resolveUrl(p.images[0].url)}
                  alt={p.images[0].alt || `Real home by ${p.author}`}
                  loading="lazy"
                  className="aspect-square w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                />
              ) : (
                <div className="aspect-square w-full bg-warm-gray/30" />
              )}
            </div>
            <p className="mt-1.5 truncate text-[11px] font-semibold text-charcoal">
              {p.author}
              {p.verifiedPurchase && <span className="ml-1 text-brand">· Verified purchase</span>}
            </p>
          </a>
        ))}
      </div>
    </section>
  );
}
