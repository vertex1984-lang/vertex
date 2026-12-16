'use client';

import { useEffect, useState } from 'react';

/**
 * Inspiration 图卡点赞（2026-12-07 完整版定稿：登录才计数）。
 * 未登录点击 → 本地预点（localStorage mk-social-pending-likes，心形即亮 +1 预览）
 * + 行级轻提示「登录后计入」（/account 登录引导）；登录后 replayPendingLikes() 自动补记。
 * 服务端降级（SOCIAL_KV 缺失）时提示「功能配置中」，心形照常渲染不阻塞页面。
 */

const SOCIAL_API = process.env.NEXT_PUBLIC_SOCIAL_API || '/api/social';

export interface LikeState {
  counts: Record<string, number>;
  liked: Record<string, boolean>;
}

/** 行级批量拉计数（一次 GET 带全部 imageId，避免逐卡请求） */
export function useLikeCounts(ids: string[]): LikeState {
  const [state, setState] = useState<LikeState>({ counts: {}, liked: {} });
  const key = ids.join(','); // 2026-12-10 修复：原 join('|') 与服务端 split(',') 不匹配，批量计数/liked 恒为空（刷新丢点赞态的根因）
  useEffect(() => {
    if (!key) return;
    let alive = true;
    fetch(`${SOCIAL_API}/like?ids=${encodeURIComponent(key)}`)
      .then((r) => r.json())
      .then((j) => {
        if (alive && j?.ok && j.counts) setState({ counts: j.counts, liked: j.liked || {} });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  return state;
}

export type LikeToggleResult = { ok: true; liked: boolean; count: number } | { ok: false; error: string; needLogin?: boolean };

export async function toggleLike(imageId: string): Promise<LikeToggleResult> {
  try {
    const res = await fetch(`${SOCIAL_API}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageId }),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; liked?: boolean; count?: number; needLogin?: boolean };
    if (!res.ok || json.ok !== true) {
      return { ok: false, error: String(json.error || 'Something went wrong — please try again'), needLogin: json.needLogin === true };
    }
    return { ok: true, liked: json.liked === true, count: Number(json.count || 0) };
  } catch {
    return { ok: false, error: 'Network error — please try again' };
  }
}

/** 图卡右下角心形（纯展示，点击回调由父行统一处理提示/状态）；pos 可覆盖定位（三期：场景详情页大图用 top-3 right-3） */
export default function V2LikeHeart({
  imageId,
  count,
  liked,
  onToggle,
  pos = 'bottom-3 right-3',
}: {
  imageId: string;
  count: number;
  liked: boolean;
  onToggle: (imageId: string) => void;
  /** 定位类（Tailwind），默认卡片右下角 */
  pos?: string;
}) {
  return (
    <button
      type="button"
      aria-label={liked ? 'Unlike this scene' : 'Like this scene'}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle(imageId);
      }}
      className={`absolute ${pos} z-20 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-sm backdrop-blur transition ${
        liked
          ? 'border-brand bg-white text-brand'
          : 'border-white bg-white/95 text-charcoal hover:border-brand/60 hover:text-brand'
      }`}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill={liked ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
      {count > 0 ? count : ''}
    </button>
  );
}
