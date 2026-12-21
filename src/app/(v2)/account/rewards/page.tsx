import type { Metadata } from 'next';
import RewardsClient from './RewardsClient';

/**
 * /account/rewards ——「My Points & Rewards」积分商城。
 * 账号口径 = verified Shopify Customer GID；完整功能需显式开启 NEXT_PUBLIC_POINTS_ENABLED。
 */
export const metadata: Metadata = {
  title: 'My Points & Rewards',
};

export default function RewardsPage() {
  return <RewardsClient />;
}
