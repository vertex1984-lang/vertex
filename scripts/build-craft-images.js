/**
 * build-craft-images.js —— Our Craft 页面图片一次性处理（2026-11-30）。
 * 源图：scripts/staging/craft-raw/（13 张手机实拍：9 张印花打样 + 4 张选料/车间实录）。
 * 输出：public/images/craft/（webp q80，轻微提亮；保留手写标注/毛边/工作台痕迹，用户定不 P 图）。
 * 运行：node scripts/build-craft-images.js
 */
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');

const RAW = path.join(__dirname, 'staging', 'craft-raw');
const OUT = path.join(__dirname, '..', 'public', 'images', 'craft');
fs.mkdirSync(OUT, { recursive: true });

const BRIGHTEN = { brightness: 1.03 };

async function toWebp(input, output, { extract, resizeWidth, rotateDeg } = {}) {
  let img = sharp(path.isAbsolute(input) ? input : path.join(RAW, input)).rotate(); // 按 EXIF 纠方向
  if (rotateDeg) img = img.rotate(rotateDeg);
  if (extract) img = img.extract(extract);
  if (resizeWidth) img = img.resize({ width: resizeWidth, withoutEnlargement: true });
  const info = await img
    .modulate(BRIGHTEN)
    .webp({ quality: 80 })
    .toFile(path.join(OUT, output));
  console.log(`${output}: ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)}KB`);
}

(async () => {
  // Hero：整幅印花面料摊工作台（3024x4032 竖幅，布面约占 x 600-2660 / y 220-3660）
  // 桌面横幅：布面中部横裁 2060x858 → 2000 宽
  await toWebp('hero-floral-panel.jpg', 'craft-hero-desktop.webp', {
    extract: { left: 600, top: 1500, width: 2060, height: 858 },
    resizeWidth: 2000,
  });
  // 移动竖幅：布面中段 4:5 → 1200x1500（2026-11-30 重裁：left/top 内收到布边以内，
  // 避免顶部两角露出白色桌面；布边走向实测 top=900 时左缘 x≈653、右缘 x≈2599）
  await toWebp('hero-floral-panel.jpg', 'craft-hero-mobile.webp', {
    extract: { left: 750, top: 900, width: 1800, height: 2250 },
    resizeWidth: 1200,
  });

  // 印花打样 gallery 9 张：不裁比例，横图缩到 1200 宽、竖图 1000 宽
  const prints = [
    ['print-floral-watercolor.jpg', 'craft-print-01.webp'],
    ['print-rose-sketch.jpg', 'craft-print-02.webp'],
    ['print-floral-vintage.jpg', 'craft-print-03.webp'],
    ['print-floral-butterfly-gold.jpg', 'craft-print-04.webp'],
    ['print-floral-butterfly-red.jpg', 'craft-print-05.webp'],
    ['print-cherry-red.jpg', 'craft-print-06.webp'],
    ['print-stripe-floral-border.jpg', 'craft-print-07.webp'],
    ['print-botanical-sepia.jpg', 'craft-print-08.webp'],
    ['print-cherry-navy.jpg', 'craft-print-09.webp'],
  ];
  for (const [src, out] of prints) {
    const meta = await sharp(path.join(RAW, src)).rotate().metadata();
    await toWebp(src, out, { resizeWidth: meta.width > meta.height ? 1200 : 1000 });
  }

  // 选料 2 张 + 做工 1 张（StorySplit 容器 object-cover，保留自然竖比例即可）。
  // 2026-12-03：craft-swatch-colors / craft-detail-jacquard 两张整体换为 AI 生成图
  // （staging/craft-new-colors.png 生产现场纪实风 + craft-new-jacquard.png 双手检查提花，用户定），
  // 优先级：新 AI 图 > 旧 AI 清理版 > 原始实拍。
  const cleanOf = (name) => {
    const p = path.join(__dirname, 'staging', name);
    return fs.existsSync(p) ? p : null;
  };
  await toWebp(cleanOf('craft-new-colors.png') || cleanOf('craft-clean-colors.png') || 'swatch-color-strips.jpg', 'craft-swatch-colors.webp', { resizeWidth: 1400 });
  // 纯色样横放（2026-11-30 用户定：逆时针 90°，色样横排展示更多颜色）+
  // 只保留桌面范围（同日用户定：顶部裁到红边以下、保留色样上方白布空间，底部到木纹桌沿，3:2）
  await toWebp(cleanOf('craft-clean-solids.png') || 'swatch-solids-pastel.jpg', 'craft-swatch-solids.webp', {
    resizeWidth: 1600,
    rotateDeg: 270,
    extract: { left: 213, top: 45, width: 1622, height: 1081 },
  });
  // 提花特写优先用 AI 生成版（staging/craft-new-jacquard.png，双手检查提花+刺绣花边，2026-12-03 用户定），
  // 其次旧 AI 清理版（staging/craft-clean-jacquard.png，去手写"2号 浅灰"，2026-12-01 用户定）
  await toWebp(cleanOf('craft-new-jacquard.png') || cleanOf('craft-clean-jacquard.png') || 'detail-jacquard-grey.jpg', 'craft-detail-jacquard.webp', { resizeWidth: 1200 });

  // 双层纱（2026-12-01 新增）：2 张印花打样进 strike-off 画廊，1 张 6 色样条进 Fabric Spotlight
  await toWebp('gauze-2.jpg', 'craft-print-gauze-leaf.webp', { resizeWidth: 1200 });
  await toWebp('gauze-3.jpg', 'craft-print-gauze-rose.webp', { resizeWidth: 1400 });
  await toWebp('gauze-4.jpg', 'craft-gauze-solids.webp', { resizeWidth: 1400 });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
