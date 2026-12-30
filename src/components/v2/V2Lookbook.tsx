'use client';

import { useEffect, useState } from 'react';
import { resolveUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';
import {
  LOOKBOOK,
  LOOKBOOK_ROOM_LABELS,
  LOOKBOOK_CATEGORY_LABELS,
  type LookbookRoom,
  type LookbookCategory,
} from '@/data/lookbook';
import V2LikeHeart from './V2LikeHeart';
import { CommentBadge, useCommentCounts, useSocialLikeState } from './useSocialLikes';
import SceneHotspotDots, { type LookbookHotspot } from './SceneHotspotDots';

/** 兼容既有 import 口径（lookbook-hotspots.ts 等从本文件取类型）：类型实体在 SceneHotspotDots.tsx */
export type { LookbookHotspot };

/** 场景详情卡判定（社交三期：点赞/评论角标只挂场景卡，imageId=场景图路径口径） */
function sceneSlugOf(href: string): string | null {
  const m = href.match(/^\/scenes\/([^/?#]+)\/?$/);
  return m ? m[1] : null;
}


/** 卡片条目（服务端合并场景图后的口径；category='' 的场景卡只在 All Categories 下出现） */
export interface LookbookCardItem {
  image: string;
  alt: string;
  room: LookbookRoom;
  category: LookbookCategory | '';
  href: string;
}

/**
 * V2Lookbook —— 种草图瀑布流（2026-10-30 重构，用户定）：
 * 全量版在 /scenes/（筛选+全部图），/inspiration 只放 preview 前 N 张 + View all 出口。
 * 筛选：房间（Bedroom/Living Room/...）+ 类目（Bedding/Pillows/...）两组 chips，
 * 组合过滤；CSS columns 瀑布流，移动端单列全出血、桌面 2~3 列。
 * 图卡纯展示 + 整卡跳转（场景详情页 / PDP / 类目页），无 hover 类目标签（2026-11-05 用户定下线）。
 * 卡片列表（2026-11-05 用户定）：85 个场景图（全部有热区）合并进来——服务端页面经
 * lookbook-hotspots.ts 的 mergedLookbookItems() 现算（场景卡 addedAt 新→旧在前，
 * 原 LOOKBOOK 去重接后；场景 room/category 由热区产品多数决自动推导），以 items prop 传入。
 * 产品热区圆点（2026-11-05 用户定）：有锚点数据的图（scenes.ts heroImage /
 * inspiration-scenes.ts after 图命中）在图上叠品牌色实心圆点
 * （样式 = PDP 双图区 "This item" 圆点去掉文字牌），点圆点直接跳对应 PDP，
 * 不弹产品小卡；无锚点的图保持纯图卡。圆点数据同样由服务端页面经
 * lookbook-hotspots.ts 现算传入（scenes.ts 依赖产品库，不进客户端 bundle）。
 * 房间筛选支持 ?room=xxx URL 参数初始化（teaser 房间卡直链，2026-11-02 用户定）。
 * preview 模式：不显示筛选 chips，只取前 N 条。
 */

type RoomFilter = LookbookRoom | 'all';
type CatFilter = LookbookCategory | 'all';

const chipCls = (active: boolean) =>
  `rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
    active
      ? 'bg-charcoal text-white'
      : 'border border-charcoal/15 text-charcoal/70 hover:border-charcoal/40'
  }`;

export default function V2Lookbook({
  preview,
  hotspotsByImage,
  items,
}: {
  preview?: number;
  hotspotsByImage?: Record<string, LookbookHotspot[]>;
  /** 服务端合并后的卡片列表（场景图 + 原 LOOKBOOK 去重）；缺省回退 LOOKBOOK 静态数据 */
  items?: LookbookCardItem[];
}) {
  const [room, setRoom] = useState<RoomFilter>('all');
  const [cat, setCat] = useState<CatFilter>('all');

  const rooms = Object.keys(LOOKBOOK_ROOM_LABELS) as LookbookRoom[];

  // 2026-11-02 用户定：支持 ?room=xxx 初始筛选（首页 Inspiration teaser 各房间卡直链进来）；
  // 静态导出无法用 useSearchParams（需 Suspense），改在挂载后读 window.location（与 products 页同口径）
  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('room');
    if (r && (rooms as string[]).includes(r)) setRoom(r as LookbookRoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cats = Object.keys(LOOKBOOK_CATEGORY_LABELS) as LookbookCategory[];

  const filtered = (items ?? LOOKBOOK).filter(
    (i) => (room === 'all' || i.room === room) && (cat === 'all' || i.category === cat),
  );
  const shown = preview ? filtered.slice(0, preview) : filtered;

  // 社交三期（2026-12-08）：场景卡点赞（imageId=场景图路径，与 /drop-home、/scenes/[slug] 互通）
  // + 评论数角标（batch 拉取挂载后异步进行，不阻塞首屏；非场景卡不挂）
  const sceneSlugs = shown.map((i) => sceneSlugOf(i.href)).filter((s): s is string => Boolean(s));
  const like = useSocialLikeState(
    shown.filter((i) => sceneSlugOf(i.href)).map((i) => i.image),
  );
  const commentCounts = useCommentCounts(sceneSlugs);

  return (
    <div>
      {/* 筛选条：房间一行、类目一行（移动端可横滑）；preview 模式隐藏。
          移动端图瀑布全出血，chips 单独保留 px-4 内边距 */}
      {!preview && (
      <div className="space-y-2.5 px-4 lg:px-0">
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <button className={chipCls(room === 'all')} onClick={() => setRoom('all')}>
            All Rooms
          </button>
          {rooms.map((r) => (
            <button key={r} className={chipCls(room === r)} onClick={() => setRoom(r)}>
              {LOOKBOOK_ROOM_LABELS[r]}
            </button>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <button className={chipCls(cat === 'all')} onClick={() => setCat('all')}>
            All Categories
          </button>
          {cats.map((c) => (
            <button key={c} className={chipCls(cat === c)} onClick={() => setCat(c)}>
              {LOOKBOOK_CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
      </div>
      )}

      {/* 瀑布流 */}
      <div className="mt-6 columns-1 sm:columns-2 2xl:columns-3 gap-3 lg:gap-5 [&>*]:mb-3 lg:[&>*]:mb-5">
        {like.hint && (
          // 悬浮 toast（2026-12-08 用户定）：fixed 钉视口底部；登录引导类常驻带 ×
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
        {shown.map((i) => {
          const dots = hotspotsByImage?.[i.image];
          const slug = sceneSlugOf(i.href);
          return (
          <a
            key={i.image}
            href={slug ? `${v2url(i.href)}#comments` : v2url(i.href)}
            className="group relative block break-inside-avoid overflow-hidden rounded-none sm:rounded-lg bg-cream"
          >
            <img
              src={resolveUrl(i.image)}
              alt={i.alt}
              loading="lazy"
              decoding="async"
              className="w-full h-auto transition-transform duration-500 group-hover:scale-[1.03]"
            />
            {/* 社交三期：场景卡点赞心形（登录才计数；未登录预点引导） */}
            {slug && (
              <V2LikeHeart
                imageId={i.image}
                count={like.counts[i.image] || 0}
                liked={like.liked[i.image] === true}
                onToggle={like.toggle}
              />
            )}
            {/* 社交三期：评论数角标（点击整卡跳详情评价区） */}
            {slug && <CommentBadge count={commentCounts[slug] || 0} />}
            {/* 产品热区圆点：共享组件 SceneHotspotDots（2026-12-30 抽出，行为零变化） */}
            <SceneHotspotDots dots={dots ?? []} />
          </a>
          );
        })}
      </div>
      {shown.length === 0 && (
        <p className="mt-10 text-center text-sm text-charcoal/50">
          No looks for this combination yet — try another filter.
        </p>
      )}
    </div>
  );
}
