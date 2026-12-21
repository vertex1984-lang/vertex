'use client';

import { useEffect, useState } from 'react';
import { formatPrice } from '@/components/v2/card-utils';
import { v2url } from '@/lib/v2paths';
import { resolveUrl } from '@/lib/paths';
import { preorderOf } from '@/data/preorder';
import { wishlistOf } from '@/data/wishlist';
import { isFavorite, toggleFavorite } from '@/lib/favorites';
import { trackSelectItem, type GaItem } from '@/lib/gtag';
import type { GroupCard } from '@/lib/group-cards';

/**
 * 组卡（2026-10-22 用户定，「一组一卡 + 色卡」）：同一变体组只出一张卡，
 * 卡面用圆形实拍小图色卡展示全部颜色（取代原颜色文字行 colorLine，尺寸信息不保留）：
 * - 初始显示组代表主图 + "From $xx"（组内最低价）+ 组代表评分；
 * - 点色卡（preventDefault 不跳页）联动切换卡面主图/价格/评分为该色口径，
 *   之后点卡身跳转当前选中色成员的 PDP；
 * - 色卡 24px（移动端）/ 28px（桌面）、间距 8px；颜色 >6 时显示前 5 个 + "+N" 圆点
 *   （点 +N 进组代表款 PDP）；缺货成员灰显但仍可点看；
 * - 无变体组单品 = 无色卡单卡（variants 为空，价格不带 From 前缀）。
 * 视觉版式完全沿用 BeddingSetCard（字级/间距/圆角/价格色），只把颜色文字行换成色卡行；
 * 注意：卡身是 <a>，色卡只能用 <button>（嵌套 <a> 会被 HTML 解析器拆出导致水合错位）。
 * 2026-11-28 用户定（Drop 模式 bedding 试点，全站卡片组件同步三态化）：
 * - Pre-Order 卡（命中预售配置）不变；现货卡（任一色 inStock）不变；
 * - Concept 卡（非预售且组内无一色可售）：左上 Concept 徽章、价格行换心愿进度行
 *   （admin-wishlist 入池款）或心愿引导小字、右上 Want it 心形（favorites 设施）。
 *   2026-12-08 用户定：心愿行整条升级为可点 CTA（点击 = 加入心愿，与右上心形同口径）。
 */

/** 2026-10-08 用户定：全站产品卡标签（badge）暂不展示（同 BeddingSetCard 开关，保留口径） */
const SHOW_CARD_BADGES = false;

export default function GroupProductCard({
  card,
  badges = [],
  compactText = false,
  /** 2026-10-19 用户定：全站产品卡统一 3:4 竖图（object-cover 裁两侧），默认开启 */
  tallImage = true,
  anchorRight = false,
  anchorLeft = false,
  paddedWhiteBg = false,
  paddedGrayBg = false,
  cropBiasRight = false,
  /** 混类网格卡片信息区对齐（原 reserveColorLine 口径）：无色卡组也渲染色卡行占位，全网格同高 */
  reserveSwatchRow = false,
}: {
  card: GroupCard;
  badges?: string[];
  compactText?: boolean;
  tallImage?: boolean;
  anchorRight?: boolean;
  anchorLeft?: boolean;
  paddedWhiteBg?: boolean;
  paddedGrayBg?: boolean;
  cropBiasRight?: boolean;
  reserveSwatchRow?: boolean;
}) {
  const [sel, setSel] = useState(() =>
    card.initialColor ? card.variants.findIndex((v) => v.color === card.initialColor) : -1
  );
  const v = sel >= 0 ? card.variants[sel] : undefined;
  const isGroup = card.variants.length > 0;
  const imgUrl = v?.imageUrl ?? card.imageUrl;
  const imgAlt = v?.imageAlt ?? card.imageAlt;
  // 2026-10-24 用户定：按当前显示图切换裁剪——套装场景图变体居中 50%（折叠图为 3:4 原图，无需焦点偏移）
  const centerCrop = (v ? v.centerCrop : card.centerCrop) === true;
  /** 卡面 1:1 方图不裁切（CARD_SQUARE_IMAGE_ASINS 白名单，2026-10-22 用户定）：按当前显示图（选中变体或卡面）判定 */
  const squareImg = (v ? v.squareImage : card.squareImage) === true;
  const href = v2url(`/products/${v?.handle ?? card.handle}/`);
  const name = (card.titleOverride || card.rep.title).replace(
    /,\s*(Twin|Full|Queen|King|\d+\s*x\s*\d+\s*cm)$/i,
    ''
  );
  const price = v ? v.price : card.fromPrice;
  const currency = v ? v.currency : card.currency;
  // 颜色 >6 时显示前 5 个 + "+N" 圆点（2026-10-22 用户定）
  const shown = card.variants.length > 6 ? card.variants.slice(0, 5) : card.variants;
  const overflow = card.variants.length - shown.length;
  // 预售状态（2026-11-10 预售系统第一批）：组代表或任一色成员命中预售配置即预售卡；
  // 当前选中色命中时优先按该成员展示交期。预售是交易状态（UO/Z Gallerie 口径），
  // 不是营销 badge，不受 SHOW_CARD_BADGES 开关约束。
  const cardPreorder =
    (v ? preorderOf(v.handle) : undefined)
    ?? preorderOf(card.handle)
    ?? card.variants.map((sv) => preorderOf(sv.handle)).find(Boolean)
    ?? null;
  // 三态化之 Concept（2026-11-28 用户定，Drop 模式心愿解锁）：非预售且组内无一色可售
  // （可售口径 = 组卡构建时的 inStock：hasShopifyData && shopifyAvailable，见 lib/group-cards）
  // → 0 价无映射的规划款。与 Pre-Order 互斥（预售优先）；现货卡完全不受影响。
  const isConcept = !cardPreorder && !card.variants.some((sv) => sv.inStock);
  // 三态化之 In Stock（2026-11-28 用户定）：非预售且组内有可售色 → 现货徽章，与 Pre-Order/Concept 互斥
  const isInStock = !cardPreorder && !isConcept;
  // 心愿条目（admin-wishlist 入池款）：与 cardPreorder 同口径——当前选中色优先，其次卡面/任一色
  const cardWish = isConcept
    ? (v ? wishlistOf(v.handle) : null)
      ?? wishlistOf(card.handle)
      ?? card.variants.map((sv) => wishlistOf(sv.handle)).find(Boolean)
      ?? null
    : null;
  // SALE（批次 1 促销展示层）：划线价 > 现价时显示徽章 + 划线原价（数据来自 admin-promotions.json 之外的
  // 商品自带 compareAtPrice——组卡取当前选中色成员，未选色取组代表）；Concept 卡无价不显示
  const saleCompareAt = v?.compareAtPrice ?? card.compareAtPrice;
  const showSale =
    !isConcept && !!saleCompareAt && !!price &&
    (parseFloat(saleCompareAt) || 0) > (parseFloat(price) || 0);

  // Want it 心形（仅 Concept 卡渲染，见下方按钮）：与 PDP 收藏同一 localStorage + 广播事件，
  // 收藏值 = 组代表产品 id（与 PdpFavoriteButton / /account/wishlist 页目录口径一致）
  const [fav, setFav] = useState(false);
  useEffect(() => {
    if (!isConcept) return;
    const sync = () => setFav(isFavorite(card.rep.id));
    sync();
    window.addEventListener('makimoo:favorites-updated', sync);
    return () => window.removeEventListener('makimoo:favorites-updated', sync);
  }, [isConcept, card.rep.id]);

  // GA4: select_item（商品卡点击，全站列表通用；色卡按钮已 stopPropagation 不误报）
  const trackCardClick = () => {
    const item: GaItem = {
      item_id: v?.handle ?? card.handle,
      item_name: card.titleOverride || card.rep.title,
      item_category: card.rep.productType,
      price: parseFloat(price || '0') || 0,
      quantity: 1,
    };
    trackSelectItem(item, 'product-card', 'Product Card');
  };

  return (
    <a href={href} className="group block overflow-hidden" onClick={trackCardClick}>
      <div className={`relative ${tallImage && !squareImg ? 'aspect-[3/4]' : 'aspect-square'} overflow-hidden ${paddedWhiteBg ? 'bg-white' : 'bg-warm-gray'}`}>
        <img
          src={resolveUrl(imgUrl)}
          alt={imgAlt}
          loading="lazy"
          className={`absolute inset-0 w-full h-full transition-transform duration-700 group-hover:scale-105 ${
            paddedGrayBg ? 'object-contain' : paddedWhiteBg ? 'object-contain p-2 sm:p-7' : `object-cover${anchorRight ? ' object-right' : ''}${anchorLeft ? ' object-left' : ''}${cropBiasRight ? ' object-[66.67%_50%]' : ''}${centerCrop ? ' object-center' : ''}`
          }`}
        />
        {/* 预售徽章：左上角（交易状态，独立于 SHOW_CARD_BADGES） */}
        {cardPreorder && (
          <span className="absolute left-2 top-2 z-10 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-charcoal/85 text-cream backdrop-blur-sm">
            Pre-Order
          </span>
        )}
        {/* Concept 徽章：左上角（与 Pre-Order 互斥——预售优先；样式同 V2WishCard，不受 SHOW_CARD_BADGES 约束） */}
        {isConcept && (
          <span className="absolute left-2 top-2 z-10 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cream/85 text-charcoal backdrop-blur-sm">
            Concept
          </span>
        )}
        {/* In Stock 徽章：左上角（2026-11-28 用户定，现货显性标记；与 Pre-Order/Concept 互斥，
            不受 SHOW_CARD_BADGES 约束；品牌色文字与 Concept 的 charcoal 区分） */}
        {isInStock && (
          <span className="absolute left-2 top-2 z-10 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cream/85 text-brand backdrop-blur-sm">
            In Stock
          </span>
        )}
        {/* Want it 心形：右上角（仅 Concept 卡；卡身是 <a>，须 preventDefault + stopPropagation，同色卡按钮先例） */}
        {isConcept && (
          <button
            type="button"
            aria-pressed={fav}
            aria-label={fav ? 'Saved to wishlist' : 'Want it'}
            title={fav ? 'Saved' : 'Want it'}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavorite(card.rep.id);
            }}
            className={`absolute right-2 top-2 z-10 w-8 h-8 rounded-full bg-cream/85 backdrop-blur-sm flex items-center justify-center transition hover:scale-105 ${
              fav ? 'text-brand' : 'text-charcoal'
            }`}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill={fav ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </button>
        )}
        {/* SALE 徽章：右上角（批次 1 促销展示层；compareAtPrice > 现价即显示） */}
        {showSale && (
          <span className="absolute right-2 top-2 z-10 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand text-cream">
            Sale
          </span>
        )}
        {SHOW_CARD_BADGES && badges.length > 0 && (
          <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
            {badges.map((b) => (
              <span
                key={b}
                className="px-2.5 py-1 rounded-full bg-cream/90 text-charcoal text-[10px] font-semibold tracking-wide"
              >
                {b}
              </span>
            ))}
          </div>
        )}
      </div>
      {/* 白色信息区：标题/价格小号字 + 紧凑内边距（同 BeddingSetCard 版式） */}
      <div className="p-3 lg:p-4">
        <h3
          className={`${compactText ? 'text-[11px] lg:text-xs' : 'text-xs lg:text-sm'} font-semibold text-charcoal leading-snug line-clamp-2`}
          title={name}
        >
          {name}
        </h3>
        {/* 色卡行（2026-10-22 用户定：整行取代原颜色文字行）：圆形实拍小图，选中态 border-brand shadow-md
            （同 PDP 色点）；缺货灰显可点；点色卡只换卡面不跳页 */}
        {card.variants.length > 1 ? (
          <div className="mt-1.5 flex items-center gap-2">
            {shown.map((sv, i) => (
              <button
                key={sv.asin}
                type="button"
                title={sv.color}
                aria-label={sv.color}
                aria-pressed={sel === i}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setSel(i);
                }}
                className={`relative shrink-0 w-6 h-6 lg:w-7 lg:h-7 rounded-full overflow-hidden border-2 transition hover:scale-105 ${
                  sel === i ? 'border-brand shadow-md' : 'border-warm-gray hover:border-brand/40'
                }`}
              >
                <img
                  src={resolveUrl(sv.thumb)}
                  alt=""
                  loading="lazy"
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[200%] h-[200%] object-cover"
                />
              </button>
            ))}
            {overflow > 0 && (
              <button
                type="button"
                title={`+${overflow} more colors`}
                aria-label={`+${overflow} more colors`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  window.location.href = v2url(`/products/${card.handle}/`);
                }}
                className="shrink-0 w-6 h-6 lg:w-7 lg:h-7 rounded-full border-2 border-warm-gray bg-white text-[10px] font-semibold text-[#777] flex items-center justify-center transition hover:border-brand/40"
              >
                +{overflow}
              </button>
            )}
          </div>
        ) : reserveSwatchRow ? (
          /* 占位行：与色卡行同高（24/28px），混类网格卡片信息区对齐 */
          <div className="mt-1.5 h-6 lg:h-7" aria-hidden="true" />
        ) : null}
        {/* Concept 卡：价格行替换为心愿行（2026-11-28 用户定）——入池款显示 wanted/goal + 品牌色细进度条；
            未入池款一行小字引导心愿解锁。
            2026-12-08 用户定：心愿行整条升级为 CTA（点击 = 加入心愿，与右上心形同一 toggleFavorite 口径，
            解决"只有右上角心形可点、不够明显"）；fav 态文案变 ♥ Saved */}
        {isConcept ? (
          cardWish ? (
            <button
              type="button"
              aria-pressed={fav}
              aria-label={fav ? 'Saved to wishlist' : 'Want it'}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleFavorite(card.rep.id);
              }}
              className="mt-1.5 block w-full text-left cursor-pointer"
            >
              <div className="h-[3px] w-full rounded-full bg-warm-gray overflow-hidden">
                <div
                  className="h-full rounded-full bg-brand transition-all"
                  style={{ width: `${Math.min(100, (cardWish.wanted / cardWish.goal) * 100)}%` }}
                />
              </div>
              <p className={`mt-1 text-[11px] transition ${fav ? 'font-semibold text-brand' : 'text-charcoal-light hover:text-brand'}`}>
                {fav ? '♥ Saved' : '♡ Want it'} — {cardWish.wanted} wanted · unlocks at {cardWish.goal}
              </p>
            </button>
          ) : (
            <button
              type="button"
              aria-pressed={fav}
              aria-label={fav ? 'Saved to wishlist' : 'Want it'}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleFavorite(card.rep.id);
              }}
              className={`mt-1.5 text-[11px] transition cursor-pointer ${fav ? 'font-semibold text-brand' : 'text-charcoal-light hover:text-brand'}`}
            >
              {fav ? '♥ Saved' : '♡ Want it'} — unlock its batch
            </button>
          )
        ) : (
          price && (
            <p
              className={`mt-1.5 ${compactText ? 'text-xs lg:text-sm' : 'text-sm lg:text-base'} font-semibold text-brand`}
            >
              {showSale && (
                <span className="mr-1.5 text-charcoal-light/70 font-normal line-through">
                  {formatPrice(saleCompareAt!, currency)}
                </span>
              )}
              {isGroup ? `From ${formatPrice(price, currency)}` : formatPrice(price, currency)}
            </p>
          )
        )}
        {/* 预售交期行（具体日期；与 V2ProductCard 同款式） */}
        {cardPreorder && (
          <p className="mt-0.5 text-[11px] text-charcoal-light">Pre-Order · Arrives by {cardPreorder.arrivesShort}</p>
        )}
      </div>
    </a>
  );
}
