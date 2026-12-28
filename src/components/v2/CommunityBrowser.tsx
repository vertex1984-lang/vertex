'use client';

/**
 * Community Real Homes 浏览器（4B 步骤 f1）：列表 + 详情（?p=<post id>）。
 * 静态导出站点：数据全部客户端拉 /api/community/*（帖子是运行时 D1 数据，不进构建）。
 * 列表排序 Latest / Most Loved / Verified + Room 筛选 + Load more；空态诚实降级
 * （接口 503/空数据 → 说明文案，不放假内容）。方案 7.3。
 */

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import CommentThread from '@/components/v2/CommentThread';
import { resolveUrl } from '@/lib/paths';
import { v2url } from '@/lib/v2paths';
import { useShopifyStatus } from '@/lib/use-shopify-status';
import { SHARED_INSPIRATION_ENABLED } from '@/data/community-flag';
import { trackEvent } from '@/lib/gtag';

interface PostView {
  id: string;
  postType: string;
  sourceUrl: string | null;
  sourceName: string | null;
  body: string;
  roomType: string;
  styleTags: string[];
  colorTags: string[];
  dropId: string | null;
  verifiedPurchase: boolean;
  featured: boolean;
  likeCount: number;
  viewerLiked?: boolean;
  commentCount: number;
  author: string;
  publishedAt: number;
  images: Array<{ id: string; url: string; width: number | null; height: number | null; alt: string | null }>;
  products: Array<{ handle: string; relation: 'exact' | 'similar'; verified: boolean }>;
}

const SORTS = [
  { key: 'latest', label: 'Latest' },
  { key: 'loved', label: 'Most Loved' },
  { key: 'verified', label: 'Verified Purchases' },
] as const;

function fmtTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function CommunityBrowser() {
  return (
    <Suspense fallback={<div className="px-6 py-24 text-center text-sm text-charcoal-light">Loading…</div>}>
      <CommunityBrowserInner />
    </Suspense>
  );
}

function CommunityBrowserInner() {
  const router = useRouter();
  const params = useSearchParams();
  const activeId = params.get('p');

  const [typeFilter, setTypeFilter] = useState<'real_home' | 'shared_inspiration' | ''>('');
  const [sort, setSort] = useState<(typeof SORTS)[number]['key']>('latest');
  const [room, setRoom] = useState('');
  const [style, setStyle] = useState('');
  const [color, setColor] = useState('');
  const [productInput, setProductInput] = useState('');
  const [handle, setHandle] = useState('');
  const [posts, setPosts] = useState<PostView[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    async (p: number, append: boolean, over?: Partial<{ sort: string; room: string; style: string; color: string; handle: string; type: string }>) => {
      setLoading(true);
      setFailed(false);
      try {
        const q = new URLSearchParams({ page: String(p), limit: '12', sort: over?.sort ?? sort });
        const typeKey = over?.type ?? typeFilter;
        if (typeKey) q.set('type', typeKey);
        const roomKey = over?.room ?? room;
        const styleKey = over?.style ?? style;
        const colorKey = over?.color ?? color;
        const handleKey = over?.handle ?? handle;
        if (roomKey) q.set('room', roomKey);
        if (styleKey) q.set('style', styleKey);
        if (colorKey) q.set('color', colorKey);
        if (handleKey) q.set('handle', handleKey);
        const r = await fetch(`/api/community/posts?${q.toString()}`, { credentials: 'same-origin' });
        const j = (await r.json().catch(() => null)) as
          | { ok?: boolean; posts?: PostView[]; total?: number; hasMore?: boolean }
          | null;
        if (r.ok && j?.ok) {
          setPosts((prev) => (append ? [...prev, ...(j.posts ?? [])] : j.posts ?? []));
          setTotal(j.total ?? 0);
          setHasMore(j.hasMore === true);
          setPage(p);
        } else {
          setFailed(true);
        }
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [sort, room, style, color, handle]
  );

  useEffect(() => {
    void load(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, room, style, color, handle, typeFilter]);

  if (activeId) return <PostDetail id={activeId} onBack={() => router.push(v2url('/community/'))} />;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-10 sm:px-6 lg:px-10">
      <header className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand">Community</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-charcoal lg:text-3xl">Real Homes</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-charcoal-light">
          Original spaces from our community — every photo is reviewed before it appears here.
        </p>
        {/* 方案 7.3：Share Your Space 固定入口（验收缺口 8） */}
        <a
          href={v2url('/community/new')}
          className="mt-5 inline-block rounded-full bg-brand px-8 py-3 text-xs font-semibold text-white hover:opacity-90"
        >
          Share your space
        </a>
      </header>

      {/* 排序 + Room/Style/Color/Product 筛选（方案 7.3；选项只出当前加载数据里真实存在的值） */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {SORTS.map((s) => (
          <button
            key={s.key}
            onClick={() => setSort(s.key)}
            aria-pressed={sort === s.key}
            className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
              sort === s.key ? 'border-brand bg-brand text-white' : 'border-warm-gray bg-white text-charcoal hover:border-brand'
            }`}
          >
            {s.label}
          </button>
        ))}
        <span className="mx-2 h-4 w-px bg-warm-gray" aria-hidden="true" />
        {/* 4C c：类型筛选（Shared Inspiration 开关开才出，数据有才显示选中态） */}
        {SHARED_INSPIRATION_ENABLED && (
          <>
            <button onClick={() => setTypeFilter('')} aria-pressed={typeFilter === ''} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${typeFilter === '' ? 'bg-charcoal text-white' : 'text-charcoal-light hover:text-charcoal'}`}>
              All
            </button>
            <button onClick={() => setTypeFilter('real_home')} aria-pressed={typeFilter === 'real_home'} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${typeFilter === 'real_home' ? 'bg-charcoal text-white' : 'text-charcoal-light hover:text-charcoal'}`}>
              Real Homes
            </button>
            <button onClick={() => setTypeFilter('shared_inspiration')} aria-pressed={typeFilter === 'shared_inspiration'} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${typeFilter === 'shared_inspiration' ? 'bg-charcoal text-white' : 'text-charcoal-light hover:text-charcoal'}`}>
              Shared Inspiration
            </button>
            <span className="mx-2 h-4 w-px bg-warm-gray" aria-hidden="true" />
          </>
        )}
        {['', 'Bedroom', 'Living Room', 'Outdoor', 'Bathroom', 'Dining', 'Entryway'].map((r) => (
          <button
            key={r || 'all'}
            onClick={() => setRoom(r)}
            aria-pressed={room === r}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              room === r ? 'bg-charcoal text-white' : 'text-charcoal-light hover:text-charcoal'
            }`}
          >
            {r || 'All Rooms'}
          </button>
        ))}
      </div>
      {/* Style / Color / Product 筛选：选项来自已加载帖子的真实值（数据有才显示） */}
      {(() => {
        const styles = Array.from(new Set(posts.flatMap((p) => p.styleTags))).sort().slice(0, 12);
        const colors = Array.from(new Set(posts.flatMap((p) => p.colorTags))).sort().slice(0, 12);
        if (styles.length === 0 && colors.length === 0 && !handle) return null;
        return (
          <div className="mt-4 flex flex-wrap items-end justify-center gap-3 text-xs">
            {styles.length > 0 && (
              <div>
                <label htmlFor="community-filter-style" className="block font-semibold text-charcoal">Style</label>
                <select
                  id="community-filter-style"
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="mt-1 rounded-lg border border-warm-gray bg-white p-2 text-charcoal"
                >
                  <option value="">All</option>
                  {styles.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            )}
            {colors.length > 0 && (
              <div>
                <label htmlFor="community-filter-color" className="block font-semibold text-charcoal">Color</label>
                <select
                  id="community-filter-color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="mt-1 rounded-lg border border-warm-gray bg-white p-2 text-charcoal"
                >
                  <option value="">All</option>
                  {colors.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="community-filter-product" className="block font-semibold text-charcoal">Product</label>
              <div className="mt-1 flex gap-2">
                <input
                  id="community-filter-product"
                  value={productInput}
                  onChange={(e) => setProductInput(e.target.value)}
                  placeholder="product handle"
                  className="w-52 rounded-lg border border-warm-gray bg-white p-2 text-charcoal"
                />
                <button
                  onClick={() => setHandle(productInput.trim().toLowerCase())}
                  className="rounded-lg border border-charcoal px-3 py-2 font-semibold text-charcoal hover:bg-charcoal hover:text-white"
                >
                  Filter
                </button>
                {handle && (
                  <button
                    onClick={() => {
                      setProductInput('');
                      setHandle('');
                    }}
                    className="rounded-lg px-3 py-2 text-charcoal-light hover:text-charcoal"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      <p className="mt-3 text-center text-xs text-charcoal-light">
        {loading ? '' : `${total} space${total === 1 ? '' : 's'}`}
      </p>

      {/* 网格 */}
      {posts.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {posts.map((p) => (
            <button
              key={p.id}
              onClick={() => router.push(v2url(`/community/?p=${encodeURIComponent(p.id)}`))}
              className="group text-left"
            >
              <div className="overflow-hidden rounded-2xl bg-off-white">
                {p.images[0] ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={resolveUrl(p.images[0].url)}
                    alt={p.images[0].alt || `Real home by ${p.author}`}
                    loading="lazy"
                    className="aspect-[4/5] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  /* 4C d：无图灵感帖占位封面（来源域名 + 类型标识，非破图/空白块） */
                  <div className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#f8f5f0] to-[#eadfce] p-4 text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">Shared inspiration</span>
                    <span className="text-xs font-semibold text-charcoal">{sourceDomain(p.sourceUrl) || p.sourceName || 'Link'}</span>
                  </div>
                )}
              </div>
              <div className="mt-2 space-y-0.5">
                <p className="truncate text-xs font-semibold text-charcoal">
                  {p.postType === 'shared_inspiration' ? p.sourceName || 'Shared inspiration' : p.author}
                  {p.postType === 'real_home' && p.verifiedPurchase && <span className="ml-1.5 text-brand">· Verified purchase</span>}
                </p>
                <p className="line-clamp-2 text-xs text-charcoal-light">
                  {p.postType === 'shared_inspiration' ? `Found by ${p.author} · ` : ''}
                  {p.roomType || 'Home'} · {fmtTime(p.publishedAt)} · {p.commentCount} comment{p.commentCount === 1 ? '' : 's'}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* 诚实空态：接口失败 / 无内容（不放假内容） */}
      {!loading && (failed || posts.length === 0) && (
        <div className="mt-16 text-center">
          <p className="text-sm text-charcoal-light">
            {failed
              ? 'Community is loading slowly right now — please refresh in a moment.'
              : 'No spaces have been shared yet. Be the first to show us your home.'}
          </p>
        </div>
      )}

      {/* Load more */}
      {hasMore && (
        <div className="mt-10 text-center">
          <button
            onClick={() => void load(page + 1, true)}
            disabled={loading}
            className="rounded-full border border-charcoal px-8 py-3 text-xs font-semibold text-charcoal transition hover:bg-charcoal hover:text-white disabled:opacity-50"
          >
            {loading ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  );
}

function sourceDomain(url: string | null): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function PostDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { status } = useShopifyStatus();
  const loggedIn = status?.loggedIn === true;
  const [post, setPost] = useState<(PostView & { viewerLiked?: boolean }) | null>(null);
  const [likeBusy, setLikeBusy] = useState(false);
  const [state, setState] = useState<'loading' | 'ok' | 'missing'>('loading');

  async function toggleLike() {
    if (!post || likeBusy) return;
    if (!loggedIn) {
      window.location.href = v2url('/login/?redirect=/community/');
      return;
    }
    setLikeBusy(true);
    try {
      const method = post.viewerLiked ? 'DELETE' : 'POST';
      const r = await fetch(
        `/api/community/like${method === 'DELETE' ? `?target_type=community_post&target_id=${encodeURIComponent(post.id)}` : ''}`,
        {
          method,
          credentials: 'same-origin',
          headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
          body: method === 'POST' ? JSON.stringify({ targetType: 'community_post', targetId: post.id }) : undefined,
        }
      );
      const j = (await r.json().catch(() => null)) as { ok?: boolean; liked?: boolean } | null;
      if (r.ok && j?.ok) {
        const liked = j.liked === true;
        setPost({ ...post, viewerLiked: liked, likeCount: Math.max(0, post.likeCount + (liked ? 1 : -1)) });
      }
    } finally {
      setLikeBusy(false);
    }
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch(`/api/community/posts/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
        const j = (await r.json().catch(() => null)) as
          | { ok?: boolean; post?: PostView & { viewerLiked?: boolean } } | null;
        if (!alive) return;
        if (r.ok && j?.ok && j.post) {
          setPost(j.post);
          setState('ok');
          trackEvent('community_post_view', { post_id: id });
        } else {
          setState('missing');
        }
      } catch {
        if (alive) setState('missing');
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  if (state === 'loading') return <div className="px-6 py-24 text-center text-sm text-charcoal-light">Loading space…</div>;
  if (state === 'missing' || !post) {
    return (
      <div className="px-6 py-24 text-center">
        <p className="text-sm text-charcoal-light">This space is not available.</p>
        <button onClick={onBack} className="mt-4 text-xs font-semibold text-brand hover:underline">
          ← Back to Real Homes
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-10 sm:px-6 lg:px-10">
      <button onClick={onBack} className="text-xs font-semibold text-brand hover:underline">
        ← Back to Real Homes
      </button>
      <div className="mt-6 grid gap-8 lg:grid-cols-[3fr_2fr]">
        {/* 图片（1–6 张；可横向滑动） */}
        <div>
          <div className="flex snap-x gap-3 overflow-x-auto rounded-2xl bg-off-white p-3">
            {post.images.length === 0 ? (
              /* 4C d：无图灵感帖占位封面（来源域名 + 类型标识） */
              <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#f8f5f0] to-[#eadfce] p-8 text-center">
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">Shared inspiration</span>
                <span className="text-sm font-semibold text-charcoal">{sourceDomain(post.sourceUrl) || post.sourceName || 'Link'}</span>
                {post.sourceUrl && (
                  <a
                    href={post.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-[11px] font-semibold text-brand underline hover:opacity-80"
                  >
                    Open source ↗
                  </a>
                )}
              </div>
            ) : (
              post.images.map((img) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={img.id}
                  src={resolveUrl(img.url)}
                  alt={img.alt || `Real home by ${post.author}`}
                  loading="lazy"
                  className="w-full max-w-[520px] shrink-0 snap-center rounded-xl object-cover"
                />
              ))
            )}
          </div>
        </div>
        {/* 正文 + 标签 + 商品 */}
        <div>
          <p className="text-xs font-semibold text-charcoal">
            {post.postType === 'shared_inspiration' ? (
              <span className="text-brand">Shared inspiration</span>
            ) : (
              post.author
            )}
            {post.postType === 'real_home' && post.verifiedPurchase && <span className="ml-2 text-brand">· Verified purchase</span>}
          </p>
          <p className="mt-1 text-xs text-charcoal-light">
            {post.postType === 'shared_inspiration' ? (
              <>
                Source:{' '}
                {post.sourceUrl ? (
                  <a href={post.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline hover:text-brand">
                    {post.sourceName || 'link'}
                  </a>
                ) : (
                  post.sourceName || 'unknown'
                )}
                {' · '}
              </>
            ) : null}
            Community member&apos;s space · {post.roomType || 'Home'} · {fmtTime(post.publishedAt)}
          </p>
          {/* Like（4C b）：登录幂等；游客点击走登录 */}
          <button
            onClick={() => void toggleLike()}
            disabled={likeBusy}
            aria-pressed={post.viewerLiked === true}
            className={`mt-3 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
              post.viewerLiked ? 'border-brand bg-brand text-white' : 'border-warm-gray bg-white text-charcoal hover:border-brand'
            }`}
          >
            ♥ {post.likeCount}
          </button>
          {/* Share（4C g 顺序：navigator.share → 回退复制链接；纯客户端无后端） */}
          <button
            onClick={async () => {
              const shareUrl = window.location.href;
              trackEvent('community_share', { post_id: post.id });
              try {
                if (navigator.share) {
                  await navigator.share({ title: 'Makimoo Real Homes', url: shareUrl });
                } else {
                  await navigator.clipboard.writeText(shareUrl);
                }
              } catch {
                /* 用户取消/剪贴板失败静默 */
              }
            }}
            className="ml-2 mt-3 inline-flex items-center gap-2 rounded-full border border-warm-gray bg-white px-4 py-2 text-xs font-semibold text-charcoal hover:border-brand"
          >
            Share
          </button>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-charcoal">{post.body}</p>
          {(post.styleTags.length > 0 || post.colorTags.length > 0) && (
            <p className="mt-4 text-xs text-charcoal-light">
              {[...post.styleTags, ...post.colorTags].map((t) => (
                <span key={t} className="mr-2 inline-block rounded-full bg-off-white px-3 py-1 font-semibold">
                  {t}
                </span>
              ))}
            </p>
          )}
          {/* 商品卡：Exact item / Shop similar（文案严格区分——方案 7.6） */}
          {post.products.length > 0 && (
            <div className="mt-6 space-y-2">
              {post.products.map((p) => (
                <a
                  key={p.handle}
                  href={v2url(`/products/${p.handle}/`)}
                  className="flex items-center justify-between rounded-xl border border-warm-gray bg-white px-4 py-3 text-xs transition hover:border-brand"
                >
                  <span className="font-semibold text-charcoal">
                    {p.relation === 'exact' ? 'Exact item' : 'Shop similar'}
                    {p.verified && <span className="ml-2 text-brand">· Verified purchase</span>}
                  </span>
                  <span className="text-charcoal-light">View →</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
      {/* 帖内评论区（4B 完整链路含 UI；列表页只显示评论数） */}
      <div className="mt-12 border-t border-warm-gray pt-8">
        <CommentThread targetType="community_post" targetId={post.id} />
      </div>
    </div>
  );
}
