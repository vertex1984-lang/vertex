import { type DropPhase } from '@/data/drop-social';
import DropHeroCta from '@/components/v2/DropHeroCta';

/**
 * CurrentDropHero —— Drop 主主页阶段 CTA 条（4A 任务4，方案 5.1）。
 *
 * Hero 本体由页面编排（V2HeroDrop 传 phase/copy，文案随阶段取 drop-social heroCopy）；
 * 本组件只负责阶段 CTA 条（点击埋 drop_hero_click，client 微组件内）：
 *   preview → "Want it first? Get notified for the next Drop."（/next-drops/）
 *   preorder → "Pre-order now — limited quantities per style."（#drop-01）
 *   ended / between → "Missed this Drop? Join the next one."（/next-drops/）
 */
const PHASE_CTA: Record<DropPhase, { label: string; href: string }> = {
  preview: { label: 'Want it first? Get notified for the next Drop.', href: '/next-drops/' },
  preorder: { label: 'Pre-order now — limited quantities per style.', href: '#drop-01' },
  ended: { label: 'Missed this Drop? Join the next one.', href: '/next-drops/' },
  between: { label: 'Missed this Drop? Join the next one.', href: '/next-drops/' },
};

export default function CurrentDropHero({ phase }: { phase: DropPhase }) {
  const cta = PHASE_CTA[phase];
  return <DropHeroCta label={cta.label} href={cta.href} />;
}
