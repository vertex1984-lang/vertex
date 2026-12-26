/**
 * /community —— Real Homes 列表 + 详情（4B 步骤 f1，方案 7.3）。
 *
 * 静态导出口径：帖子是运行时 D1 数据，页面壳在构建时生成、数据客户端拉 /api/community/*。
 * 详情用同一路由的 ?p=<post id>（静态导出生不成运行时 [id] 路由——功能等价，
 * 已在步骤 f1 回报 lead）。开关：NEXT_PUBLIC_COMMUNITY_ENABLED=1 才生成页面；
 * 关闭时 generateStaticParams 返回 []（页面不生成，与现状一致）。
 */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CommunityBrowser from '@/components/v2/CommunityBrowser';
import CommunityNewForm from '@/components/v2/CommunityNewForm';
import { COMMUNITY_ENABLED } from '@/data/community-flag';

export function generateStaticParams(): Array<{ slug: string[] }> {
  // output:export 要求动态路由必须声明 generateStaticParams（存在性）；
  // 开关关闭时页面组件 notFound() + prune-disabled-routes.js 清壳 → 路由不产出 HTML（关=现状）。
  // slug=[] = 列表/详情（?p=<id>）；slug=['new'] = Share Your Space 发布页（4B f2）。
  return COMMUNITY_ENABLED ? [{ slug: [] }, { slug: ['new'] }] : [{ slug: [] }];
}

// 静态导出：未列出的 slug 一律 404（防运行时注入路由）
export const dynamicParams = false;

export function generateMetadata(): Metadata {
  if (!COMMUNITY_ENABLED) return {};
  return {
    title: 'Real Homes — Makimoo Community',
    description: 'Original spaces from the Makimoo community. Every photo is reviewed before it appears.',
    alternates: { canonical: '/community/' },
  };
}

export default function CommunityPage({ params }: { params: { slug?: string[] } }) {
  if (!COMMUNITY_ENABLED) notFound();
  const path = params.slug?.[0];
  if (path === 'new') return <CommunityNewForm />;
  return <CommunityBrowser />;
}
