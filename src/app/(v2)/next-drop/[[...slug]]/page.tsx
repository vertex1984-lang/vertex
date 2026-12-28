/**
 * /next-drop —— Inspire the Next Drop（4C e2，方案 8.3/8.5B）。
 * 静态导出：页面壳生成；建议/回复/精选走客户端拉 /api/community/suggestions。
 * 开关：NEXT_PUBLIC_DROP_SOCIAL_ENABLED=1 才生成（gSP + prune 登记，同 4B）。
 * 占位主题降级（lead 要求写清 + harness 覆盖）：
 * - description/themeTags 为空 = 占位主题 → 说明区显示 "Theme details coming soon."、
 *   无标签 chips、不显示日期（ended/between 同口径）；提交区仍开放（无截止 = 不截止）。
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { enrichProductsWithShopifyData } from '@/data/products';
import { NEXT_DROP_THEME } from '@/data/next-drop-theme';
import { DROP_SOCIAL_ENABLED } from '@/data/drop-social';
import NextDropDiscussion from '@/components/v2/NextDropDiscussion';
import V2ProductCard from '@/components/v2/V2ProductCard';
import { COMMUNITY_ENABLED } from '@/data/community-flag';

export function generateStaticParams(): Array<{ slug: string[] }> {
  return [{ slug: [] }];
}

export const dynamicParams = false;

export function generateMetadata(): Metadata {
  // D-12：与页面条件对齐（两个开关都开才输出 metadata）
  if (!DROP_SOCIAL_ENABLED || !COMMUNITY_ENABLED) return {};
  return {
    title: `${NEXT_DROP_THEME.title} — Inspire the Next Drop`,
    alternates: { canonical: '/next-drop/' },
  };
}

export default function NextDropPage() {
  if (!DROP_SOCIAL_ENABLED || !COMMUNITY_ENABLED) notFound();
  const wishlist = NEXT_DROP_THEME.wishlistHandles
    .map((h) => enrichProductsWithShopifyData([{ handle: h } as never]).find(Boolean))
    .filter(Boolean) as never[];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      {/* 主题介绍（占位降级：description 空 → coming soon 文案；不显示日期） */}
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand">Inspire the Next Drop</p>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-charcoal lg:text-3xl">{NEXT_DROP_THEME.title}</h1>
      {NEXT_DROP_THEME.description ? (
        <p className="mt-4 text-sm leading-relaxed text-charcoal">{NEXT_DROP_THEME.description}</p>
      ) : (
        <p className="mt-4 text-sm leading-relaxed text-charcoal-light">
          Theme details coming soon. Tell us what you&apos;d love to see next — suggestions are welcome anytime.
        </p>
      )}
      {NEXT_DROP_THEME.themeTags.length > 0 && (
        <p className="mt-4 text-xs text-charcoal-light">
          {NEXT_DROP_THEME.themeTags.map((t) => (
            <span key={t} className="mr-2 inline-block rounded-full bg-off-white px-3 py-1 font-semibold">{t}</span>
          ))}
        </p>
      )}

      {/* 关联心愿商品（Want it 走原心愿逻辑；空不渲染） */}
      {wishlist.length > 0 && (
        <section className="mt-12">
          <h2 className="text-lg font-extrabold text-charcoal">Wishlist picks for this theme</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {wishlist.map((p: never) => (
              <V2ProductCard key={(p as { id: string }).id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* 建议提交 + 建议列表 + 回复讨论（客户端拉 /api/community/suggestions） */}
      <NextDropDiscussion />
    </div>
  );
}
