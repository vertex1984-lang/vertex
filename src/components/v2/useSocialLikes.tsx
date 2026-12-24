'use client';

/**
 * 社交三期（2026-12-08）共享 hooks：
 * - useSocialLikeState：点赞状态机（V2InspirationRoomRow、V2Lookbook、SceneView 三处共用，
 *   同一 imageId 三页计数互通）。交互沿用二期定稿 + 领导加工口径：
 *   登录才计数；未登录本地预点（localStorage）+ 登录后 replay 补记；
 *   toast 规则（2026-12-08 用户定）：含 'Sign in' 的登录引导常驻（× 手动关闭/成功点赞后清除），
 *   其余（预点提示/网络错误）2.6s 自动消失；买家可见文案统一英文。
 *   服务端降级（SOCIAL_KV 缺失）→ 行级提示，不阻塞页面。
 * - useCommentCounts：场景评论数批量拉取（需求3 方案A：卡片=入口+计数角标）。
 *   一次 GET 带全部 slug（服务端 commentcnt 汇总 key），挂载后异步取、失败静默，
 *   不阻塞首屏。降级 / 无评论 → 空 map，角标不渲染（诚实原则，不做假数据）。
 */

import { useEffect, useRef, useState } from 'react';
import { toggleLike } from './V2LikeHeart';
import {
  addPendingLike,
  getPendingLikes,
  removePendingLike,
  replayPendingLikes,
  socialMe,
} from '@/lib/social';

const SOCIAL_API = process.env.NEXT_PUBLIC_SOCIAL_API || '/api/social';

export interface SocialLikeState {
  /** 服务端计数 + 本地 toggle 合并后的计数基线 */
  counts: Record<string, number>;
  liked: Record<string, boolean>;
  loggedIn: boolean;
  /** 悬浮 toast 文案（登录引导类常驻，其余 2.6s 自动消失，2026-12-08 用户定） */
  hint: string;
  /** 手动关闭 toast（× 按钮） */
  dismissHint: () => void;
  toggle: (imageId: string) => void;
}

export function useSocialLikeState(ids: string[]): SocialLikeState {
  const key = ids.join(','); // 2026-12-10 修复：与服务端 split(',') 对齐（原 '|' 分隔符导致批量 GET 恒空）
  const [hookCounts, setHookCounts] = useState<{ counts: Record<string, number>; liked: Record<string, boolean> }>({
    counts: {},
    liked: {},
  });
  const [local, setLocal] = useState<{ counts: Record<string, number>; liked: Record<string, boolean> }>({
    counts: {},
    liked: {},
  });
  const [preLiked, setPreLiked] = useState<Record<string, boolean>>({});
  const [loggedIn, setLoggedIn] = useState(false);
  const [hint, setHint] = useState('');
  const hintTimer = useRef<number | null>(null);

  // 行级批量拉计数（一次 GET；同二期口径）
  useEffect(() => {
    if (!key) return;
    let alive = true;
    fetch(`${SOCIAL_API}/like?ids=${encodeURIComponent(key)}`)
      .then((r) => r.json())
      .then((j) => {
        if (alive && j?.ok && j.counts) setHookCounts({ counts: j.counts, liked: j.liked || {} });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);

  // 登录态检测、同页切号清理 + 登录后补记待预点赞（replay）
  useEffect(() => {
    let alive = true;
    const syncSession = async () => {
      const me = await socialMe();
      if (!alive) return;
      setLocal({ counts: {}, liked: {} });
      setHookCounts((current) => ({ counts: current.counts, liked: {} }));
      if (me.loggedIn) {
        setLoggedIn(true);
        await replayPendingLikes();
        if (!alive) return;
        const pending = getPendingLikes();
        setPreLiked(Object.fromEntries(pending.map((id) => [id, true])));
        if (key) {
          try {
            const res = await fetch(`${SOCIAL_API}/like?ids=${encodeURIComponent(key)}`);
            const json = await res.json();
            if (alive && json?.ok && json.counts) {
              setHookCounts({ counts: json.counts, liked: json.liked || {} });
            }
          } catch {
            // 保留待补记录，下一次会话同步继续重试
          }
        }
      } else {
        setLoggedIn(false);
        setPreLiked(Object.fromEntries(getPendingLikes().map((id) => [id, true])));
      }
    };
    const onSessionChange = () => void syncSession();
    void syncSession();
    window.addEventListener('mk-social-session-changed', onSessionChange);
    return () => {
      alive = false;
      window.removeEventListener('mk-social-session-changed', onSessionChange);
    };
  }, [key]);

  /** toast 展示规则（2026-12-08 用户定）：含 'Sign in' 的登录引导常驻（× 手动关闭/成功点赞后清除）；
      其余（预点提示/网络错误）2.6s 自动消失 */
  function flash(msg: string) {
    setHint(msg);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    if (!msg.includes('Sign in')) {
      hintTimer.current = window.setTimeout(() => setHint(''), 2600);
    }
  }

  function dismissHint() {
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    setHint('');
  }

  /** 问题2 打回批（2026-12-24）：同一 imageId 的会话核对进行中标记，防快速连点并发重复核对 */
  const verifyingIds = useRef<Set<string>>(new Set());

  /** 游客点击后的后台会话核准：已登录 → 纠正状态并按用户意图直达服务端；
   *  游客/查不到 → 按规则补提示。界面已先行乐观更新，此处绝不阻塞交互。 */
  async function verifyAndSyncAfterGuestClick(imageId: string, nowLiked: boolean) {
    if (verifyingIds.current.has(imageId)) return;
    verifyingIds.current.add(imageId);
    try {
      const me = await socialMe(); // 3s 超时（social.ts），超时按 unavailable
      if (me.loggedIn) {
        setLoggedIn(true);
        // 先移除预点记录（防登录后 flush 重复补记），再以显式期望值直达服务端。
        // toggleLike(imageId, liked) 是「设为期望状态」语义（幂等，非盲 toggle），
        // 失败则把意图落回预点队列（登录后 replay，liked:true 同语义）。
        removePendingLike(imageId);
        const r = await toggleLike(imageId, nowLiked);
        if (r.ok) {
          setLocal((s) => ({
            counts: { ...s.counts, [imageId]: r.count },
            liked: { ...s.liked, [imageId]: r.liked },
          }));
          dismissHint(); // 成功点赞后清掉常驻提示
        } else {
          flash(r.error);
          if (nowLiked) addPendingLike(imageId); // 失败不丢意图：落回预点，登录后补记
        }
      } else if (me.unavailable) {
        // 会话状态暂时查不到：本地已保存，但不给误导性 sign-in 常驻提示
        flash('Like saved on this device');
      } else {
        flash(nowLiked ? 'Saved — sign in to add this like to your account' : 'Saved like removed');
      }
    } finally {
      verifyingIds.current.delete(imageId);
    }
  }

  async function handleToggle(imageId: string) {
    if (!loggedIn) {
      // 游客：乐观更新（点击瞬间翻转 + 写/移 pending，界面零延迟），登录态只在后台核准。
      // pending 写入只属于游客分支——已登录路径绝不落预点队列（防跨账号归属：换人登录
      // 后 flush 会把残留 pending 记到新买家头上）。
      const nowLiked = !preLiked[imageId];
      setPreLiked((s) => ({ ...s, [imageId]: nowLiked }));
      if (nowLiked) addPendingLike(imageId);
      else removePendingLike(imageId);
      void verifyAndSyncAfterGuestClick(imageId, nowLiked);
      return;
    }
    // 已登录路径保持原样：盲 toggleLike，绝不触碰 preLiked/pending
    const r = await toggleLike(imageId);
    if (r.ok) {
      setLocal((s) => ({
        counts: { ...s.counts, [imageId]: r.count },
        liked: { ...s.liked, [imageId]: r.liked },
      }));
      dismissHint(); // 成功点赞后清掉常驻提示
    } else {
      flash(r.error);
    }
  }

  return {
    // 计数基线 = 服务端计数 + 本地 toggle 覆盖；未登录预点且服务端未记时 +1 预览
    counts: (() => {
      const merged = { ...hookCounts.counts, ...local.counts };
      const serverLiked = { ...hookCounts.liked, ...local.liked };
      const out: Record<string, number> = { ...merged };
      for (const id of Object.keys(preLiked)) {
        if (preLiked[id] && !serverLiked[id]) out[id] = (out[id] || 0) + 1;
      }
      return out;
    })(),
    liked: { ...hookCounts.liked, ...local.liked, ...preLiked },
    loggedIn,
    hint,
    dismissHint,
    toggle: handleToggle,
  };
}

/* ============================================================================
 * 评论数角标（需求3，方案A：卡片=入口+计数）
 * ========================================================================== */

/** 批量拉场景评论数（commentcnt:{slug} 汇总 key，服务端一次返回） */
export function useCommentCounts(slugs: string[]): Record<string, number> {
  const key = slugs.join(','); // 2026-12-10 修复：同上，服务端按 ',' split
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!key) return;
    let alive = true;
    fetch(`${SOCIAL_API}/comments?scenes=${encodeURIComponent(key)}`)
      .then((r) => r.json())
      .then((j) => {
        if (alive && j?.ok && j.counts) setCounts(j.counts);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  return counts;
}

/** 评论数角标（仅场景详情卡渲染；count=0 不渲染——诚实原则，不虚报） */
export function CommentBadge({ count }: { count: number }) {
  if (!(count > 0)) return null;
  return (
    <span className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-full border border-white/70 bg-white/70 px-2.5 py-1 text-xs font-semibold text-charcoal backdrop-blur">
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
      {count > 99 ? '99+' : count}
    </span>
  );
}
