/**
 * 里程碑邮件骨架（2026-12-07 完整版定稿块 B）：心愿进度 50%/80% 提醒 + 开售前 48h 提醒。
 *
 * 触发：POST /api/social/milestones（外部调度/Cron Trigger 调用；CF Pages Functions
 * 不支持原生 cron——部署日用一个 Worker Cron 调用本接口）。
 * 仅当 MILESTONES_ENABLED=1 且 Authorization: Bearer MILESTONES_CRON_SECRET 正确时执行。
 *
 * KV 数据口径（SOCIAL_KV，积分类落 D1 不在此文件）：
 *   wish:{handle}:pool     = string[]（心愿池邮箱；游客留资/轻账号心愿入池时写入）
 *   wish:{handle}:wanted   = number（真实计数；pool v2 接入后由计数链路维护）
 *   wish:{handle}:goal     = number（解锁目标，同 wishlist.ts 定稿口径）
 *   wish:{handle}:notified:50 / :80 = "1"（幂等标记，每档只发一轮）
 *   drop:{handle}:opensAt  = ISO 时间（开售时间；48h 提醒源）
 *   drop:{handle}:notified:48h = "1"
 *
 * 留空降级铁律：SOCIAL_KV 缺失 → 友好错误响应；
 * RESEND_API_KEY 缺失 → 收件人静默跳过并汇总 { sent:0, skipped:true }，绝不 500。
 * 邮件模板为占位版（领导后续专项优化文案）。
 */
import { corsJson, corsPreflight } from '../_cors';
import { sendEmail, type SocialEnv } from './_shared';

interface Env extends SocialEnv {
  MILESTONES_ENABLED?: string;
  MILESTONES_CRON_SECRET?: string;
}

export const onRequestOptions: PagesFunction = async () => corsPreflight();

const THRESHOLDS = [50, 80] as const;
const MILESTONE_TPL = (title: string, pct: number): string => `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px">
  <h2 style="color:#4A3428">Almost there — ${pct}% unlocked</h2>
  <p style="font-size:14px;color:#555"><strong>${title}</strong> has reached ${pct}% of its wishlist goal.
  Keep the wishes coming — once the batch unlocks, everyone on the wishlist gets first access.</p>
  <p style="margin:24px 0"><a href="https://www.makimoohome.com/drop-home/" style="background:#8B5A2B;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:bold">View the drop</a></p>
  <p style="font-size:12px;color:#999">You received this because you wished for this item on makimoohome.com.</p>
</div>`;

const OPENS_SOON_TPL = (title: string): string => `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px">
  <h2 style="color:#4A3428">Opens in 48 hours</h2>
  <p style="font-size:14px;color:#555">Your wished item <strong>${title}</strong> opens for orders in about 48 hours.
  First come, first served — the batch is limited.</p>
  <p style="margin:24px 0"><a href="https://www.makimoohome.com/drop-home/" style="background:#8B5A2B;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:bold">Set a reminder</a></p>
</div>`;

interface WishMeta {
  pool?: string[];
  wanted?: number;
  goal?: number;
  title?: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (env.MILESTONES_ENABLED !== '1') {
    return corsJson({ ok: false, disabled: true, error: 'Milestone emails are currently disabled' });
  }
  const secret = env.MILESTONES_CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return corsJson({ ok: false, error: 'Not authorized' }, { status: 401 });
  }
  if (!env.SOCIAL_KV) return corsJson({ ok: false, error: 'Coming soon — this feature is being set up' });

  const body = (await request.json().catch(() => ({}))) as { handles?: unknown } | null;
  const handles = Array.isArray(body?.handles)
    ? body.handles.map((h) => String(h).trim()).filter(Boolean).slice(0, 50)
    : null;
  if (!handles) return corsJson({ ok: false, error: 'handles[] is required' }, { status: 400 });

  const results: { handle: string; action: string; recipients: number; sent: number }[] = [];
  let totalSent = 0;
  let skipped = 0;

  for (const handle of handles) {
    const meta = await env.SOCIAL_KV.get<WishMeta>(`wish:${handle}:pool`, 'json');
    const pool = meta?.pool ?? [];
    const wanted = meta?.wanted ?? 0;
    const goal = meta?.goal ?? 0;
    const title = meta?.title ?? handle;
    if (pool.length === 0 || goal <= 0) continue;

    const pct = Math.floor((wanted / goal) * 100);
    // ① 心愿进度 50% / 80%（每档一轮，幂等标记防重发）
    for (const t of THRESHOLDS) {
      if (pct < t) continue;
      const flag = `wish:${handle}:notified:${t}`;
      if (await env.SOCIAL_KV.get(flag)) continue;
      let sent = 0;
      for (const to of pool.slice(0, 200)) {
        const r = await sendEmail(env, to, `${title} is ${t}% unlocked`, MILESTONE_TPL(title, t));
        if (r.sent) sent += 1;
        else skipped += 1;
      }
      if (sent > 0) await env.SOCIAL_KV.put(flag, '1');
      results.push({ handle, action: `milestone-${t}`, recipients: pool.length, sent });
      totalSent += sent;
    }

    // ② 开售前 48h 提醒
    const opensAt = await env.SOCIAL_KV.get<string>(`drop:${handle}:opensAt`);
    const opensFlag = `drop:${handle}:notified:48h`;
    if (opensAt && !(await env.SOCIAL_KV.get(opensFlag))) {
      const hoursLeft = (new Date(opensAt).getTime() - Date.now()) / 3600000;
      if (hoursLeft > 0 && hoursLeft <= 48) {
        let sent = 0;
        for (const to of pool.slice(0, 200)) {
          const r = await sendEmail(env, to, `${title} opens in 48 hours`, OPENS_SOON_TPL(title));
          if (r.sent) sent += 1;
          else skipped += 1;
        }
        if (sent > 0) await env.SOCIAL_KV.put(opensFlag, '1');
        results.push({ handle, action: 'opens-48h', recipients: pool.length, sent });
        totalSent += sent;
      }
    }
  }

  return corsJson({ ok: true, checked: handles.length, totalSent, skipped, results });
};
