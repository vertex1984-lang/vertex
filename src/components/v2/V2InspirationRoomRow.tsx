'use client';

import V2CarouselRow from './V2CarouselRow';
import V2ImageHotspots from './V2ImageHotspots';
import V2LikeHeart from './V2LikeHeart';
import { CommentBadge, useCommentCounts, useSocialLikeState } from './useSocialLikes';
import { v2url } from '@/lib/v2paths';
import type { BeforeAfterHotspot } from './hotspots';

export interface InspirationRoomCard {
  image: string;
  alt: string;
  hotspots: BeforeAfterHotspot[];
  /** 场景详情路径（/scenes/{slug}/，仅场景卡有）——卡片=入口：整卡点击跳详情评价区（三期方案A） */
  sceneHref?: string;
}

/**
 * V2InspirationRoomRow —— Inspiration 单个房间分区的横滑卡行（2026-11-28 用户定）。
 * 卡片 3:4 圆角 + 产品热点圆点；View more 链接在分区标题行右侧常驻
 * （2026-11-28 二轮用户定，不再是滑到最后才露出的行尾尾卡）。
 * 卡片尺寸与 Next Drops 区一致：移动端 68vw，桌面 lg:flex-1 + min-w-[440px] 恒定不压缩；
 * 桌面端溢出时由 V2CarouselRow 显示左右箭头。padding/scroll-px 与 Soft Essentials 对齐。
 * 社交三期（2026-12-08）：点赞逻辑抽到 useSocialLikeState（三页共用同口径）；
 * 场景卡整卡为入口跳 /scenes/{slug}/#comments（热点圆点 preventDefault 不受影响），
 * 左下角评论数角标（batch useCommentCounts，挂载后异步取不阻塞首屏）。
 */
export default function V2InspirationRoomRow({
  label,
  viewMoreHref,
  cards,
  tight = false,
}: {
  label: string;
  viewMoreHref: string;
  cards: InspirationRoomCard[];
  /** 首个分区：与 Inspiration 主标题的间距收紧（2026-11-28 用户定），分区间距不变 */
  tight?: boolean;
}) {
  // 点赞（2026-12-07 完整版定稿：登录才计数）：imageId = 场景图路径；行级批量拉计数，卡片右下角心形。
  const imageIds = cards.map((c) => c.image);
  const like = useSocialLikeState(imageIds);
  // 评论数角标（需求3）：仅场景卡；slug 从 sceneHref 提取
  const sceneSlugs = cards
    .map((c) => c.sceneHref?.match(/^\/scenes\/([^/?#]+)\/?$/)?.[1])
    .filter((s): s is string => Boolean(s));
  const commentCounts = useCommentCounts(sceneSlugs);

  return (
    <div className={tight ? 'mt-4 lg:mt-6' : 'mt-10 lg:mt-16'}>
      <div className="flex items-end justify-between gap-4 px-6 lg:px-10">
        <h3 className="text-base lg:text-xl font-bold tracking-tight text-charcoal">
          {label}
        </h3>
        <a
          href={v2url(viewMoreHref)}
          className="group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand"
        >
          <span className="border-b border-brand/40 pb-0.5 transition-colors group-hover:border-brand">
            View more
          </span>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-transform group-hover:translate-x-1"
            aria-hidden
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </a>
      </div>
      {like.hint && (
        // 悬浮 toast（2026-12-08 用户定）：fixed 钉视口底部，任何滚动位置可见；常驻提示带 × 可手动关闭
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 flex w-fit max-w-[92vw] items-center rounded-lg bg-charcoal/90 px-4 py-1.5 text-xs text-white shadow-lg">
          {like.hint}
          {like.hint.includes('Sign in') && (
            <a href={v2url('/account/')} className="ml-2 font-semibold text-brand underline underline-offset-2">
              Sign in
            </a>
          )}
          <button
            onClick={like.dismissHint}
            aria-label="Dismiss"
            className="ml-2 text-white/60 transition hover:text-white"
          >
            ×
          </button>
        </div>
      )}
      <V2CarouselRow className="mt-3 lg:mt-4 flex gap-4 lg:gap-6 overflow-x-auto snap-x snap-mandatory scroll-px-6 lg:scroll-px-10 px-6 lg:px-10 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {cards.map((c) => {
          const slug = c.sceneHref?.match(/^\/scenes\/([^/?#]+)\/?$/)?.[1];
          const card = (
            <div className="relative">
              <V2ImageHotspots
                image={c.image}
                alt={c.alt}
                hotspots={c.hotspots}
                className="rounded-lg"
              />
              <V2LikeHeart
                imageId={c.image}
                count={like.counts[c.image] || 0}
                liked={like.liked[c.image] === true}
                onToggle={like.toggle}
              />
              {/* 评论数角标（需求3 方案A）：卡片=入口，点击整卡跳详情评价区 */}
              {slug && <CommentBadge count={commentCounts[slug] || 0} />}
            </div>
          );
          return (
            <div
              key={c.image}
              className="w-[68vw] shrink-0 snap-start lg:w-auto lg:flex-1 lg:min-w-[440px]"
            >
              {c.sceneHref ? (
                <a
                  href={`${v2url(c.sceneHref)}#comments`}
                  className="group block"
                >
                  {card}
                </a>
              ) : (
                card
              )}
            </div>
          );
        })}
      </V2CarouselRow>
    </div>
  );
}
