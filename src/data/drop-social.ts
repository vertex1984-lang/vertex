/**
 * Drop 社交配置注册表 + 阶段（phase）计算（社交四期 4A，2026-12-25）。
 *
 * 方案来源：《社交四期Drop社交化细化方案-20261222》5.1/6.3——Drop 状态由注册表中的
 * 时间和运营配置计算，不在多个组件分别写死。本文件是四态（preview/preorder/ended/between）
 * 的唯一计算点；后续 Drop 主页四态、PDP/类目页场景入口、Inspiration 筛选全部从这里取。
 *
 * phase 推导（诚实口径）：
 * - 默认由 admin-preorder.json 的全局预售截止时间（PREORDER_SALE_DEADLINE）推导：
 *   未过截止 = 'preorder'；已过截止 = 'ended'。
 * - 'preview'（预热，商品未开预售）与 'between'（两期之间）目前没有数据源，
 *   只能通过注册表条目的 `phaseOverride` 显式指定（运营配置优先于推导值）；
 *   没配置就绝不猜——推导值是什么就是什么。
 * - 静态导出站点：phase 在构建时冻结。Drop 状态变化后需重新构建（方案 6.4 工作流第 7 步）。
 *
 * 功能开关：NEXT_PUBLIC_DROP_SOCIAL_ENABLED=1 时四期社交模块才渲染；
 * 关闭时现有 Drop 商品、心愿和购买链路保持与现在完全一致（方案 11.3）。
 */

import { PREORDER_SALE_DEADLINE } from './preorder';

/** 四期社交总开关（构建期常量；关闭 = 新增社交模块全部不渲染，零死代码进包） */
export const DROP_SOCIAL_ENABLED = process.env.NEXT_PUBLIC_DROP_SOCIAL_ENABLED === '1';

export type DropPhase = 'preview' | 'preorder' | 'ended' | 'between';

export interface DropSocialConfig {
  /** Drop 标识（场景注册表 scenes.ts 的 dropId 与此对齐；存量场景暂留空，由运营标注） */
  dropId: string;
  /** 显式阶段覆盖（运营配置；缺省 = 由预售截止时间推导） */
  phaseOverride?: DropPhase;
  /** 当前 Drop 主推场景（scenes.ts 的 slug；空 = 官方场景模块不渲染，不放假内容） */
  featuredSceneIds: string[];
  /** 下一 Drop（between/ended 态的承接入口；未定则不渲染 Next Drop 模块） */
  nextDropId?: string;
  themeTags: string[];
  heroTitle: string;
  heroDescription: string;
}

/** Drop 注册表（运营在 makimoo-admin 接管前，此处是唯一手工配置点） */
export const DROPS: DropSocialConfig[] = [
  {
    dropId: 'drop-01',
    // 选品口径与 V2DropLatest.DROP_REPRESENTATIVES / admin-preorder.json 一致（Drop 01 · First Release）
    featuredSceneIds: [], // 存量 85 个场景 dropId 未标注，先留空；运营标注后填入
    themeTags: [],
    heroTitle: 'Drop 01 · The First Collection',
    heroDescription: 'Our first in-house drop — pre-order now, 30% off. Limited quantities per style.',
    // phase 不写 override：由 PREORDER_SALE_DEADLINE 推导（当前配置截止前 = preorder）
  },
];

export interface ResolvedDrop extends DropSocialConfig {
  /** 最终生效阶段 = phaseOverride ?? 推导值 */
  phase: DropPhase;
}

/** 由预售截止时间推导阶段（可注入 now 便于测试与静态构建一致性） */
export function derivePhase(now: number = Date.now()): DropPhase {
  const deadline = new Date(PREORDER_SALE_DEADLINE).getTime();
  return Number.isFinite(deadline) && now >= deadline ? 'ended' : 'preorder';
}

/** 取当前 Drop 配置（注册表第一个条目；注册表为空返回 null，调用方降级不渲染） */
export function getCurrentDropSocialConfig(now: number = Date.now()): ResolvedDrop | null {
  const base = DROPS[0];
  if (!base) return null;
  return { ...base, phase: base.phaseOverride ?? derivePhase(now) };
}

/** 按 dropId 查配置（下一 Drop 承接、历史 Drop 回顾用） */
export function getDropSocialConfig(dropId: string, now: number = Date.now()): ResolvedDrop | null {
  const base = DROPS.find((d) => d.dropId === dropId);
  if (!base) return null;
  return { ...base, phase: base.phaseOverride ?? derivePhase(now) };
}
