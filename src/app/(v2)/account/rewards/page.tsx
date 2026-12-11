import type { Metadata } from 'next';
import RewardsClient from './RewardsClient';

/**
 * /account/rewards ——「My Points & Rewards」积分商城（2026-12-11 积分兑换落地批）。
 * 账号口径 = 社交轻账号 uid（方案A；原 Shopify AccountGuard 守卫移除——积分/权益挂 uid，
 * 未登录 → 页内 OTP 登录引导卡，引导去 /account 登录后回跳）。
 */
export const metadata: Metadata = {
  title: 'My Points & Rewards',
};

export default function RewardsPage() {
  return <RewardsClient />;
}
