import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import SceneView from '@/components/v2/SceneView';
import { SCENES, getSceneCards, getSceneViewData } from '@/data/scenes';
import { getPublishedSceneSlugs, validateSceneHotspots, validateSceneDropAssignments } from '@/data/scene-registry';

// 构建期校验（4A）：热区 handle 死链/隐藏商品在此抛错，阻断 next build
validateSceneHotspots();
// Drop 01 归属守卫（lead 2026-12-26）：标了 dropId 却无 Drop 01 热区 → 阻断构建（不凭图猜）
validateSceneDropAssignments();

// 静态导出：已发布场景 slug 构建期全部预渲染；draft 场景不生成页面（4A 注册表口径）
export function generateStaticParams() {
  return getPublishedSceneSlugs().map((slug) => ({ slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const scene = SCENES.find((s) => s.slug === params.slug);
  if (!scene) return {};
  const title = scene.seoTitle ?? `${scene.title} – Shop the Look`;
  const description = scene.seoDescription ?? scene.tagline;
  const socialImage = scene.socialImage ?? scene.heroImage;
  return {
    title,
    description,
    alternates: { canonical: `/scenes/${scene.slug}/` },
    openGraph: {
      title,
      description,
      url: `/scenes/${scene.slug}/`,
      images: [{ url: socialImage, width: 1200, height: 1600, alt: scene.heroAlt }],
    },
  };
}

export default function ScenePage({ params }: { params: { slug: string } }) {
  const scene = getSceneViewData(params.slug);
  if (!scene) notFound();
  // Related Inspiration（"Switch the vibe"，4A 验收 A1#3 修复）：只列已发布场景（draft 不出现），
  // 排序恢复原 addedAt 倒序（getSceneCards 口径——声明顺序无业务理由，两态一致）
  const published = new Set(getPublishedSceneSlugs());
  const otherScenes = getSceneCards().filter((s) => s.slug !== scene.slug && published.has(s.slug));
  return <SceneView scene={scene} otherScenes={otherScenes} />;
}
