/**
 * /account/community —— 我的内容（4B 步骤 f2，方案 7.4）。
 * 客户端拉 /api/community/mine：全部状态（Pending review / Published / Rejected…）、
 * 驳回原因、编辑重投（PATCH → 回 pending）、删除（软删）。开关关闭时 notFound + prune 清壳。
 */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CommunityMyContent from '@/components/v2/CommunityMyContent';
import { COMMUNITY_ENABLED } from '@/data/community-flag';

export function generateStaticParams(): Array<{ slug: string[] }> {
  return [{ slug: [] }];
}

// 静态导出：未列出的 slug 一律 404
export const dynamicParams = false;

export const metadata: Metadata = {
  title: 'My content — Makimoo Community',
  alternates: { canonical: '/account/community/' },
};

export default function AccountCommunityPage() {
  if (!COMMUNITY_ENABLED) notFound();
  return <CommunityMyContent />;
}
