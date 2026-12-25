/**
 * 当前 Drop 场景入口条——客户端安全快照（4A 任务5，方案 6.2E）。
 *
 * 为什么是独立小文件：/products 类目页是 'use client' 页面，不能 import
 * scene-registry.ts / scenes.ts（它们依赖产品库，按站规不得进客户端 bundle）。
 * 因此条带数据用本快照：内容 = 当前 Drop 的 featuredSceneIds 场景卡
 * （drop-social.ts + scenes.ts 派生），由运营标注后同步。
 *
 * 同步契约（口径唯一来源 = drop-social.ts DROPS[0].featuredSceneIds）：
 * - 运营在 drop-social.ts 填 featuredSceneIds 后，把对应场景卡（slug/title/
 *   heroImage/tagline，featured 排序）同步到 DROP_SCENE_STRIP——后续可加小脚本
 *   自动生成（scripts/ 内按 build-sitemap 同款 TS 加载管线），现阶段为空。
 * - 空数组 = 条带整块不渲染（诚实降级，不放假内容）。
 */

export interface SceneStripItem {
  slug: string;
  title: string;
  heroImage: string;
  heroAlt: string;
  tagline: string;
}

export const DROP_SCENE_STRIP: SceneStripItem[] = [];
