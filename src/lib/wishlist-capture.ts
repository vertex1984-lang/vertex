import { getCustomerToken } from './customer';

const CAPTURE_API = '/api/wishlist-capture';

const COOLDOWN_KEY = 'mk-wl-capture-cooldown';
const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 天

/** 触发面板载荷（productId 口径 = product.id，makimoo-ASIN，与云收藏/聚合同 key） */
export interface CaptureProductInfo {
  productId: string;
  title: string;
  /** 面板缩略图 URL（可空串，空则只显示名） */
  image?: string;
}

/** 面板事件名（WishlistCaptureModal 监听） */
export const WISHLIST_CAPTURE_EVENT = 'makimoo:wishlist-capture';

function readCooldownUntil(): number {
  if (typeof window === 'undefined') return 0;
  const raw = Number(localStorage.getItem(COOLDOWN_KEY) || 0);
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

export function isCaptureCoolingDown(): boolean {
  return Date.now() < readCooldownUntil();
}

/** 写冷却：面板被关闭或提交成功后调用——30 天内不再弹 */
export function setCaptureCooldown(): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(COOLDOWN_KEY, String(Date.now() + COOLDOWN_MS));
}

/**
 * 触发判定（调用方已保证「新增收藏」）：
 * 登录态（token 有效含过期校验）永不弹；冷却期内不弹；其余派发事件给全局面板。
 */
export function maybeTriggerCapture(info: CaptureProductInfo): void {
  if (typeof window === 'undefined') return;
  if (getCustomerToken() !== null) return; // 登录态：收藏直接走云同步，不打扰
  if (isCaptureCoolingDown()) return; // 冷却：只收藏，不弹面板
  window.dispatchEvent(new CustomEvent(WISHLIST_CAPTURE_EVENT, { detail: info }));
}

/** B 路提交：email + 营销许可写入主站 D1；失败由调用方保留输入并提示重试 */
export async function submitCapture(
  productId: string,
  email: string,
  marketingConsent: boolean
): Promise<{ ok: boolean; duplicate?: boolean }> {
  try {
    const r = await fetch(CAPTURE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, email: email.trim(), marketingConsent, requestId: crypto.randomUUID() }),
    });
    if (!r.ok) return { ok: false };
    const j = (await r.json()) as { ok?: boolean; duplicate?: boolean };
    return { ok: j.ok === true, duplicate: j.duplicate };
  } catch {
    return { ok: false };
  }
}
