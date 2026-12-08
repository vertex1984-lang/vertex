import type { Metadata } from 'next';
import RewardsClient from './RewardsClient';
import AccountGuard from '@/components/v2/AccountGuard';

/** /account/rewards 静态壳（T2 My Rewards；守卫 2026-12-08 起由本页 AccountGuard 提供） */
export const metadata: Metadata = {
  title: 'My Rewards',
};

export default function RewardsPage() {
  return (
    <AccountGuard>
      <RewardsClient />
    </AccountGuard>
  );
}
