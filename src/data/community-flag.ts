/**
 * 四期社区开关（4B，方案 11.3 同款口径）：构建期常量。
 * NEXT_PUBLIC_COMMUNITY_ENABLED=1 才生成 /community 页面与导航入口；关闭 = 与现状一致。
 * 上传链路另有服务端开关 COMMUNITY_UPLOAD_ENABLED（functions 侧）。
 */
export const COMMUNITY_ENABLED = process.env.NEXT_PUBLIC_COMMUNITY_ENABLED === '1';

/** 4C c：Shared Inspiration 入口/卡片（构建期；默认关） */
export const SHARED_INSPIRATION_ENABLED = process.env.NEXT_PUBLIC_SHARED_INSPIRATION_ENABLED === '1';
