import { getCurrentDropSocialConfig } from '@/data/drop-social';

/**
 * SharedInspirationRail —— Drop 主主页共享灵感区（方案 6.2A；4C 接入）。
 * 4A 建立接口与空态：Shared Inspiration 数据源（4C user submissions，审核后公开）尚不存在，
 * 渲染 null——不显示虚假内容。nextDropId 未配置时下一期主题区同样不渲染。
 */
export default function SharedInspirationRail() {
  const drop = getCurrentDropSocialConfig();
  const hasData = false; // 4C：替换为审核通过的 shared_inspiration 查询
  if (!hasData || !drop?.nextDropId) return null;
  return null;
}
