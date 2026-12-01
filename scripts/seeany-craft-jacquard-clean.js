/**
 * seeany-craft-jacquard-clean.js — Our Craft 页 Finely Crafted 提花特写图 AI 清理（2026-12-01 用户定）
 * 基准图 = public/images/craft/craft-detail-jacquard.webp（与页面所发一致）：
 * 移除左侧灰色提花布样上的手写中文"2号 浅灰"等全部字迹，布面纹理自然延续，其余 1:1 零改动。
 * 输出：scripts/staging/craft-clean-jacquard.png（build-craft-images.js 会优先用它覆盖 webp）
 * 用法: node scripts/seeany-craft-jacquard-clean.js
 */
const fs = require('fs');
const path = require('path');
const KEY = (() => {
  for (const p of [
    path.join(__dirname, '..', '.env'),
    path.join(__dirname, '..', '.env.local'),
    'E:\\Makimoo Website\\headless-store\\.env.local',
    'E:\\Makimoo Website\\headless-store\\.env',
  ]) {
    try {
      const env = fs.readFileSync(p, 'utf-8');
      const m = env.match(/^SEEANY_API_KEY=(.+)$/m);
      if (m) return m[1].trim();
    } catch {}
  }
})();
if (!KEY) { console.error('缺少 SEEANY_API_KEY'); process.exit(1); }

const API = 'https://api.seeany.com/api/ai/smarttask';
const SRC = path.join(__dirname, '..', 'public', 'images', 'craft', 'craft-detail-jacquard.webp');
const DEST = path.join(__dirname, 'staging', 'craft-clean-jacquard.png');

const PROMPT =
  '以这张参考图为绝对基准：桌面上两块面料样并排——左侧一块浅灰色提花面料（布面中部有手写中文色号"2号 浅灰"），' +
  '右侧一块带黑色刺绣花边的白色面料。画面构图、机位、两块面料的颜色、提花纹理、刺绣花边、褶皱、毛边、光影、背景全部 1:1 零改动。' +
  '唯一改动：移除左侧灰色布样上所有手写的中文字、数字和符号（"2号 浅灰"等全部字迹），' +
  '字迹原位置的布料表面自然延续该布样原本的提花纹理与灰色调，看不出涂改痕迹。' +
  '写实摄影质感，画面最终无任何文字、无水印。';

async function localRefDataUri(file) {
  const sharp = require('sharp');
  const buf = await sharp(file).resize(1024, 1024, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer();
  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}

async function createTask(prompt, inputImgs, imgRatio) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${KEY}`, 'User-Agent': 'seeany-api', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      aiTypeId: 113, aiType: 'smartImg', prompt,
      inputImgs, imgNum: 1, imgRatio,
      mode: 'gpt-image-2.5-sunburst', size: '2K',
    }),
  });
  const data = await res.json();
  if (data.code !== 0) throw new Error(JSON.stringify(data));
  return data.data.task_uuid;
}

async function pollTask(uuid) {
  const url = `https://api.seeany.com/api/developer/task/status?task_uuid=${encodeURIComponent(uuid)}`;
  for (let i = 0; i < 120; i++) {
    const res = await fetch(url, { headers: { 'Authorization': `Bearer ${KEY}`, 'User-Agent': 'seeany-api' } });
    const data = await res.json();
    if (data.code !== 0) throw new Error(`查询失败: ${JSON.stringify(data)}`);
    const { status, progress, assets } = data.data;
    if (i % 6 === 0) console.log(`  [jacquard] ${status} ${progress ?? 0}%`);
    if (status === 'succeeded' || status === 'partial_failed') {
      const img = assets?.[0]?.images?.[0]?.url;
      if (!img) throw new Error(`无结果图: ${JSON.stringify(data.data).slice(0, 300)}`);
      return img;
    }
    if (status === 'failed') throw new Error(`任务失败: ${data.data.error_message || '未知原因'}`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error('轮询超时');
}

(async () => {
  if (fs.existsSync(DEST)) { console.log(`已存在，跳过: ${DEST}`); return; }
  const ref = await localRefDataUri(SRC);
  const uuid = await createTask(PROMPT, [ref], '3:4');
  console.log(`创建任务 jacquard: ${uuid}`);
  const imgUrl = await pollTask(uuid);
  const res = await fetch(imgUrl);
  if (!res.ok) throw new Error(`结果图下载失败: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(DEST + '.tmp', buf);
  fs.renameSync(DEST + '.tmp', DEST);
  console.log(`已保存 ${DEST} (${buf.length} bytes)`);
})().catch((e) => { console.error('失败:', e.message); process.exit(1); });
