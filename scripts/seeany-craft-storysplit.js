/**
 * seeany-craft-storysplit.js — Our Craft 页两个 StorySplit 区块配图重生成（2026-12-03 用户定）
 * 纯文生图（无参考图），写实摄影风，手部出镜贴文案：
 *  1) Choosing the Cloth「Selected by Hand, Not by Catalog」→ 面料垂在手背 + 扇形色样
 *  2) Finely Crafted「Checked Piece by Piece」→ 双手检查提花布 + 刺绣花边 + 顶针剪刀
 * 输出：scripts/staging/craft-new-colors.png / craft-new-jacquard.png（3:4, 2K）
 * 验收后由 build-craft-images.js 覆盖 public/images/craft/craft-swatch-colors.webp / craft-detail-jacquard.webp
 * 用法: node scripts/seeany-craft-storysplit.js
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
const STAGING = path.join(__dirname, 'staging');

const JOBS = [
  {
    dest: path.join(STAGING, 'craft-new-colors.png'),
    label: 'colors',
    prompt:
      '纪实风格的纺织厂设计台工作照：一只肤色的手平伸，手背上自然垂坠搭着一块' +
      '燕麦色水洗棉面料，面料呈现柔软垂感与自然褶皱、细腻织纹清晰可见；下方的' +
      '大尺寸木质裁剪工作台上，错落排开 6 块长方形布料色样，颜色为米白、燕麦、灰绿、雾蓝、' +
      '陶土、浅粉等低饱和暖调素色；工作台上自然散落着生产工具：皮尺、划粉、裁缝剪、' +
      '几枚面料卷的边缘入镜，背景是虚化的面料仓库货架与工业吊灯；' +
      '现场自然光线，画面随意真实不刻意摆拍，纪实摄影质感，' +
      '无任何文字、无水印，真实摄影质感。',
  },
  {
    dest: path.join(STAGING, 'craft-new-jacquard.png'),
    label: 'jacquard',
    prompt:
      '写实摄影风格的特写：一双肤色的手正在工作台上检查一块浅灰色暗纹提花面料，' +
      '一只手用指尖轻轻抚过布面织纹，另一只手捏起布边；面料上有精致的植物暗纹提花，' +
      '布边可见黑色植物花卉刺绣花边和整齐的缝线针脚；旁边浅色木质桌面上放着一枚' +
      '银色顶针和一把小裁缝剪；柔和的顶部自然光，浅景深特写构图，温暖中性色调，' +
      '无任何文字、无水印，真实摄影质感。',
  },
];

async function createTask(prompt, imgRatio) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${KEY}`, 'User-Agent': 'seeany-api', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      aiTypeId: 113, aiType: 'smartImg', prompt,
      inputImgs: [], imgNum: 1, imgRatio,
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
    const uuid = await createTask(j.prompt, '3:4');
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
