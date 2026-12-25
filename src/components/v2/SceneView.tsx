'use client';

/**
 * SceneView —— Shop the Look 单场景沉浸式组合页主体（2026-10-14 MVP）。
 * 交互：全景图热区圆点 → 点按弹商品小卡（可加购/去 PDP）；
 * 图下方商品清单可勾选 → 吸底条显示组合价 + 一键全部加购（批量 cart lines，一次请求）；
 * 底部"换风格"切换同系列其他场景。
 * 热区坐标为图片百分比，圆点相对 <img> 渲染框定位，桌面/移动端自适应。
 */

import { useEffect, useMemo, useState } from 'react';
import type { SceneHotspotCard, SceneViewData } from '@/data/scenes';
import {
  addMultipleToShopifyCart,
  addToShopifyCart,
  addToLocalCart,
  notifyCartUpdated,
  openMiniCart,
} from '@/lib/cart';
import { formatPrice } from '@/lib/currency';
import { trackEvent, GA_CURRENCY } from '@/lib/gtag';
import { useToast } from '@/components/Toast';
import { resolveUrl, shopifyImageUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';
import { preorderOf } from '@/data/preorder';
import { DROP_SOCIAL_ENABLED } from '@/data/drop-social';
import V2LikeHeart from './V2LikeHeart';
import { useSocialLikeState } from './useSocialLikes';
import SceneComments from './SceneComments';
import CommentThread from './CommentThread';

type SceneCard = Pick<
  SceneViewData,
  'slug' | 'title' | 'style' | 'tagline' | 'heroImage' | 'heroAlt'
>;

function cardImageUrl(image: string) {
  return image.includes('cdn.shopify.com') ? shopifyImageUrl(image, 400) : resolveUrl(image);
}

function hkey(h: SceneHotspotCard) {
  return h.spotId ?? h.handle;
}

function priceLabel(price: string, currency: string) {
  return parseFloat(price) > 0 ? formatPrice(price, currency) : 'Coming Soon';
}

export default function SceneView({
  scene,
  otherScenes,
}: {
  scene: SceneViewData;
  otherScenes: SceneCard[];
}) {
  const { toast } = useToast();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  // 4A 多图切换（方案 6.2C-1）：单图场景不出切换器（诚实降级）；点赞/热区按方案锚定主图
  const [imageIndex, setImageIndex] = useState(0);
  const images = scene.images.length > 0 ? scene.images : [{ src: scene.heroImage, alt: scene.heroAlt }];
  const currentImage = images[Math.min(imageIndex, images.length - 1)];
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(scene.hotspots.map((h) => hkey(h)))
  );
  const [addingAll, setAddingAll] = useState(false);
  const [addingOne, setAddingOne] = useState(false);

  const active = scene.hotspots.find((h) => hkey(h) === activeKey) ?? null;

  // 社交三期（2026-12-08 需求1）：详情页大图点赞——imageId = 主图路径（热区/点赞锚定主图），
  // 与 /drop-home、/inspiration 同口径，三页计数互通；未登录预点引导 / KV 降级均由共享 hook 处理。
  const like = useSocialLikeState([scene.heroImage]);

  const selectedItems = useMemo(
    () => scene.hotspots.filter((h) => selected.has(hkey(h))),
    [scene.hotspots, selected]
  );

  // 埋点（四期方案第 9 节）：场景浏览——每页一次；仅开关开启（4A 模块）时上报，
  // 关态与基线完全一致（验收 A1#2）
  useEffect(() => {
    if (DROP_SOCIAL_ENABLED) trackEvent('scene_view', { scene_id: scene.slug, scene_title: scene.title });
  }, [scene.slug, scene.title]);

  // 埋点：场景热区点击（点开商品小卡）——仅开关开启
  const trackHotspotClick = (h: SceneHotspotCard) => {
    if (DROP_SOCIAL_ENABLED) trackEvent('scene_hotspot_click', { scene_id: scene.slug, product_handle: h.handle });
    setActiveKey(hkey(h));
  };

  // 埋点：社交内容里的商品点击（Shop This Look 清单跳 PDP）——仅开关开启
  const trackSocialProductClick = (h: SceneHotspotCard) => {
    if (DROP_SOCIAL_ENABLED) trackEvent('social_product_click', { scene_id: scene.slug, product_handle: h.handle });
  };
const pricedItems = selectedItems.filter((h) => h.inStock && parseFloat(h.price) > 0);
const hasUnpriced = pricedItems.length < selectedItems.length;
  const comboPrice = pricedItems.reduce((sum, h) => sum + parseFloat(h.price || '0'), 0);
  const currency = scene.hotspots[0]?.currency ?? 'USD';

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const addOne = async (h: SceneHotspotCard) => {
    setAddingOne(true);
    trackEvent('add_to_cart', {
      currency: GA_CURRENCY,
      value: parseFloat(h.price),
      items: [{ item_id: h.handle, item_name: h.title, price: parseFloat(h.price), quantity: 1 }],
    });
    try {
      if (h.variantId) {
        const result = await addToShopifyCart(h.variantId, 1);
        if (!result) {
          toast('Failed to add to cart. Please try again.', 'error');
          return;
        }
      } else {
        addToLocalCart({
          id: h.handle,
          title: h.title,
          image: resolveUrl(h.image),
          price: h.price,
          quantity: 1,
          handle: h.handle,
        });
      }
      notifyCartUpdated();
      openMiniCart();
      toast('Added to cart!');
    } catch {
      toast('Something went wrong. Please try again.', 'error');
    } finally {
      setAddingOne(false);
    }
  };

  const addAll = async () => {
    const items = selectedItems.filter((h) => h.inStock);
    if (items.length === 0) return;
    setAddingAll(true);
    trackEvent('add_to_cart', {
      currency: GA_CURRENCY,
      value: comboPrice,
      items: items.map((h) => ({
        item_id: h.handle,
        item_name: h.title,
        price: parseFloat(h.price),
        quantity: 1,
      })),
    });
    try {
      const withVariant = items.filter((h) => h.variantId);
      const withoutVariant = items.filter((h) => !h.variantId);
      let ok = true;
      if (withVariant.length > 0) {
        const result = await addMultipleToShopifyCart(
          withVariant.map((h) => ({ merchandiseId: h.variantId!, quantity: 1 }))
        );
        ok = Boolean(result);
      }
      for (const h of withoutVariant) {
        addToLocalCart({
          id: h.handle,
          title: h.title,
          image: resolveUrl(h.image),
          price: h.price,
          quantity: 1,
          handle: h.handle,
        });
      }
      if (!ok) {
        toast('Failed to add to cart. Please try again.', 'error');
        return;
      }
      notifyCartUpdated();
      openMiniCart();
      toast(`Added ${items.length} item${items.length > 1 ? 's' : ''} to cart!`);
    } catch {
      toast('Something went wrong. Please try again.', 'error');
    } finally {
      setAddingAll(false);
    }
  };

  return (
    <div className="pb-28">
      {/* 标题区 */}
      <header className="px-4 pt-6 pb-5 text-center lg:pt-10 lg:pb-8">
        <p className="text-xs font-semibold tracking-[0.25em] uppercase text-brand">
          Shop the Look · {scene.style}
        </p>
        <h1 className="mt-2 text-2xl lg:text-4xl font-extrabold tracking-tight text-charcoal">
          {scene.title}
        </h1>
        <p className="mt-2 text-sm text-charcoal/60">{scene.tagline}</p>
        <p className="mt-1 text-xs text-charcoal/40">Tap a dot on the photo to shop it</p>
      </header>

      {/* 全景图 + 热区圆点：移动端全宽；桌面端限高居中，圆点随图缩放。
          热区坐标按方案锚定第一张主图——多图切换时非主图不叠热区（热区数据只有一份）。
          布局口径（4A 验收 A1#1 修复）：单图场景（含开关关）逐字节回到基线 class
          （heroWide ? 全宽 : lg:w-auto lg:h-[82vh] + img lg:h-full）；只有多图场景用新布局 */}
      <div className="lg:text-center">
        <div
          className={`relative inline-block w-full ${
            images.length > 1
              ? ''
              : scene.heroWide
                ? ''
                : 'lg:w-auto lg:h-[82vh] lg:max-w-full'
          }`}
        >
          <img
            src={resolveUrl(currentImage.src)}
            alt={currentImage.alt}
            className={`block w-full h-auto select-none ${
              images.length > 1 || scene.heroWide ? '' : 'lg:w-auto lg:h-full'
            }`}
            draggable={false}
          />
          {/* 社交三期：大图右下角点赞（V2LikeHeart 无 pos prop，位置组件内固定） */}
          {imageIndex === 0 && (
            <V2LikeHeart
              imageId={scene.heroImage}
              count={like.counts[scene.heroImage] || 0}
              liked={like.liked[scene.heroImage] === true}
              onToggle={like.toggle}
            />
          )}
          {imageIndex === 0 &&
            scene.hotspots.map((h) => (
            <button
              key={hkey(h)}
              type="button"
              aria-label={`${h.title} — ${h.label}`}
              onClick={() => trackHotspotClick(h)}
              className="absolute -translate-x-1/2 -translate-y-1/2 group"
              style={{ left: `${h.x}%`, top: `${h.y}%` }}
            >
              <span className="absolute inset-0 rounded-full bg-white/60 animate-ping [animation-duration:2.5s]" />
              <span
                className={`relative flex h-7 w-7 lg:h-8 lg:w-8 items-center justify-center rounded-full border-2 border-white shadow-lg transition ${
                  activeKey === hkey(h) ? 'bg-brand scale-110' : 'bg-white/90 group-hover:bg-brand'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    activeKey === hkey(h) ? 'bg-white' : 'bg-brand group-hover:bg-white'
                  }`}
                />
              </span>
              {/* 桌面端悬停悬浮小卡（移动端保持点按弹层，不启用）：
                  纵向——圆点在图上 1/4 处以上时小卡向下展开，否则向上；
                  横向——靠左/右边缘的圆点让小卡改与圆点对齐，避免溢出图片 */}
              <span
                className={`pointer-events-none absolute z-10 hidden w-52 lg:group-hover:block ${
                  h.y < 25 ? 'top-full mt-3' : 'bottom-full mb-3'
                } ${
                  h.x <= 25
                    ? 'left-1/2'
                    : h.x >= 75
                      ? 'right-1/2'
                      : 'left-1/2 -translate-x-1/2'
                }`}
              >
                <span className="flex items-center gap-2.5 rounded-xl border border-warm-gray bg-cream/95 p-2.5 text-left shadow-xl backdrop-blur">
                  <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-warm-gray bg-white">
                    <img src={cardImageUrl(h.image)} alt="" className="h-full w-full object-cover" loading="lazy" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold leading-snug text-charcoal line-clamp-2">
                      {h.title}
                    </span>
                    <span className="mt-0.5 block text-sm font-bold text-brand">
                      {priceLabel(h.price, h.currency)}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-charcoal/45">Click the dot to shop</span>
                  </span>
                </span>
              </span>
            </button>
          ))}
        </div>
        {/* 4A 多图切换（方案 6.2C-1）：单图不出切换器；键盘可达（button） */}
        {images.length > 1 && (
          <div className="mt-4 flex justify-center gap-2">
            {images.map((im, i) => (
              <button
                key={im.src}
                type="button"
                onClick={() => setImageIndex(i)}
                aria-label={`View image ${i + 1} of ${images.length}`}
                aria-current={i === imageIndex}
                className={`h-14 w-14 overflow-hidden rounded-lg border-2 transition ${
                  i === imageIndex ? 'border-brand' : 'border-warm-gray opacity-70 hover:opacity-100'
                }`}
              >
                <img src={resolveUrl(im.src)} alt="" className="h-full w-full object-cover" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 商品清单（勾选参与组合加购） */}
      <section className="mx-auto max-w-3xl px-4 pt-8 lg:pt-12">
        <h2 className="text-lg lg:text-xl font-bold text-charcoal">In this scene</h2>
        <ul className="mt-4 divide-y divide-warm-gray/60">
          {scene.hotspots.map((h) => (
            <li key={hkey(h)} className="flex items-center gap-3 py-3">
              <button
                type="button"
                onClick={() => setActiveKey(hkey(h))}
                className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-warm-gray bg-white"
                aria-label={`Preview ${h.title}`}
              >
                <img src={cardImageUrl(h.image)} alt="" className="h-full w-full object-cover" loading="lazy" />
              </button>
              <div className="min-w-0 flex-1">
                <a
                  href={v2url(`/products/${h.handle}/`)}
                  onClick={() => trackSocialProductClick(h)}
                  className="block truncate text-sm font-semibold text-charcoal hover:text-brand"
                >
                  {h.title}
                </a>
                <p className="mt-0.5 text-xs text-charcoal/50">{h.label}</p>
                <p className="mt-0.5 text-sm font-bold text-brand">
                  {priceLabel(h.price, h.currency)}
                  {!h.inStock && parseFloat(h.price) > 0 && <span className="ml-2 text-xs font-normal text-charcoal/40">Coming Soon</span>}
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-charcoal/60">
                <input
                  type="checkbox"
                  checked={selected.has(hkey(h))}
                  onChange={() => toggle(hkey(h))}
                  disabled={!h.inStock}
                  className="h-4 w-4 accent-brand"
                />
                <span className="hidden sm:inline">Include</span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      {/* 社交三期（2026-12-08 需求2）：场景评价区（倒序 load more / 登录可写 / 每人每场景 1 条） */}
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
      {/* 场景评论区（4A 方案 6.3）：开关开 = D1 统一评论（CommentThread，审核后公开、
          可回复/删除/举报）；开关关 = 旧 KV 评论区 SceneComments（登录即公开，端点不动） */}
      {DROP_SOCIAL_ENABLED ? <CommentThread targetType="scene" targetId={scene.slug} /> : <SceneComments scene={scene.slug} />}

      {/* 换风格切换 */}
      {otherScenes.length > 0 && (
        <section className="mx-auto max-w-3xl px-4 pt-10 lg:pt-14">
          <h2 className="text-lg lg:text-xl font-bold text-charcoal">Switch the vibe</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:gap-5">
            {otherScenes.map((s) => (
              <a
                key={s.slug}
                href={v2url(`/scenes/${s.slug}/`)}
                className="group relative block overflow-hidden aspect-[4/3]"
              >
                <img
                  src={resolveUrl(s.heroImage)}
                  alt={s.heroAlt}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-charcoal/50 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-4">
                  <p className="text-cream text-xs font-semibold tracking-[0.2em] uppercase">{s.style}</p>
                  <p className="mt-0.5 text-cream/90 text-sm font-semibold">{s.title}</p>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* 吸底组合加购条 */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-warm-gray bg-cream/95 backdrop-blur px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-charcoal/60">
              {selectedItems.length} of {scene.hotspots.length} items
            </p>
            <p className="text-base font-extrabold text-charcoal">
              {pricedItems.length > 0
                ? `${hasUnpriced ? 'From ' : ''}${formatPrice(comboPrice.toFixed(2), currency)}`
                : 'Coming Soon'}
            </p>
          </div>
          <button
            type="button"
            onClick={addAll}
            disabled={addingAll || selectedItems.filter((h) => h.inStock).length === 0}
            className="h-11 shrink-0 rounded-full bg-brand px-6 text-sm font-semibold text-cream transition hover:bg-brand-dark active:scale-[0.98] disabled:opacity-60"
          >
            {addingAll ? 'Adding...' : 'Add All to Cart'}
          </button>
        </div>
      </div>

      {/* 热区商品小卡弹层（吸底 sheet，桌面端居中卡片） */}
      {active && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/40 lg:items-center"
          onClick={() => setActiveKey(null)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl bg-cream p-4 shadow-2xl lg:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex gap-4">
              <a
                href={v2url(`/products/${active.handle}/`)}
                className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-warm-gray bg-white"
              >
                <img src={cardImageUrl(active.image)} alt={active.title} className="h-full w-full object-cover" />
              </a>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] uppercase tracking-[0.2em] text-charcoal/50">{active.label}</p>
                <a
                  href={v2url(`/products/${active.handle}/`)}
                  className="mt-1 block text-sm font-semibold leading-snug text-charcoal hover:text-brand line-clamp-2"
                >
                  {active.title}
                </a>
                <p className="mt-1 text-base font-bold text-brand">
                  {priceLabel(active.price, active.currency)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setActiveKey(null)}
                className="self-start text-charcoal/40 hover:text-charcoal text-xl leading-none px-1"
              >
                ×
              </button>
            </div>
            <div className="mt-4 flex gap-2">
              {/* 上线方案分层（2026-11-15）：仅预售可购层可加购；展示层经 View Details → PDP 订阅 */}
              {preorderOf(active.handle) && (
                <button
                  type="button"
                  onClick={() => addOne(active)}
                  disabled={addingOne || !active.inStock}
                  className="h-11 flex-1 rounded-full bg-brand text-sm font-semibold text-cream transition hover:bg-brand-dark active:scale-[0.98] disabled:opacity-60"
                >
                  {addingOne ? 'Adding...' : active.inStock ? 'Pre-Order Now' : 'Coming Soon'}
                </button>
              )}
              <a
                href={v2url(`/products/${active.handle}/`)}
                className="flex h-11 flex-1 items-center justify-center rounded-full border border-brand text-sm font-semibold text-brand transition hover:bg-brand/5"
              >
                View Details
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
