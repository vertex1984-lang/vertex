/**
 * seeany-craft-swatches-clean.js — Our Craft 页选料图 AI 清理（2026-11-30 用户定）
 * 基准图 = public/images/craft/ 下已纠方向的 webp（与页面所发一致）：
 *  1) craft-swatch-colors.webp  → 去掉布条上所有手写中文字/色号，布面纹理自然延续，其余 1:1 零改动
 *  2) craft-swatch-solids.webp  → 同上 + 移除左侧桌台之外的人脚/鞋/裤腿（深色地面自然延续），左上角包保持
 * 输出：scripts/staging/craft-clean-colors.png / craft-clean-solids.png（确认后 build-craft-images.js 会优先用它们覆盖 webp）
 * 用法: node scripts/seeany-craft-swatches-clean.js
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
const ROOT = path.join(__dirname, '..');
const CRAFT = path.join(ROOT, 'public', 'images', 'craft');
const STAGING = path.join(ROOT, 'scripts', 'staging');

const JOBS = [
  {
    src: path.join(CRAFT, 'craft-swatch-colors.webp'),
    dest: path.join(STAGING, 'craft-clean-colors.png'),
    label: 'colors',
    prompt:
      '以这张参考图为绝对基准：工作台上一列平铺的色织提花面料色卡条，每条末端有手写中文色号标注。' +
      '画面构图、机位、每根布条的颜色、提花纹理、褶皱、毛边、光影、背景全部 1:1 零改动。' +
      '唯一改动：移除布条上所有手写的中文字、数字和符号（如"5# 绿""H03 黄"等全部字迹），' +
      '字迹原位置的布料表面自然延续该布条原本的提花纹理与颜色，看不出涂改痕迹。' +
      '写实摄影质感，画面最终无任何文字、无水印。',
  },
  {
    src: path.join(CRAFT, 'craft-swatch-solids.webp'),
    dest: path.join(STAGING, 'craft-clean-solids.png'),
    label: 'solids',
    prompt:
      '以这张参考图为绝对基准：工作台上平铺的一列纯色面料样，每条右端有手写中文色号标注，' +
      '画面左侧桌面之外露出深色地面和一双人脚（鞋、裤腿）。' +
      '画面构图、机位、每块面料的颜色、纹理、褶皱、毛边、光影、木纹桌边全部 1:1 零改动。' +
      '改动仅两处：① 移除面料上所有手写中文字、数字和符号，字迹处布面自然延续原本的颜色与纹理；' +
      '② 移除左侧桌台之外的人脚、鞋和裤腿，该区域用周围深色地毯地面自然延续填充。' +
      '其余元素（含左上角的包）保持不变。写实摄影质感，画面最终无任何文字、无水印、无人。',
  },
];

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

async function pollTask(uuid, label) {
  const url = `https://api.seeany.com/api/developer/task/status?task_uuid=${encodeURIComponent(uuid)}`;
  for (let i = 0; i < 120; i++) {
    const res = await fetch(url, { headers: { 'Authorization': `Bearer ${KEY}`, 'User-Agent': 'seeany-api' } });
    const data = await res.json();
    if (data.code !== 0) throw new Error(`查询失败: ${JSON.stringify(data)}`);
    const { status, progress, assets } = data.data;
    if (i % 6 === 0) console.log(`  [${label}] ${status} ${progress ?? 0}%`);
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
  const jobs = [];
  for (const j of JOBS) {
    if (fs.existsSync(j.dest)) { console.log(`已存在，跳过: ${j.dest}`); continue; }
    const ref = await localRefDataUri(j.src);
    const uuid = await createTask(j.prompt, [ref], '3:4');
    jobs.push({ ...j, uuid });
    console.log(`创建任务 ${j.label}: ${uuid}`);
  }
  for (const job of jobs) {
    const imgUrl = await pollTask(job.uuid, job.label);
    const res = await fetch(imgUrl);
    if (!res.ok) throw new Error(`结果图下载失败: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const tmp = job.dest + '.tmp';
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, job.dest);
    console.log(`已保存 ${job.dest} (${buf.length} bytes)`);
  }
  console.log('全部完成');
})().catch((e) => { console.error('失败:', e.message); process.exit(1); });
