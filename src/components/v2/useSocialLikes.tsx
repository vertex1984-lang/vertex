'use client';

/**
 * 绀句氦涓夋湡锛?026-12-08锛夊叡浜?hooks锛?
 * - useSocialLikeState锛氱偣璧炵姸鎬佹満锛堜粠 V2InspirationRoomRow 鎶藉嚭锛?drop-home銆?inspiration銆?
 *   /scenes 涓変釜椤甸潰鍏辩敤锛屼繚璇佸悓涓€ imageId 涓夊璁℃暟浜掗€氾級銆?
 *   浜や簰娌跨敤浜屾湡瀹氱锛氱櫥褰曟墠璁℃暟锛涙湭鐧诲綍鏈湴棰勭偣锛坙ocalStorage锛? 鐧诲綍鍚?replay 琛ヨ锛?
 *   鏈嶅姟绔檷绾э紙SOCIAL_KV 缂哄け锛夆啋 琛岀骇鎻愮ず銆屽姛鑳介厤缃腑銆嶏紝涓嶉樆濉為〉闈€?
 * - useCommentCounts锛氬満鏅瘎璁烘暟鎵归噺鎷夊彇锛堟柟妗圓锛氬崱鐗?鍏ュ彛+璁℃暟瑙掓爣锛夈€?
 *   涓€娆?GET 甯﹀叏閮?slug锛堟湇鍔＄ commentcnt 姹囨€?key锛夛紝鎸傝浇鍚庡紓姝ュ彇銆佸け璐ラ潤榛橈紝
 *   涓嶉樆濉為灞忋€傞檷绾?/ 鏃犺瘎璁?鈫?绌?map锛岃鏍囦笉娓叉煋锛堣瘹瀹炲師鍒欙紝涓嶅仛鍋囨暟鎹級銆?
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
  /** 鏈嶅姟绔鏁?+ 鏈湴 toggle 鍚堝苟鍚庣殑璁℃暟鍩虹嚎 */
  counts: Record<string, number>;
  liked: Record<string, boolean>;
  loggedIn: boolean;
  /** 鎮诞 toast 鏂囨锛堢櫥褰曞紩瀵肩被甯搁┗锛屽叾浣?2.6s 鑷姩娑堝け锛?026-12-08 鐢ㄦ埛瀹氾級 */
  hint: string;
  /** 鎵嬪姩鍏抽棴 toast锛埫?鎸夐挳锛?*/
  dismissHint: () => void;
  toggle: (imageId: string) => void;
}

export function useSocialLikeState(ids: string[]): SocialLikeState {
  const key = ids.join('|');
  const [hookCounts, setHookCounts] = useState<{ counts: Record<string, number>; liked: Record<string, boolean> }>({
    counts: {},
    liked: {},
  });
  const [local, setLocal] = useState<{ counts: Record<string, number>; liked: Record<string, boolean> }>({
    counts: {},
    liked: {},
  });
  const [preLiked, setPreLiked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(getPendingLikes().map((id) => [id, true]))
  );
  const [loggedIn, setLoggedIn] = useState(false);
  const [hint, setHint] = useState('');
  const hintTimer = useRef<number | null>(null);

  // 琛岀骇鎵归噺鎷夎鏁帮紙涓€娆?GET锛涘悓浜屾湡鏈敼锛?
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

  // 鐧诲綍鎬佹娴?+ 鐧诲綍鍚庤ˉ璁板緟棰勭偣璧烇紙鍚?RoomRow 浜屾湡閫昏緫锛?
  useEffect(() => {
    let alive = true;
    socialMe().then(async (me) => {
      if (!alive) return;
      if (me.loggedIn) {
        setLoggedIn(true);
        const remaining = await replayPendingLikes();
        if (remaining < getPendingLikes().length || remaining === 0) {
          setPreLiked(() => {
            const next: Record<string, boolean> = {};
            for (const id of getPendingLikes()) next[id] = true;
            return next;
          });
        }
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** toast 灞曠ず瑙勫垯锛?026-12-08 鐢ㄦ埛瀹氾級锛氬惈 'Sign in' 鐨勭櫥褰曞紩瀵煎父椹伙紙脳 鎵嬪姩鍏抽棴/鎴愬姛鐐硅禐鍚庢竻闄わ級锛?
      鍏朵綑锛堥鐐规彁绀?缃戠粶閿欒锛?.6s 鑷姩娑堝け */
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

  async function handleToggle(imageId: string) {
    // 鏈櫥褰曪細鏈湴棰勭偣/鍙栨秷锛堢櫥褰曞悗鑷姩琛ヨ锛夛紝涓嶈姹傛湇鍔＄
    if (!loggedIn) {
      const nowLiked = !preLiked[imageId];
      setPreLiked((s) => ({ ...s, [imageId]: nowLiked }));
      if (nowLiked) addPendingLike(imageId);
      else removePendingLike(imageId);
      flash(nowLiked ? '宸查鐐癸紝鐧诲綍鍚庤嚜鍔ㄨ鍏? : '宸插彇娑堥鐐?);
      return;
    }
    const r = await toggleLike(imageId);
    if (r.ok) {
      setLocal((s) => ({
        counts: { ...s.counts, [imageId]: r.count },
        liked: { ...s.liked, [imageId]: r.liked },
      }));
      dismissHint(); // 鎴愬姛鐐硅禐鍚庢竻鎺夊父椹绘彁绀?
    } else {
      flash(r.error);
    }
  }

  return {
    // 璁℃暟鍩虹嚎 = 鏈嶅姟绔鏁?+ 鏈湴 toggle 瑕嗙洊锛涙湭鐧诲綍棰勭偣涓旀湇鍔＄鏈鏃?+1 棰勮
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
 * 璇勮鏁拌鏍囷紙闇€姹?锛屾柟妗圓锛氬崱鐗?鍏ュ彛+璁℃暟锛?
 * ========================================================================== */

/** 鎵归噺鎷夊満鏅瘎璁烘暟锛坈ommentcnt:{slug} 姹囨€?key锛屾湇鍔＄涓€娆¤繑鍥烇級 */
export function useCommentCounts(slugs: string[]): Record<string, number> {
  const key = slugs.join('|');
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

/** 璇勮鏁拌鏍囷紙浠呭満鏅鎯呭崱娓叉煋锛沜ount=0 涓嶆覆鏌撯€斺€旇瘹瀹炲師鍒欙紝涓嶈櫄鎶ワ級 */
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
