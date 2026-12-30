'use client';

import { resolveUrl, shopifyImageUrl } from '@/lib/paths';
import { formatPrice, isComingSoonAmount } from '@/lib/currency';
import { v2url } from '@/lib/v2paths';

/** 图卡产品热区（image → 热区列表），由服务端页面从 scenes.ts / inspiration-scenes.ts 现算传入。
    title/image/price/currency（2026-11-09 领导要求恢复悬停预览卡）：scenes.ts 热点自带，
    inspiration-scenes 热点由 lookbook-hotspots.ts 服务端经产品库补齐 */
export interface LookbookHotspot {
  handle: string;
  x: number;
  y: number;
  label: string;
  spotId?: string;
  title?: string;
  image?: string;
  price?: string;
  currency?: string;
}

/** 卡片小图 URL：Shopify CDN 图走图片服务缩放，本地图直接解析 */
function dotCardImageUrl(image: string) {
  return image.includes('cdn.shopify.com') ? shopifyImageUrl(image, 400) : resolveUrl(image);
}

/**
 * SceneHotspotDots —— 图卡产品热区圆点（2026-12-30 自 V2Lookbook 原样抽出共享，
 * 行为零变化；V2Lookbook 与 InspirationSceneBrowser /inspiration 场景卡共用）。
 *
 * 产品热区圆点（2026-11-05 用户定）：品牌色实心 + 白描边 + 呼吸波纹，
 * 样式同 PDP 双图区 "This item" 圆点（去文字牌）；点圆点 preventDefault/stopPropagation
 * 后直接跳对应 PDP（整卡 <a> 转跳不被触发），不弹产品小卡。
 * 必须放在 position:relative 的图片容器内（坐标为容器百分比）。
 */
export default function SceneHotspotDots({ dots }: { dots: LookbookHotspot[] }) {
  return (
    <>
      {dots.map((h, di) => (
        <span
          key={`${h.handle}-${h.spotId ?? di}`}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${h.x}%`, top: `${h.y}%` }}
        >
          <button
            type="button"
            aria-label={`Shop ${h.label}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              window.location.assign(v2url(`/products/${h.handle}/`));
            }}
            className="group/dot relative block"
          >
            <span className="absolute inset-0 rounded-full bg-white/60 animate-ping [animation-duration:2.5s]" />
            <span className="relative flex h-8 w-8 lg:h-9 lg:w-9 items-center justify-center rounded-full border-2 border-white bg-brand shadow-lg transition group-hover/dot:scale-110">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
            </span>
            {/* 桌面悬停产品预览卡（2026-11-09 领导要求恢复：悬停圆点显示产品信息小卡，
                点击仍直接跳 PDP；圆点在图上 1/4 以上时向下展开，靠边与圆点对齐防溢出） */}
            {h.title && (
              <span
                className={`pointer-events-none absolute z-20 hidden w-52 lg:group-hover/dot:block ${
                  h.y < 25 ? 'top-full mt-3' : 'bottom-full mb-3'
                } ${h.x <= 25 ? 'left-0' : h.x >= 75 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}
              >
                <span className="flex items-center gap-2.5 rounded-xl border border-warm-gray bg-cream/95 p-2.5 text-left shadow-xl backdrop-blur">
                  <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-warm-gray bg-white">
                    {h.image && (
                      <img
                        src={dotCardImageUrl(h.image)}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold leading-snug text-charcoal line-clamp-2">
                      {h.title}
                    </span>
                    <span className="mt-0.5 block text-sm font-bold text-brand">
                      {isComingSoonAmount(h.price) ? 'Coming Soon' : formatPrice(h.price ?? '0', h.currency || 'USD')}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-charcoal/45">Click to shop</span>
                  </span>
                </span>
              </span>
            )}
          </button>
        </span>
      ))}
    </>
  );
}
