/**
 * Drop 社交配置注册表 + 阶段（phase）计算（社交四期 4A，2026-12-25）。
 *
 * 方案来源：《社交四期Drop社交化细化方案-20261222》5.1/6.3——Drop 状态由注册表中的
 * 时间和运营配置计算，不在多个组件分别写死。本文件是四态（preview/preorder/ended/between）
 * 的唯一计算点；后续 Drop 主页四态、PDP/类目页场景入口、Inspiration 筛选全部从这里取。
 *
 * phase 推导（诚实口径，lead 二审 2026-12-25）：
 * - 条目自己的 endsAt 优先，缺省回退全局 PREORDER_SALE_DEADLINE（Drop 01 现状口径）；
 *   有 startsAt 且未到 = 'preview'，区间内 = 'preorder'，过 endsAt = 'ended'。
 *   各条目各算各的——drop-02 注册后不吃 Drop 01 的全局截止。
 * - phaseOverride 最优先；'between'（两期之间）只认 override（无可靠单条目数据源，不猜）。
 * - 预览验收覆盖：DROP_PHASE_PREVIEW=preview|preorder|ended|between（构建期常量），
 *   仅 NEXT_PUBLIC_DROP_SOCIAL_ENABLED=1 时生效（wrangler.example.toml preview vars 示例；
 *   仅预览验收用，生产不设）。
 * - Hero 文案按 phase 四份（heroCopy，方案 6.4 第 4 步），各态取各态；"30% off" 仅 preorder。
 * - 静态导出站点：phase 在构建时冻结。Drop 状态变化后需重新构建（方案 6.4 工作流第 7 步）。
 *
 * 功能开关：NEXT_PUBLIC_DROP_SOCIAL_ENABLED=1 时四期社交模块才渲染；
 * 关闭时现有 Drop 商品、心愿和购买链路保持与现在完全一致（方案 11.3）。
 */

import { PREORDER_SALE_DEADLINE } from './preorder';

/** 四期社交总开关（构建期常量；关闭 = 新增社交模块全部不渲染，零死代码进包） */
export const DROP_SOCIAL_ENABLED = process.env.NEXT_PUBLIC_DROP_SOCIAL_ENABLED === '1';

export type DropPhase = 'preview' | 'preorder' | 'ended' | 'between';

/** 各阶段 Hero 文案（方案 6.4 第 4 步：四态各取各态）。"30% off" 与站内预售页口径一致，仅出现在 preorder。 */
export interface DropPhaseCopy {
  heroTitle: string;
  heroDescription: string;
}

export interface DropSocialConfig {
  /** Drop 标识（场景注册表 scenes.ts 的 dropId 与此对齐；存量场景暂留空，由运营标注） */
  dropId: string;
  /** 显式阶段覆盖（运营配置；最优先——设置后 startsAt/endsAt/env 推导全部让位） */
  phaseOverride?: DropPhase;
  /** 本期开售时间（ISO；缺省时该期不推导 preview——没有 startsAt 就没有 preview 区间） */
  startsAt?: string;
  /** 本期截止时间（ISO；缺省回退全局 PREORDER_SALE_DEADLINE，即 Drop 01 现状口径） */
  endsAt?: string;
  /** 当前 Drop 主推场景（scenes.ts 的 slug；空 = 官方场景模块不渲染，不放假内容） */
  featuredSceneIds: string[];
  /** 下一 Drop（between/ended 态的承接入口；未定则不渲染 Next Drop 模块） */
  nextDropId?: string;
  themeTags: string[];
  /** 四种状态各自的 Hero 文案（缺省下一期只说"准备中"，不写日期） */
  heroCopy: Record<DropPhase, DropPhaseCopy>;
}

/** Drop 注册表（运营在 makimoo-admin 接管前，此处是唯一手工配置点） */
export const DROPS: DropSocialConfig[] = [
  {
    dropId: 'drop-01',
    // 选品口径与 V2DropLatest.DROP_REPRESENTATIVES / admin-preorder.json 一致（Drop 01 · First Release）
    featuredSceneIds: [], // 存量 85 个场景 dropId 未标注，先留空；运营标注后填入
    themeTags: [],
    heroCopy: {
      preview: {
        heroTitle: 'Drop 01 · Coming Soon',
        heroDescription:
          'Our first in-house collection is almost here. Wishlist your favorites and get notified when it goes live.',
      },
      preorder: {
        heroTitle: 'Drop 01 · The First Collection',
        // "30% off" 已核与站内预售页一致（lead 2026-12-25），仅预售期出现
        heroDescription:
          'Our first in-house drop — pre-order now, 30% off. Limited quantities per style.',
      },
      ended: {
        heroTitle: 'Drop 01 · The First Collection',
        heroDescription:
          'This Drop has ended — thank you for making our first release a success. The next Drop is in preparation.',
      },
      between: {
        heroTitle: 'Drop 01 · The First Collection',
        // 不提 Share your space（4B 才有发布功能，现在没有落点）；Top Wished 现在就能用
        heroDescription:
          'The next Drop is in preparation. Wishlist your favorites and help shape what we make next.',
      },
    },
    // phase 不写 override：由 PREORDER_SALE_DEADLINE 推导（当前配置截止前 = preorder）
  },
];

export interface ResolvedDrop extends Omit<DropSocialConfig, 'heroCopy'> {
  /** 最终生效阶段 = phaseOverride ?? 环境预览覆盖 ?? 推导值 */
  phase: DropPhase;
  /** 当前阶段对应的 Hero 文案（heroCopy[phase]） */
  copy: DropPhaseCopy;
}

/**
 * 单条注册表目的阶段推导（lead 二审口径，2026-12-25）：
 * - endsAt：条目自己的 endsAt 优先，没有才回退全局 PREORDER_SALE_DEADLINE
 *   （Drop 01 现状口径；drop-02 等新期注册后各算各的，不吃全局截止）；
 * - startsAt：有 startsAt 且 now < startsAt = 'preview'；startsAt~endsAt 之间 = 'preorder'；
 *   过 endsAt = 'ended'；
 * - 'between'（两期之间）保留只认 phaseOverride——「当前期结束、下期未开」没有可靠的
 *   单条目数据源，不猜；运营显式指定才生效。
 * 全程 phaseOverride 最优先，其次 DROP_PHASE_PREVIEW 构建期预览覆盖（仅预览验收），
 * 两者都不设才走时间推导。
 */
const PHASE_VALUES: DropPhase[] = ['preview', 'preorder', 'ended', 'between'];

/** 仅预览验收用的阶段覆盖（构建期常量；仅 NEXT_PUBLIC_DROP_SOCIAL_ENABLED=1 时生效，生产不设） */
const PHASE_PREVIEW_OVERRIDE: DropPhase | undefined =
  DROP_SOCIAL_ENABLED &&
  PHASE_VALUES.includes(process.env.DROP_PHASE_PREVIEW as DropPhase)
    ? (process.env.DROP_PHASE_PREVIEW as DropPhase)
    : undefined;

function deriveEntryPhase(
  entry: DropSocialConfig,
  now: number
): DropPhase {
  if (entry.phaseOverride) return entry.phaseOverride;
  if (PHASE_PREVIEW_OVERRIDE) return PHASE_PREVIEW_OVERRIDE;
  const endsMs = entry.endsAt
    ? new Date(entry.endsAt).getTime()
    : new Date(PREORDER_SALE_DEADLINE).getTime();
  const startsMs = entry.startsAt ? new Date(entry.startsAt).getTime() : undefined;
  if (startsMs !== undefined && Number.isFinite(startsMs) && now < startsMs) return 'preview';
  if (Number.isFinite(endsMs) && now >= endsMs) return 'ended';
  return 'preorder';
}

function resolveEntry(entry: DropSocialConfig, now: number): ResolvedDrop {
  const phase = deriveEntryPhase(entry, now);
  const { heroCopy, ...rest } = entry;
  // 防御：测试/手工构造的条目可能缺 heroCopy → copy 置 undefined（V2HeroDrop 回落历史文案）
  return { ...rest, phase, copy: heroCopy?.[phase] };
}

/** 取当前 Drop 配置（注册表第一个条目；注册表为空返回 null，调用方降级不渲染） */
export function getCurrentDropSocialConfig(now: number = Date.now()): ResolvedDrop | null {
  const base = DROPS[0];
  if (!base) return null;
  return resolveEntry(base, now);
}

/** 按 dropId 查配置（下一 Drop 承接、历史 Drop 回顾用；各条目按自己的时间推导） */
export function getDropSocialConfig(dropId: string, now: number = Date.now()): ResolvedDrop | null {
  const base = DROPS.find((d) => d.dropId === dropId);
  if (!base) return null;
  return resolveEntry(base, now);
}
