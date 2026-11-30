import { SOCIAL_MAIL_FROM, RESEND_API_KEY } from './env';

/**
 * Resend 发信封装（2026-11-30 社交二期）。RESEND_API_KEY 留空 = { sent:false, reason:'未配置' }，
 * 调用方给友好提示（"邮件服务未配置"），绝不 500。
 */
export async function resendSend(to: string, subject: string, html: string): Promise<{ sent: boolean; reason?: string }> {
  if (!RESEND_API_KEY) return { sent: false, reason: '未配置' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: SOCIAL_MAIL_FROM, to: [to], subject, html }),
    });
    if (!res.ok) {
      console.error('[resend] 发信失败', res.status, (await res.text().catch(() => '')).slice(0, 300));
      return { sent: false, reason: `resend ${res.status}` };
    }
    return { sent: true };
  } catch (e) {
    console.error('[resend] 请求异常', (e as Error).message);
    return { sent: false, reason: 'resend error' };
  }
}

/** 心愿达标通知邮件模板（方案 §6：「解锁了，来买」） */
export function wishUnlockedEmail(productTitle: string, productUrl: string): string {
  return `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px">
  <h1 style="color:#4A3428;font-size:20px">It's here — your wishlist item unlocked 🎉</h1>
  <p style="font-size:14px;color:#555">Good news: <strong>${productTitle}</strong> reached its wishlist goal and the batch is now available to shop.</p>
  <p style="margin:24px 0">
    <a href="${productUrl}" style="background:#8B5A2B;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:bold">Shop it now</a>
  </p>
  <p style="font-size:12px;color:#999">You received this because you wished for this item on makimoohome.com. Batches stay limited — first come, first served.</p>
</div>`;
}
