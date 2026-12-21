'use client';

import { useEffect, useState } from 'react';
import V2CarouselRow from './V2CarouselRow';
import V2ImageHotspots from './V2ImageHotspots';
import V2LikeHeart, { toggleLike, useLikeCounts } from './V2LikeHeart';
import { v2url } from '@/lib/v2paths';
import { getShopifyStatus, savePendingLike } from '@/lib/shopify-auth';
import type { BeforeAfterHotspot } from './hotspots';

export interface InspirationRoomCard {
  image: string;
  alt: string;
  hotspots: BeforeAfterHotspot[];
}

/**
 * V2InspirationRoomRow —— Inspiration 单个房间分区的横滑卡行（2026-11-28 用户定）。
 * 卡片 3:4 圆角 + 产品热点圆点；View more 链接在分区标题行右侧常驻
 * （2026-11-28 二轮用户定，不再是滑到最后才露出的行尾尾卡）。
 * 卡片尺寸与 Next Drops 区一致：移动端 68vw，桌面 lg:flex-1 + min-w-[440px] 恒定不压缩；
 * 桌面端溢出时由 V2CarouselRow 显示左右箭头。padding/scroll-px 与 Soft Essentials 对齐。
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
  // 点赞（第二期块 2）：imageId = 场景图路径；行级批量拉计数，卡片右下角心形
  const imageIds = cards.map((c) => c.image);
  const hookCounts = useLikeCounts(imageIds);
  const [local, setLocal] = useState<{ counts: Record<string, number>; liked: Record<string, boolean> }>({ counts: {}, liked: {} });
  // 批量拉取为基线，本地 toggle 结果优先（覆盖）
  const merged = { ...hookCounts.counts, ...local.counts };
  const mergedLiked = { ...hookCounts.liked, ...local.liked };
  const [hint, setHint] = useState('');

  // 预防性加固 CONCERN-D（2026-12-16）：bfcache 恢复（pageshow persisted）时本地
  // liked/counts map 可能属于上一会话身份——立即清空本地覆盖层，回落服务端权威基线
  // （本人 ❤ 实时口径不受影响；单次清空，无请求循环）。
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLocal({ counts: {}, liked: {} });
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  async function handleToggle(imageId: string) {
    // P0：先取 verified Shopify 会话。游客 = 本地预点赞（24h TTL），登录后由
    // flushPendingLikes 以 source=prelogin/liked:true 定向重放；绝不 toggle 重放。
    const s = await getShopifyStatus();
    // 修复批 FAIL#8：服务降级 ≠ 未登录。登录用户降级期绝不伪装成游客
    // （不入游客队列、不给 Sign in 引导），只提示稍后重试。
    if (s.unavailable) {
      setHint('Likes are temporarily unavailable. Please try again shortly.');
      setTimeout(() => setHint(''), 2600);
      return;
    }
    if (!s.loggedIn) {
      if (mergedLiked[imageId] === true) {
        setHint('Already saved on this device. Sign in to make it count.');
        return;
      }
      savePendingLike(imageId);
      setLocal((st) => ({ ...st, liked: { ...st.liked, [imageId]: true } }));
      setHint('Like saved on this device. Sign in to make it count.');
      return;
    }
    const r = await toggleLike(imageId, mergedLiked[imageId] !== true);
    if (r.ok) {
      setLocal((s) => ({
        counts: { ...s.counts, [imageId]: r.count },
        liked: { ...s.liked, [imageId]: r.liked },
      }));
      setHint(''); // 成功点赞后清掉常驻提示
    } else {
      setHint(r.error);
      // 登录引导类提示常驻（2026-12-08 用户定：给用户时间点击转跳登录/注册）；
      // 其他错误（网络/服务异常）2.6s 自动消失
      if (!r.error.includes('Sign in')) setTimeout(() => setHint(''), 2600);
    }
  }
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
      {hint && (
        // 悬浮 toast：fixed 钉视口底部，任何滚动位置可见；常驻提示带 × 可手动关闭
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 flex w-fit max-w-[92vw] items-center rounded-lg bg-charcoal/90 px-4 py-1.5 text-xs text-white shadow-lg">
          {hint}
          {hint.includes('Sign in') && (
            <a href={v2url('/account/')} className="ml-2 font-semibold text-brand underline underline-offset-2">
              Sign in
            </a>
          )}
          <button
            onClick={() => setHint('')}
            aria-label="Dismiss"
            className="ml-2 text-white/60 transition hover:text-white"
          >
            ×
          </button>
        </div>
      )}
      <V2CarouselRow className="mt-3 lg:mt-4 flex gap-4 lg:gap-6 overflow-x-auto snap-x snap-mandatory scroll-px-6 lg:scroll-px-10 px-6 lg:px-10 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {cards.map((c) => (
          <div
            key={c.image}
            className="w-[68vw] shrink-0 snap-start lg:w-auto lg:flex-1 lg:min-w-[440px]"
          >
            <div className="relative">
              <V2ImageHotspots
                image={c.image}
                alt={c.alt}
                hotspots={c.hotspots}
                className="rounded-lg"
              />
              <V2LikeHeart
                imageId={c.image}
                count={merged[c.image] || 0}
                liked={mergedLiked[c.image] === true}
                onToggle={handleToggle}
              />
            </div>
          </div>
        ))}
      </V2CarouselRow>
    </div>
  );
}
