'use client';

import { useEffect, useState } from 'react';
import V2CarouselRow from './V2CarouselRow';
import V2ImageHotspots from './V2ImageHotspots';
import V2LikeHeart, { toggleLike, useLikeCounts } from './V2LikeHeart';
import { addPendingLike, getPendingLikes, replayPendingLikes, removePendingLike, socialMe } from '@/lib/social';
import { v2url } from '@/lib/v2paths';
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
  // 点赞（2026-12-07 完整版定稿：登录才计数）：imageId = 场景图路径；行级批量拉计数，卡片右下角心形。
  // 未登录 → 本地预点（localStorage，登录后 replayPendingLikes 自动补记）
  const imageIds = cards.map((c) => c.image);
  const hookCounts = useLikeCounts(imageIds);
  const [local, setLocal] = useState<{ counts: Record<string, number>; liked: Record<string, boolean> }>({ counts: {}, liked: {} });
  const [preLiked, setPreLiked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(getPendingLikes().map((id) => [id, true]))
  );
  const [loggedIn, setLoggedIn] = useState(false);
  // 批量拉取为基线，本地 toggle 结果优先（覆盖）
  const merged = { ...hookCounts.counts, ...local.counts };
  const mergedLiked = { ...hookCounts.liked, ...local.liked, ...preLiked };
  const [hint, setHint] = useState('');
  const [hintLink, setHintLink] = useState(false);

  // 登录态检测 + 登录后补记待预点赞
  useEffect(() => {
    let alive = true;
    socialMe().then(async (me) => {
      if (!alive) return;
      if (me.loggedIn) {
        setLoggedIn(true);
        const remaining = await replayPendingLikes();
        if (remaining < getPendingLikes().length || remaining === 0) {
          // 有补记发生：批量计数会滞后一次刷新（下次进页自动对齐），本地立即把预点转正
          setPreLiked((prev) => {
            const next: Record<string, boolean> = {};
            for (const id of getPendingLikes()) next[id] = true;
            return next;
          });
        }
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleToggle(imageId: string) {
    // 未登录：本地预点/取消（登录后自动补记），不请求服务端
    if (!loggedIn) {
      const nowLiked = !preLiked[imageId];
      setPreLiked((s) => ({ ...s, [imageId]: nowLiked }));
      if (nowLiked) addPendingLike(imageId);
      else removePendingLike(imageId);
      setHint(nowLiked ? '已预点，登录后自动计入' : '已取消预点');
      setHintLink(nowLiked);
      setTimeout(() => setHint(''), 2600);
      return;
    }
    const r = await toggleLike(imageId);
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
                count={(merged[c.image] || 0) + (preLiked[c.image] && !mergedLiked[c.image] ? 1 : 0)}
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
