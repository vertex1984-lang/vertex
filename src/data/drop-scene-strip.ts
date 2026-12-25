/**
 * 当前 Drop 场景入口条——客户端安全快照（4A，自动生成勿手改）。
 * 生成：node scripts/build-drop-scene-strip.js（挂 package.json build 链，幂等）。
 * 数据源 = drop-social.ts DROPS[0].featuredSceneIds + scene-registry.ts（单一口径）。
 * 空数组 = /products 类目页场景入口条整块不渲染（诚实降级，不放假内容）。
 */

export interface SceneStripItem {
  slug: string;
  title: string;
  heroImage: string;
  heroAlt: string;
  tagline: string;
}

export const DROP_SCENE_STRIP: SceneStripItem[] = [

];
