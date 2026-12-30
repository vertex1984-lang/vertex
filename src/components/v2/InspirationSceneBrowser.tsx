'use client';

import { useEffect, useState } from 'react';
import { resolveUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';
import type { InspirationSceneCard } from '@/data/scene-registry';
import SceneHotspotDots, { type LookbookHotspot } from './SceneHotspotDots';
import V2LikeHeart from './V2LikeHeart';
import { CommentBadge, useCommentCounts, useSocialLikeState } from './useSocialLikes';

/** A-1：首屏只渲染 12 张（4 eager + 8 lazy），其余点按钮后展开 */
const INITIAL_VISIBLE = 12;

/**
 * InspirationSceneBrowser —— /inspiration 官方场景筛选浏览（4A 任务2，方案 6.2B）。
 *
 * - 筛选选项与 Drop 归属由服务端数据层（scene-registry.ts）算好经 props 传入：
 *   本组件只做本地筛选，不 import 数据层模块（scenes.ts 依赖产品库，
 *   按站规不得进客户端 bundle——单一口径 + bundle 规约由「服务端预计算」同时满足）。
 * - 筛选组只渲染有真实数据的维度（没有标注的维度不出 chip——诚实原则，不放假筛选项）。
 * - Current Drop：dropBucket==='current' 才进；存量场景 dropId 未标注，当前为空态文案
 *   "No official scenes for the current Drop yet."（不放假内容）。
 * - 卡片：封面 + Editorial 标识 + 标题 + 空间/风格/颜色标签 + 关联商品数 + 详情入口。
 *   热区交互（2026-12-30 补回）：卡片渲染产品热区圆点（直跳 PDP）+ 点赞心形 + 评论角标，
 *   与 V2Lookbook 同口径（SceneHotspotDots 共享组件）。
 * - 未标注（untagged）场景只出现在 All Drops 视图，不冒充 Current/Previous。
 */

type DropFilter = 'all' | 'current' | 'previous';

export interface InspirationFilterOptions {
  rooms: string[];
  styles: string[];
  colors: string[];
}

const chip = (active: boolean, hydrated: boolean) =>
  `rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${!hydrated ? 'opacity-50 cursor-not-allowed' : ''} ${
    active && hydrated ? 'bg-charcoal text-white' : 'border border-charcoal/15 text-charcoal/70 hover:border-charcoal/40'
  }`;

const tag = 'rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-medium text-charcoal-light';

export default function InspirationSceneBrowser({
  scenes,
  options,
  hotspotsByImage,
}: {
  scenes: InspirationSceneCard[];
  /** 筛选可选项（服务端经 getInspirationFilterOptions 预计算；空维度不出组） */
  options: InspirationFilterOptions;
  /** 产品热区圆点（image → 热区列表，服务端 lookbookHotspotsByImage() 现算传入；
      2026-12-30 补回：/inspiration 场景卡同 V2Lookbook 口径渲染圆点直跳 PDP） */
  hotspotsByImage?: Record<string, LookbookHotspot[]>;
}) {
  const [drop, setDrop] = useState<DropFilter>('all');
  const [room, setRoom] = useState('all');
  const [style, setStyle] = useState('all');
  const [color, setColor] = useState('all');
  // A-1：水合完成前筛选钮 disabled（防 SSR 阶段误触）
  const [hydrated, setHydrated] = useState(false);
  // A-1：首屏只渲染 12 张，按钮展开全部
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);

  const filtered = scenes.filter((s) => {
    if (drop !== 'all') {
      // dropBucket 由服务端 sceneDropBucket 预计算；'untagged' 两边都不进
      if (s.dropBucket !== drop) return false;
    }
    if (room !== 'all' && s.roomType !== room) return false;
    if (style !== 'all' && !s.styleTags.includes(style)) return false;
    if (color !== 'all' && !s.colorTags.includes(color)) return false;
    return true;
  });

  // 注册表已按 featured 置顶 + addedAt 倒序排好，直接使用
  const ordered = filtered;
  // A-1：未展开时只渲染前 12 张
  const visible = expanded ? ordered : ordered.slice(0, INITIAL_VISIBLE);

  // 社交三期（2026-12-30 补回，与 V2Lookbook 同口径）：只对 visible 卡取数——
  // 点赞心形（imageId=场景图 heroImage）+ 评论数角标（slug）
  const like = useSocialLikeState(visible.map((s) => s.heroImage));
  const commentCounts = useCommentCounts(visible.map((s) => s.slug));

  return (
    <div>
      {/* 筛选行：Drop 组恒显（Current/Previous 是方案要求的维度）；其余组仅有数据时出现 */}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setDrop('all')} className={chip(drop === 'all', hydrated)} disabled={!hydrated} aria-pressed={drop === 'all'}>All Drops</button>
        <button onClick={() => setDrop('current')} className={chip(drop === 'current', hydrated)} disabled={!hydrated} aria-pressed={drop === 'current'}>Current Drop</button>
        <button onClick={() => setDrop('previous')} className={chip(drop === 'previous', hydrated)} disabled={!hydrated} aria-pressed={drop === 'previous'}>Previous Drops</button>
        {options.rooms.length > 0 && (
          <select value={room} onChange={(e) => setRoom(e.target.value)} aria-label="Filter by room"
            className="rounded-full border border-charcoal/15 bg-white px-3 py-1.5 text-xs text-charcoal/70">
            <option value="all">All rooms</option>
            {options.rooms.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        )}
        {options.styles.length > 0 && (
          <select value={style} onChange={(e) => setStyle(e.target.value)} aria-label="Filter by style"
            className="rounded-full border border-charcoal/15 bg-white px-3 py-1.5 text-xs text-charcoal/70">
            <option value="all">All styles</option>
            {options.styles.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
        {options.colors.length > 0 && (
          <select value={color} onChange={(e) => setColor(e.target.value)} aria-label="Filter by color"
            className="rounded-full border border-charcoal/15 bg-white px-3 py-1.5 text-xs text-charcoal/70">
            <option value="all">All colors</option>
            {options.colors.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <span className="ml-auto text-xs text-charcoal-light">{ordered.length} scenes</span>
      </div>

      {ordered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-warm-gray bg-white p-10 text-center">
          <p className="text-sm text-charcoal-light">
            {drop === 'current'
              ? 'No official scenes for the current Drop yet — check back soon.'
              : 'No scenes match these filters yet.'}
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-3 lg:gap-6 xl:grid-cols-4">
          {visible.map((s, idx) => (
            <a
              key={s.slug}
              href={`${v2url(`/scenes/${s.slug}/`)}#comments`}
              className="group block rounded-2xl border border-warm-gray bg-white transition hover:border-brand/50"
            >
              {/* overflow-hidden 移到图片容器（2026-12-30：防裁掉圆点悬停产品预览卡，
                  卡片圆角观感不变——图片容器补顶部圆角） */}
              <div className="relative aspect-[3/4] overflow-hidden rounded-t-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveUrl(s.heroImage)}
                  alt={s.heroAlt}
                  loading={idx < 4 ? 'eager' : 'lazy'}
                  fetchPriority={idx < 4 ? 'high' : 'low'}
                  decoding={idx < 4 ? undefined : 'async'}
                  width={600}
                  height={800}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                {/* Editorial 标识（官方策划内容，方案 3 内容类型表） */}
                <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-charcoal">
                  Editorial
                </span>
                {/* 产品热区圆点（2026-11-05 用户定）：z-10 压过 Editorial 标识；
                    点圆点 preventDefault 直跳 PDP，不触发整卡 <a> 转跳 */}
                <div className="absolute inset-0 z-10 pointer-events-none [&_button]:pointer-events-auto">
                  <SceneHotspotDots dots={hotspotsByImage?.[s.heroImage] ?? []} />
                </div>
                {/* 社交三期：点赞心形（登录才计数）+ 评论数角标（整卡跳详情评价区） */}
                <V2LikeHeart
                  imageId={s.heroImage}
                  count={like.counts[s.heroImage] || 0}
                  liked={like.liked[s.heroImage] === true}
                  onToggle={like.toggle}
                />
                <CommentBadge count={commentCounts[s.slug] || 0} />
              </div>
              <div className="p-3 lg:p-4">
                <h3 className="text-sm font-semibold text-charcoal group-hover:text-brand">{s.title}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {s.roomType && <span className={tag}>{s.roomType}</span>}
                  {s.styleTags.map((t) => <span key={t} className={tag}>{t}</span>)}
                  {s.colorTags.map((t) => <span key={t} className={tag}>{t}</span>)}
                  {s.dropBucket !== 'untagged' && (
                    <span className={tag}>{s.dropBucket === 'current' ? 'Current Drop' : 'Previous Drop'}</span>
                  )}
                </div>
                <p className="mt-2 text-[11px] text-charcoal-light">
                  {s.productCount} product{s.productCount === 1 ? '' : 's'} · Shop this look
                </p>
              </div>
            </a>
          ))}
        </div>
      )}
      {/* 点赞 toast（2026-12-08 用户定：登录引导常驻 + ×；与 V2Lookbook 同款） */}
      {like.hint && (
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
      {/* A-1：Show all 按钮（未展开且有更多时显示） */}
      {!expanded && ordered.length > INITIAL_VISIBLE && (
        <div className="mt-6 text-center">
          <button
            onClick={() => setExpanded(true)}
            className="rounded-full border border-charcoal px-8 py-3 text-xs font-semibold text-charcoal transition hover:bg-charcoal hover:text-white"
          >
            Show all {ordered.length} scenes
          </button>
        </div>
      )}
    </div>
  );
}
