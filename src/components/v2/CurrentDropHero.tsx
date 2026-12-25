import { type DropPhase } from '@/data/drop-social';
import DropHeroCta from '@/components/v2/DropHeroCta';

/**
 * CurrentDropHero —— Drop 主主页阶段 CTA 条（4A 任务4，方案 5.1；验收 A4 修复）。
 *
 * - 渲染位置：Hero 下方（由 drop-home 页面编排；此前在最顶端被吸顶页头遮挡——已修）。
 * - 主 CTA 按方案 5.1 随阶段变化，只链到已存在的页面/锚点：
 *   preview → Want it / Notify me（/next-drops/，Top Wished 与订阅入口）
 *   preorder → Shop / Pre-order（#drop-01 与 /pre-order/）
 *   ended / between → Explore（/scenes/） / Join next（#next-drops，本页 Top Wished 区）
 * - 点击埋 drop_hero_click（client 微组件 DropHeroCta）。
 */
const PHASE_LINKS: Record<DropPhase, Array<{ label: string; href: string; primary?: boolean }>> = {
  preview: [
    { label: 'Want it', href: '/next-drops/', primary: true },
    { label: 'Notify me', href: '/next-drops/' },
  ],
  preorder: [
    { label: 'Shop', href: '#drop-01', primary: true },
    { label: 'Pre-order', href: '/pre-order/' },
  ],
  ended: [
    { label: 'Explore', href: '/scenes/', primary: true },
    { label: 'Join next', href: '#next-drops' },
  ],
  between: [
    { label: 'Explore', href: '/scenes/', primary: true },
    { label: 'Join next', href: '#next-drops' },
  ],
};

export default function CurrentDropHero({ phase }: { phase: DropPhase }) {
  return <DropHeroCta links={PHASE_LINKS[phase]} />;
}
