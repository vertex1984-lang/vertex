'use client';

import { useMemo, useState } from 'react';
import { resolveUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';
import {
  getInspirationFilterOptions,
  sceneDropBucket,
  type InspirationSceneCard,
  type ResolvedDrop,
} from '@/data/scene-registry';

/**
 * InspirationSceneBrowser —— /inspiration 官方场景筛选浏览（4A 任务2，方案 6.2B）。
 *
 * - 筛选：Current Drop / Previous Drops / Room / Style / Color；筛选选项与 Drop 归属
 *   判定全部走数据层（scene-registry.ts 的 getInspirationFilterOptions / sceneDropBucket），
 *   组件不自带一套判断（lead 二审：删重复逻辑）。
 * - 只渲染有真实数据的筛选组（没有标注的维度不出 chip——诚实原则，不放假筛选项）。
 * - Current Drop：dropId 匹配当前 Drop 才进；存量场景 dropId 未标注，当前为空态文案
 *   "No official scenes for the current Drop yet."（不放假内容）。
 * - 卡片：封面 + Editorial 标识 + 标题 + 空间/风格/颜色标签 + 关联商品数 + 详情入口。
 *   热区交互留在场景详情页与 Lookbook（卡片保持轻量）。
 * - 未标注（untagged）场景只出现在 All Drops 视图，不冒充 Current/Previous。
 */

type DropFilter = 'all' | 'current' | 'previous';

const chip = (active: boolean) =>
  `rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
    active ? 'bg-charcoal text-white' : 'border border-charcoal/15 text-charcoal/70 hover:border-charcoal/40'
  }`;

const tag = 'rounded-full bg-cream px-2.5 py-0.5 text-[11px] font-medium text-charcoal-light';

export default function InspirationSceneBrowser({
  scenes,
  currentDrop,
}: {
  scenes: InspirationSceneCard[];
  /** 当前 Drop 配置（服务端从 drop-social.ts 解析传入；null = 注册表为空） */
  currentDrop: ResolvedDrop | null;
}) {
  const [drop, setDrop] = useState<DropFilter>('all');
  const [room, setRoom] = useState('all');
  const [style, setStyle] = useState('all');
  const [color, setColor] = useState('all');

  // 筛选选项与归属判定全部来自数据层（单一口径，lead 二审）
  const options = useMemo(() => getInspirationFilterOptions(scenes), [scenes]);

  const filtered = scenes.filter((s) => {
    if (drop !== 'all') {
      const bucket = sceneDropBucket(s, currentDrop);
      if (bucket !== drop) return false; // 'current' / 'previous'；untagged 两边都不进
    }
    if (room !== 'all' && s.roomType !== room) return false;
    if (style !== 'all' && !s.styleTags.includes(style)) return false;
    if (color !== 'all' && !s.colorTags.includes(color)) return false;
    return true;
  });

  // 注册表已按 featured 置顶 + addedAt 倒序排好，直接使用
  const ordered = filtered;

  return (
    <div>
      {/* 筛选行：Drop 组恒显（Current/Previous 是方案要求的维度）；其余组仅有数据时出现 */}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setDrop('all')} className={chip(drop === 'all')}>All Drops</button>
        <button onClick={() => setDrop('current')} className={chip(drop === 'current')}>Current Drop</button>
        <button onClick={() => setDrop('previous')} className={chip(drop === 'previous')}>Previous Drops</button>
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
          {ordered.map((s) => (
            <a
              key={s.slug}
              href={v2url(`/scenes/${s.slug}/`)}
              className="group block overflow-hidden rounded-2xl border border-warm-gray bg-white transition hover:border-brand/50"
            >
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveUrl(s.heroImage)}
                  alt={s.heroAlt}
                  loading="lazy"
                  className="aspect-[3/4] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                {/* Editorial 标识（官方策划内容，方案 3 内容类型表） */}
                <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest text-charcoal">
                  Editorial
                </span>
              </div>
              <div className="p-3 lg:p-4">
                <h3 className="text-sm font-semibold text-charcoal group-hover:text-brand">{s.title}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {s.roomType && <span className={tag}>{s.roomType}</span>}
                  {s.styleTags.map((t) => <span key={t} className={tag}>{t}</span>)}
                  {s.colorTags.map((t) => <span key={t} className={tag}>{t}</span>)}
                  {s.dropId && (
                    <span className={tag}>
                      {sceneDropBucket(s, currentDrop) === 'current' ? 'Current Drop' : 'Previous Drop'}
                    </span>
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
    </div>
  );
}
