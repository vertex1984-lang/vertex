'use client';

/**
 * Share Your Space 发布表单（4B 步骤 f2，方案 7.2；店主选 B 默认链路）。
 * 浏览器端预处理：createImageBitmap 解码 → Canvas 重编码 WebP（最长边 ≤2000px、q0.82）
 * ——重编码天然剥离全部 EXIF/GPS 定位信息 → 代理上传（POST 登记会话 + PUT 二进制）→
 * 发帖（requestId 幂等；consent 双确认必勾）。成功 = pending 提示 + 指向"我的内容"。
 */

import { useCallback, useRef, useState } from 'react';
import { v2url } from '@/lib/v2paths';
import { useShopifyStatus } from '@/lib/use-shopify-status';
import { SHARED_INSPIRATION_ENABLED } from '@/data/community-flag';
import { trackEvent } from '@/lib/gtag';

const MAX_IMAGES = 6;
const MAX_EDGE = 2000;
const QUALITY = 0.82;
const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
const ROOMS = ['Bedroom', 'Living Room', 'Outdoor', 'Bathroom', 'Dining', 'Entryway'];

interface PreparedImage {
  r2Key: string;
  previewUrl: string;
  bytes: number;
}

export default function CommunityNewForm() {
  const { status, loading: authLoading } = useShopifyStatus();
  const [photos, setPhotos] = useState<PreparedImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [notice] = useState('');
  const [body, setBody] = useState('');
  const [room, setRoom] = useState('Bedroom');
  const [styles, setStyles] = useState('');
  const [colors, setColors] = useState('');
  const [productHandle, setProductHandle] = useState('');
  const [productRelation, setProductRelation] = useState<'exact' | 'similar'>('exact');
  const [consentOriginal, setConsentOriginal] = useState(false);
  const [consentDisplay, setConsentDisplay] = useState(false);
  const [done, setDone] = useState<{ status: string } | null>(null);
  const requestIdRef = useRef(crypto.randomUUID());

  /** 浏览器端压缩：解码 → 等比缩放 ≤2000px → WebP q0.82（重编码剥离 EXIF/GPS） */
  const compress = useCallback(async (file: File): Promise<{ blob: Blob; width: number; height: number }> => {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', QUALITY));
    if (!blob) throw new Error('This browser cannot encode WebP — please use a recent Chrome or Edge.');
    return { blob, width, height };
  }, []);

  const onFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setError('');
      if (photos.length + files.length > MAX_IMAGES) {
        setError(`Please attach ${MAX_IMAGES} photos at most.`);
        return;
      }
      setUploading(true);
      try {
        const added: PreparedImage[] = [];
        for (const file of Array.from(files)) {
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            throw new Error(`"${file.name}" is not a JPG/PNG/WebP photo. HEIC photos: please export as JPG first.`);
          }
          if (file.size > MAX_SOURCE_BYTES) throw new Error(`"${file.name}" is over 10MB — please pick a smaller photo.`);
          setProgress(`Processing ${file.name}…`);
          const { blob, width, height } = await compress(file);
          setProgress('Uploading…');
          const sessionRes = await fetch('/api/community/uploads', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ width, height, mime: 'image/webp' }),
          });
          const session = (await sessionRes.json().catch(() => null)) as { ok?: boolean; uploadUrl?: string; error?: string } | null;
          if (!sessionRes.ok || !session?.ok || !session.uploadUrl) {
            throw new Error(session?.error || 'Upload is not available right now — please try again later.');
          }
          const putRes = await fetch(session.uploadUrl, {
            method: 'PUT',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'image/webp' },
            body: blob,
          });
          const put = (await putRes.json().catch(() => null)) as { ok?: boolean; r2Key?: string; error?: string } | null;
          if (!putRes.ok || !put?.ok || !put.r2Key) {
            throw new Error(put?.error || 'Upload failed — please try again.');
          }
          added.push({ r2Key: put.r2Key, previewUrl: URL.createObjectURL(blob), bytes: blob.size });
          setPhotos((prev) => [...prev, added[added.length - 1]].slice(0, MAX_IMAGES));
        }
        setProgress('');
      } catch (e) {
        setProgress('');
        setError((e as Error).message);
      } finally {
        setUploading(false);
      }
    },
    [compress, photos.length]
  );

  async function submit() {
    if (busy()) return;
    setError('');
    if (mode === 'shared_inspiration') {
      if (!sourceUrl.trim()) return setError('Please provide the source link.');
      if (!sourceName.trim()) return setError('Please provide the source name.');
    } else if (photos.length < 1) {
      return setError('Please attach at least 1 photo.');
    }
    if (!body.trim()) return setError('Please write a few words.');
    if (mode === 'real_home' && !consentOriginal) return setError('Please confirm originality.');
    if (!consentDisplay) return setError('Please confirm display license.');
    trackEvent('submit_start', { photos: photos.length, type: mode });
    setBusyState(true);
    try {
      const r = await fetch('/api/community/posts', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: requestIdRef.current,
          postType: mode,
          body: body.trim(),
          roomType: room,
          styleTags: styles.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 6),
          colorTags: colors.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 6),
          sourceUrl: mode === 'shared_inspiration' ? sourceUrl.trim() : undefined,
          sourceName: mode === 'shared_inspiration' ? sourceName.trim() : undefined,
          images: photos.map((p) => ({ r2Key: p.r2Key })),
          products: productHandle.trim()
            ? [{ handle: productHandle.trim().toLowerCase(), relation: mode === 'shared_inspiration' ? 'similar' : productRelation, source: mode === 'real_home' && productRelation === 'exact' ? 'order' : 'search' }]
            : [],
        }),
      });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; status?: string; error?: string } | null;
      if (r.status === 401) {
        setError('Sign in to share your space.');
        return;
      }
      if (!r.ok || !j?.ok) {
        setError(j?.error || 'Something went wrong — please try again.');
        return;
      }
      trackEvent('submit_success', { post_status: j.status || 'pending' });
      setDone({ status: j.status || 'pending' });
    } finally {
      setBusyState(false);
    }
  }

  const [busyState, setBusyState] = useState(false);
  // 4C d：双入口（Real home / Share an Inspiration；后者 SHARED_INSPIRATION_ENABLED 开才出现）
  const [mode, setMode] = useState<'real_home' | 'shared_inspiration'>('real_home');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceName, setSourceName] = useState('');
  function busy(): boolean {
    return busyState || uploading;
  }

  // F2（方案 7.9）：未登录直接给登录引导（统一登录后回到发布页），不让用户填完才被拒；
  // 登录态未知（加载中）时保持表单可见——登录失效会在上传/提交时收到 401，已填内容不丢
  if (!authLoading && status?.loggedIn !== true) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-2xl font-extrabold text-charcoal">Share your space</h1>
        <p className="mt-4 text-sm leading-relaxed text-charcoal-light">
          Sign in with your Shop account to share your space. Your photos stay yours — every
          submission is reviewed before it appears publicly.
        </p>
        <a
          // F2：登录后回到发布页（LoginForm 支持站内相对 ?redirect=，防开放重定向）
          href={v2url('/login/?redirect=/community/new')}
          className="mt-8 inline-block rounded-full bg-brand px-8 py-4 text-xs font-semibold text-white hover:opacity-90"
        >
          Sign in to continue
        </a>
        <p className="mt-4 text-[11px] text-charcoal-light">
          Purchasing is not required — original photos from any home are welcome.
        </p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-2xl font-extrabold text-charcoal">Thank you for sharing!</h1>
        <p className="mt-4 text-sm leading-relaxed text-charcoal-light">
          Your submission was sent for review and will appear in the community once approved.
        </p>
        <div className="mt-8 flex justify-center gap-4 text-xs font-semibold">
          <a href={v2url('/account/community/')} className="rounded-full border border-charcoal px-6 py-3 text-charcoal hover:bg-charcoal hover:text-white">
            My content
          </a>
          <a href={v2url('/community/')} className="rounded-full bg-brand px-6 py-3 text-white hover:opacity-90">
            Browse Real Homes
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      {/* 4C d：双入口（Real home / Share an Inspiration；后者开关开才出现） */}
      {SHARED_INSPIRATION_ENABLED && (
        <div className="flex gap-2">
          <button
            onClick={() => setMode('real_home')}
            aria-pressed={mode === 'real_home'}
            className={`rounded-full border px-5 py-2 text-xs font-semibold transition ${mode === 'real_home' ? 'border-brand bg-brand text-white' : 'border-warm-gray bg-white text-charcoal hover:border-brand'}`}
          >
            Real home
          </button>
          <button
            onClick={() => setMode('shared_inspiration')}
            aria-pressed={mode === 'shared_inspiration'}
            className={`rounded-full border px-5 py-2 text-xs font-semibold transition ${mode === 'shared_inspiration' ? 'border-brand bg-brand text-white' : 'border-warm-gray bg-white text-charcoal hover:border-brand'}`}
          >
            Share an Inspiration
          </button>
        </div>
      )}
      <p className="mt-2 text-xs font-semibold uppercase tracking-[0.2em] text-brand">
        {mode === 'shared_inspiration' ? 'Share an Inspiration' : 'Share Your Space'}
      </p>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-charcoal lg:text-3xl">
        {mode === 'shared_inspiration' ? 'Found inspiration somewhere?' : 'Show us your home'}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-charcoal-light">
        {mode === 'shared_inspiration'
          ? 'Share inspiration you found elsewhere — with a link and its source. Your name/link credit is shown publicly; every submission is reviewed first.'
          : 'Original photos only — every submission is reviewed before it appears publicly. Photos are compressed in your browser and location metadata is removed automatically.'}
      </p>

      {/* 来源（仅 Share an Inspiration）：source link + 名称 */}
      {mode === 'shared_inspiration' && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cnf-source-url" className="block text-xs font-semibold text-charcoal">Source link (https)</label>
            <input
              id="cnf-source-url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://…"
              className="mt-2 w-full rounded-xl border border-warm-gray bg-white p-3 text-sm text-charcoal"
            />
          </div>
          <div>
            <label htmlFor="cnf-source-name" className="block text-xs font-semibold text-charcoal">Author / source name</label>
            <input
              id="cnf-source-name"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder="e.g. Studio Norr"
              className="mt-2 w-full rounded-xl border border-warm-gray bg-white p-3 text-sm text-charcoal"
            />
          </div>
        </div>
      )}

      {/* 照片（real_home 1–6 张必填；shared 可选 0–6 张，或只填来源链接） */}
      <label htmlFor="cnf-photos" className="mt-8 block text-xs font-semibold text-charcoal">
        {mode === 'shared_inspiration' ? `Photos (optional, up to ${MAX_IMAGES})` : 'Photos (1–6, JPG/PNG/WebP)'}
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {photos.map((p) => (
          <div key={p.r2Key} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.previewUrl} alt="Uploaded photo preview" className="h-20 w-20 rounded-lg object-cover" />
            <button
              onClick={() => setPhotos((prev) => prev.filter((x) => x.r2Key !== p.r2Key))}
              className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-charcoal text-xs text-white"
              aria-label="Remove photo"
            >
              ×
            </button>
          </div>
        ))}
        {photos.length < MAX_IMAGES && (
          <label className="flex h-20 w-20 cursor-pointer items-center justify-center rounded-lg border border-dashed border-warm-gray text-2xl text-charcoal-light hover:border-brand">
            +
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                void onFiles(e.target.files);
                e.currentTarget.value = '';
              }}
            />
          </label>
        )}
      </div>
      {progress && <p className="mt-2 text-xs text-charcoal-light">{progress}</p>}

      {/* 正文 */}
      <label htmlFor="cnf-body" className="mt-6 block text-xs font-semibold text-charcoal">About this space (required)</label>
      <textarea
        id="cnf-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={500}
        rows={4}
        placeholder="A few words about the room and the pieces you love…"
        className="mt-2 w-full rounded-xl border border-warm-gray bg-white p-4 text-sm text-charcoal focus:border-brand focus:outline-none"
      />

      {/* 空间类型 + 标签 */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="cnf-room" className="block text-xs font-semibold text-charcoal">Room</label>
          <select id="cnf-room" value={room} onChange={(e) => setRoom(e.target.value)} className="mt-2 w-full rounded-xl border border-warm-gray bg-white p-3 text-sm text-charcoal">
            {ROOMS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="cnf-styles" className="block text-xs font-semibold text-charcoal">Style tags (comma)</label>
          <input id="cnf-styles" value={styles} onChange={(e) => setStyles(e.target.value)} placeholder="farmhouse, modern" className="mt-2 w-full rounded-xl border border-warm-gray bg-white p-3 text-sm text-charcoal" />
        </div>
        <div>
          <label htmlFor="cnf-colors" className="block text-xs font-semibold text-charcoal">Color tags (comma)</label>
          <input id="cnf-colors" value={colors} onChange={(e) => setColors(e.target.value)} placeholder="cream, sage" className="mt-2 w-full rounded-xl border border-warm-gray bg-white p-3 text-sm text-charcoal" />
        </div>
      </div>

      {/* 关联商品（可空） */}
      <div className="mt-6 grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div>
          <label htmlFor="cnf-product" className="block text-xs font-semibold text-charcoal">Link a product (optional)</label>
          <input id="cnf-product" value={productHandle} onChange={(e) => setProductHandle(e.target.value)} placeholder="product handle (from its page URL)" className="mt-2 w-full rounded-xl border border-warm-gray bg-white p-3 text-sm text-charcoal" />
        </div>
        <div>
          <label htmlFor="cnf-relation" className="block text-xs font-semibold text-charcoal">Relation</label>
          <select id="cnf-relation" value={productRelation} onChange={(e) => setProductRelation(e.target.value as 'exact' | 'similar')} className="mt-2 w-full rounded-xl border border-warm-gray bg-white p-3 text-sm text-charcoal">
            <option value="exact">Exact item (I bought it)</option>
            <option value="similar">Shop similar</option>
          </select>
        </div>
      </div>

      {/* 内容确认（方案 7.2 / 8.2：必勾；文案按类型） */}
      <div className="mt-6 space-y-2 text-xs text-charcoal">
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={consentOriginal} onChange={(e) => setConsentOriginal(e.target.checked)} className="mt-0.5" />
          <span>
            {mode === 'shared_inspiration'
              ? 'I own the rights to this content or have permission from its source to share it.'
              : 'This is my original photo and I own the rights to it.'}
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={consentDisplay} onChange={(e) => setConsentDisplay(e.target.checked)} className="mt-0.5" />
          <span>I allow Makimoo to display this content on its website and marketing channels.</span>
        </label>
      </div>

      {error && <p className="mt-4 text-xs font-semibold text-red-600">{error}</p>}
      <button
        onClick={() => void submit()}
        disabled={busy()}
        className="mt-8 w-full rounded-full bg-brand py-4 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
      >
        {uploading ? 'Processing photos…' : busyState ? 'Submitting…' : 'Submit for review'}
      </button>
      <p className="mt-3 text-center text-[11px] text-charcoal-light">
        Signed in required · reviewed before public · you can delete it anytime from My content.
      </p>
      {notice && <p className="mt-2 text-center text-xs text-charcoal-light">{notice}</p>}
    </div>
  );
}
