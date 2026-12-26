/**
 * 官方场景注册表视图（社交四期 4A 任务2，2026-12-25）。
 *
 * 在 scenes.ts 的 SceneDef（创作视角：图 + 热区）之上提供「运营/社交视角」的卡片数据：
 * Drop 归属、房间/风格/颜色标签、状态与精选标记——方案 6.3 InspirationScene 的落地层。
 *
 * 存量口径（有意为之）：
 * - 85 个存量场景在 scenes.ts 中没有 dropId/colorTags 字段——dropId 一律视为
 *   `未标注`（不进 Current Drop 筛选；Drop 01 归属规则与守卫见下方
 *   DROP_01_SCENE_ASIN_PREFIXES 一节，2026-12-26 实测 0 场景命中）、colorTags 留空。
 *   roomType 未标注时复用 lookbook 场景卡的 room 自动推导（同一套规则，不再留空）。
 *   运营标注后由 SCENES 条目的可选字段覆盖（SceneDef 扩展字段见下）。
 * - status 缺省 = 'published'：存量场景均已上线；新场景必须显式声明 'draft' 才会隐藏。
 */

import { SCENES } from './scenes';
import { getCurrentDropSocialConfig, type ResolvedDrop } from './drop-social';
import { PRODUCTS_DATA } from './products';
import { deriveSceneRoom } from './lookbook-hotspots';
import { LOOKBOOK_ROOM_LABELS } from './lookbook';

export type { ResolvedDrop };

/**
 * Drop 01 场景归属（lead 工单 2026-12-26，先由我们标一版、店主确认）：
 * 规则 = 场景热区里命中任一 Drop 01 商品（V2DropLatest.DROP_REPRESENTATIVES 四款
 * 及其同族变体 / admin-preorder.json 未隐藏预售配置）才标 dropId='drop-01'，不凭图猜。
 * 2026-12-26 实测：85 个存量场景热区 0 命中（scenes.ts / inspiration-scenes.ts 均无
 * Drop 01 家族 handle）——因此当前**没有场景标 dropId**，featuredSceneIds 维持留空。
 * 守卫：谁后补 dropId 而热区里没有 Drop 01 商品，构建/harness 直接报错（防手滑标注）。
 */
export const DROP_01_SCENE_ASIN_PREFIXES = [
  'mk-skrose4-ivory',
  'mk-toile4-scarlet',
  'mk-champ4-cream',
  'mk-cherry4-bloom',
] as const;

/** Drop 01 家族产品的站内 handle 集合（asin 前缀命中即同族：四款 Queen/King 及 -duvet/-sheet/-pc 单品） */
export function getDrop01FamilyHandles(): Set<string> {
  const handles = new Set<string>();
  for (const p of PRODUCTS_DATA) {
    const asin = p.asin.toLowerCase();
    if (DROP_01_SCENE_ASIN_PREFIXES.some((prefix) => asin.startsWith(prefix))) {
      handles.add(p.handle);
    }
  }
  return handles;
}

/** 热区命中 Drop 01 商品的场景 slug 清单（当前为空数组 = 诚实口径，不猜不凑） */
export function getScenesWithDrop01Hotspot(): Array<{ slug: string; handles: string[] }> {
  const family = getDrop01FamilyHandles();
  return SCENES.filter((s) => s.hotspots.some((h) => family.has(h.handle))).map((s) => ({
    slug: s.slug,
    handles: s.hotspots.filter((h) => family.has(h.handle)).map((h) => h.handle),
  }));
}

/** 场景 dropId 标注守卫：标了 dropId='drop-01' 却无 Drop 01 热区 → 抛错阻断构建 */
export function validateSceneDropAssignments(
  defs: Array<{ slug: string; dropId?: string; hotspots: Array<{ handle: string }> }> = SCENES
): void {
  const family = getDrop01FamilyHandles();
  const problems: string[] = [];
  for (const def of defs) {
    const hasDrop01 = def.hotspots.some((h) => family.has(h.handle));
    if (def.dropId === 'drop-01' && !hasDrop01) {
      problems.push(
        `${def.slug}: dropId='drop-01' 但热区无 Drop 01 商品（归属规则要求热区命中，不凭图猜）`
      );
    }
  }
  if (problems.length > 0) {
    throw new Error(`Scene drop assignment validation failed:\n${problems.join('\n')}`);
  }
}

/** SceneDef 的四期社交扩展字段（全部可选；缺失时走本文件的存量默认口径） */
export interface SceneSocialMeta {
  /** 所属 Drop（与 drop-social.ts 的 dropId 对齐；未标注 = 不进 Current Drop 筛选） */
  dropId?: string;
  /** 房间类型（Bedroom / Living Room…；未标注 = 复用 lookbook 的 room 自动推导，见下） */
  roomType?: string;
  /** 风格标签（缺省回落到 SceneDef.style 单标签） */
  styleTags?: string[];
  /** 颜色标签（未标注 = []） */
  colorTags?: string[];
  /** 运营精选（场景卡排序加权位；缺省 false） */
  featured?: boolean;
  /** 上架状态（缺省 'published'——存量场景均已上线） */
  status?: 'draft' | 'published';
}

/** /inspiration 场景卡（方案 6.2B：封面/标题/Drop/标签/商品数/Editorial 标识/详情入口） */
export interface InspirationSceneCard {
  slug: string;
  title: string;
  tagline: string;
  heroImage: string;
  heroAlt: string;
  roomType: string;
  styleTags: string[];
  colorTags: string[];
  dropId?: string;
  /** 关联商品数（热区去重 handle 数——卡的"关联商品数量"） */
  productCount: number;
  featured: boolean;
  status: 'published' | 'draft';
  /** Drop 归属（服务端经 sceneDropBucket 预计算；客户端只做本地筛选，不引数据层） */
  dropBucket: 'current' | 'previous' | 'untagged';
}

function sceneSocialMeta(def: (typeof SCENES)[number]): SceneSocialMeta {
  // SceneDef 上若声明了同名可选字段则直接取（后续运营标注走这里）；否则走存量默认
  const meta = def as SceneSocialMeta;
  return {
    dropId: meta.dropId,
    roomType: meta.roomType ?? '',
    styleTags: meta.styleTags ?? (def.style ? [def.style] : []),
    colorTags: meta.colorTags ?? [],
    featured: meta.featured ?? false,
    status: meta.status ?? 'published',
  };
}

/** 全部已发布场景卡（addedAt 新→旧在前，featured 置顶加权；同 scenes.ts 排序口径） */
export function getInspirationSceneCards(): InspirationSceneCard[] {
  const current = getCurrentDropSocialConfig();
  const cards = SCENES.map((def) => {
    const meta = sceneSocialMeta(def);
    return {
      slug: def.slug,
      title: def.title,
      tagline: def.tagline,
      heroImage: def.heroImage,
      heroAlt: def.heroAlt,
      roomType:
        meta.roomType ||
        // 存量口径（lead 2026-12-26）：roomType 未标注时复用 lookbook 场景卡的同一套
        // room 推导（覆盖表 > slug 关键词 > 热区产品场景标签多数决），有把握的自动落地，
        // 全部走一套规则、无双口径。
        LOOKBOOK_ROOM_LABELS[deriveSceneRoom(def)],
      styleTags: meta.styleTags ?? [],
      colorTags: meta.colorTags ?? [],
      dropId: meta.dropId,
      productCount: new Set(def.hotspots.map((h) => h.handle)).size,
      featured: meta.featured ?? false,
      status: meta.status ?? 'published',
      dropBucket: sceneDropBucket({ dropId: meta.dropId } as InspirationSceneCard, current),
    } satisfies InspirationSceneCard;
  }).filter((c) => c.status === 'published');
  return cards.sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    const ta = Date.parse(SCENES.find((s) => s.slug === a.slug)?.addedAt ?? '') || 0;
    const tb = Date.parse(SCENES.find((s) => s.slug === b.slug)?.addedAt ?? '') || 0;
    return tb - ta;
  });
}

/** 筛选可选项（只出现真实有值的项——没有数据的筛选项不渲染 chip，诚实原则） */
export function getInspirationFilterOptions(cards: InspirationSceneCard[]): {
  rooms: string[];
  styles: string[];
  colors: string[];
} {
  const uniq = (list: string[]) => Array.from(new Set(list.filter(Boolean))).sort();
  return {
    rooms: uniq(cards.map((c) => c.roomType)),
    styles: uniq(cards.flatMap((c) => c.styleTags)),
    colors: uniq(cards.flatMap((c) => c.colorTags)),
  };
}

/** Drop 维度判定：当前 Drop（dropId 匹配）/ Previous Drops（有 dropId 但不匹配）/ 未标注（两边都不进） */
export function sceneDropBucket(
  card: InspirationSceneCard,
  current: ResolvedDrop | null
): 'current' | 'previous' | 'untagged' {
  if (!card.dropId) return 'untagged';
  if (current && card.dropId === current.dropId) return 'current';
  return 'previous';
}

/**
 * PDP "Seen in This Space"（4A 任务5，方案 6.2D）：含该商品热区的已发布官方场景。
 * 排序按方案：当前 Drop 场景在前 → 其余（历史 Drop/同风格）按 addedAt 新→旧。
 * dropId 未标注的存量场景一律落在"其余"段（诚实：不冒充 Current Drop）。
 */
export function getScenesFeaturingHandle(handle: string): Array<
  InspirationSceneCard & { dropLabel: string | null }
> {
  const current = getCurrentDropSocialConfig();
  const cards = getInspirationSceneCards().filter((c) => {
    const def = SCENES.find((s) => s.slug === c.slug);
    return Boolean(def && def.hotspots.some((h) => h.handle === handle));
  });
  const rank = (c: InspirationSceneCard) => (sceneDropBucket(c, current) === 'current' ? 0 : 1);
  return cards
    .sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      const ta = Date.parse(SCENES.find((s) => s.slug === a.slug)?.addedAt ?? '') || 0;
      const tb = Date.parse(SCENES.find((s) => s.slug === b.slug)?.addedAt ?? '') || 0;
      return tb - ta;
    })
    .map((c) => {
      const bucket = sceneDropBucket(c, current);
      return {
        ...c,
        dropLabel: bucket === 'current' ? 'Current Drop' : bucket === 'previous' ? 'From a previous drop' : null,
      };
    });
}

/** 已发布场景 slug（/scenes/[slug] generateStaticParams 与 sitemap 共用；draft 不生成页面） */
export function getPublishedSceneSlugs(): string[] {
  return SCENES.filter((s) => (s.status ?? 'published') === 'published').map((s) => s.slug);
}

/**
 * 当前 Drop 主推场景（drop-social.ts featuredSceneIds → 场景卡，按配置顺序）。
 * Drop 主页 Inspiration 区、类目页条带快照生成的单一数据源。
 */
export function getCurrentDropFeaturedScenes(): InspirationSceneCard[] {
  const current = getCurrentDropSocialConfig();
  if (!current || current.featuredSceneIds.length === 0) return [];
  const bySlug = new Map(getInspirationSceneCards().map((c) => [c.slug, c]));
  return current.featuredSceneIds
    .map((slug) => bySlug.get(slug))
    .filter((c): c is InspirationSceneCard => Boolean(c))
    .map((c) => ({ ...c, dropBucket: 'current' as const }));
}

/**
 * 构建期热区校验（4A，lead 工作单 + AGENTS 形状守卫先例）：
 * - handle 不在商品目录（真死点）→ 抛错阻断 `next build`；
 * - handle 命中但被 HIDDEN_HANDLES 隐藏 → 不阻断（主动下线口径：渲染层经
 *   enrichProductsWithShopifyData 过滤后热区静默不渲染、不计入阻断——与 lookbook 热区
 *   构建硬校验同口径）。
 * 由 /scenes/[slug] 页面模块级调用（lead 更正 2026-12-25）。
 */
export function validateSceneHotspots(
  defs: Array<{ slug: string; hotspots: Array<{ handle: string }> }> = SCENES
): void {
  const raw = new Map(PRODUCTS_DATA.map((p) => [p.handle, p]));
  const problems: string[] = [];
  for (const def of defs) {
    for (const h of def.hotspots) {
      if (!raw.has(h.handle)) {
        problems.push(`${def.slug}: dead hotspot handle "${h.handle}"`);
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(`Scene hotspot validation failed:\n${problems.join('\n')}`);
  }
}
