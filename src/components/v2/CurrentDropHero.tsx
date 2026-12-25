import V2HeroDrop from '@/components/v2/V2HeroDrop';
import { type DropPhase } from '@/data/drop-social';
import DropHeroCta from '@/components/v2/DropHeroCta';

/**
 * CurrentDropHero —— Drop 主主页 Hero（4A 任务4，方案 6.2A/5.1）。
 *
 * - 复用 V2HeroDrop（Drop 01 营销 Hero，双 CTA 锚 #drop-01/#how-it-works），不重复建设；
 *   其上叠加阶段 CTA 条（方案 5.1 主 CTA 随阶段变化，点击埋 drop_hero_click）：
 *   preview → "Want it first? Get notified for the next Drop."（/next-drops/）
 *   preorder → "Pre-order now — limited quantities per style."（#drop-01）
 *   ended / between → "Missed this Drop? Join the next one."（/next-drops/）
 * - 服务端组件；CTA 的点击埋点在 DropHeroCta（client 微组件）内。
 */
const PHASE_CTA: Record<DropPhase, { label: string; href: string }> = {
  preview: { label: 'Want it first? Get notified for the next Drop.', href: '/next-drops/' },
  preorder: { label: 'Pre-order now — limited quantities per style.', href: '#drop-01' },
  ended: { label: 'Missed this Drop? Join the next one.', href: '/next-drops/' },
  between: { label: 'Missed this Drop? Join the next one.', href: '/next-drops/' },
};

export default function CurrentDropHero({ phase }: { phase: DropPhase }) {
  const cta = PHASE_CTA[phase];
  return (
    <>
      <V2HeroDrop />
      <DropHeroCta label={cta.label} href={cta.href} />
    </>
  );
}
