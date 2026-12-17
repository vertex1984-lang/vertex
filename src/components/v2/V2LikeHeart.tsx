'use client';

import { useEffect, useState } from 'react';

/**
 * Inspiration 图卡点赞（P0 2026-12-15 重写交互口径）。
 * imageId 口径 = 场景图路径（静态稳定）；登录点赞/取消 = POST /api/social/like
 * 显式 desired state（liked:boolean，绝不依赖 toggle 重放）；未登录点击 =
 * savePendingLike 本地预点赞（24h TTL、登录后 source=prelogin 定向重放），
 * 绝不用 toggle 重放。服务端降级时提示可重试，心形照常渲染不阻塞页面。
 */

const SOCIAL_API = process.env.NEXT_PUBLIC_SOCIAL_API || '/api/social';

export interface LikeState {
  counts: Record<string, number>;
  liked: Record<string, boolean>;
}

/** 行级批量拉计数（一次 GET 逗号分隔全部 imageId，与服务端 ids 解析口径一致） */
export function useLikeCounts(ids: string[]): LikeState {
  const [state, setState] = useState<LikeState>({ counts: {}, liked: {} });
  const key = ids.join(',');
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

/** 登录态直达：显式传 desired liked（省略时服务端保留 toggle，仅供旧调用方兼容） */
export async function toggleLike(imageId: string, liked?: boolean): Promise<LikeToggleResult> {
  try {
    const res = await fetch(`${SOCIAL_API}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageId, ...(typeof liked === 'boolean' ? { liked } : {}) }),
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

/** 图卡右下角心形（纯展示，点击回调由父行统一处理提示/状态） */
export default function V2LikeHeart({
  imageId,
  count,
  liked,
  onToggle,
}: {
  imageId: string;
  count: number;
  liked: boolean;
  onToggle: (imageId: string) => void;
}) {
  return (
    <button
      type="button"
      aria-label={liked ? '取消点赞' : '点赞'}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle(imageId);
      }}
      className={`absolute bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-sm backdrop-blur transition ${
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
