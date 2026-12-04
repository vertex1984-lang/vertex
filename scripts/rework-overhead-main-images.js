/**
 * rework-overhead-main-images.js — SATEEN4 + 棉质感纯色 PDP 主图改「正上方俯拍图」（2026-12-03，幂等，可重复运行）
 *
 * A. SATEEN4 贡缎四件套（6 色，23 个 asin；cream 仅 twin/full/king，其余 5 色 twin/full/queen/king）
 *   1. 更新前老图（原 1.webp）从 PDP 移除：文件删除（实为被新 1.webp 覆盖）+ 两个数据文件 images 数组移除对应条目。
 *   2. PDP 主图 = 俯拍图：1.webp（1200x1200 cover centre 卡片方图）+ 1-3x4.webp + 0-main-3x4.webp
 *      （1200x1600 cover centre，同内容，PDP 主图 + featuredImage 口径），webp q82。
 *   3. 图集 = 其余 8 张新图（源 "N (k).png"，k=1..9 去掉俯拍那张，保持 k 序）重编号 2..9.webp
 *      （fit inside ≤1600 保比例，源图均为 3:4 → 实际 1200x1600），q82。
 *   4. 数据同步：materials-map.ts images = [1..9].webp、whiteBg 全 false；
 *      products-materials.ts images 同序（altText 沿用原条目，width/height 用实际尺寸），
 *      featuredImage = "/images/products/{ASIN}/0-main-3x4.webp"（无此字段则按 MK-BTFLY4 惯例添加）。
 *   5. 23 个 asin（小写）加入 pdp-main-34-asins.ts PDP_MAIN_34_ASINS + image-aspect-overrides.ts '3/4'。
 *
 * 每色俯拍源（已人工核验）：
 *   cream=G:/床品图片/贡缎纯棉床单/1 (8).png（原 9.webp）  beige=2 (2).png（原 3.webp）
 *   mustard=3 (9).png（原 10.webp） taupe=4 (7).png（原 8.webp）
 *   terracotta=5 (7).png（原 8.webp） olive=6 (4).png（原 5.webp）
 *
 * B. 棉质感纯色 6 组（12 个 asin，MK-<组>-<色码>-QUEEN/KING；数据文件不动、已在两名单登记）
 *   仅用对应俯拍 PNG 重新生成 1.webp / 1-3x4.webp / 0-main-3x4.webp；2..N.webp 图集不动。
 *   俯拍源：CMILK4=棉质感床单套装/1 (4).png，EUCAL4=2 (6).png，LAVFG4=3 (3).png，
 *           MISTG4=4 (7).png，NUDEP4=5 (2).png，SKYBL4=6 (9).png。
 *
 * 验证（脚本内）：目录文件数（SATEEN4 = 11：1.webp + 1-3x4 + 0-main-3x4 + 2..9.webp；
 *   任务书写作 12 系把 2..9 误计为 9 个，实际 8 张图集 + 3 主图 = 11）；棉质感组文件数不变；
 *   数据数组长度 = 9 且 URL 与文件一致；featuredImage 指向 0-main-3x4.webp；两名单含全部 23 asin；
 *   全部 webp sharp metadata 可读且尺寸正确；9 个数据文件 TS shim transpile 通过。
 * 不跑 npm build，不做 git 操作。只改指定条目，不覆盖其他改动。
 * 用法: node scripts/rework-overhead-main-images.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const SATEEN_SRC = 'G:/床品图片/贡缎纯棉床单';
const MK_SRC = 'G:/床品图片/棉质感床单套装';

// ─── A. SATEEN4：色 → { n: 源前缀 N, overheadK: 俯拍 k } ────────────────────
const SATEEN_COLORS = [
  { color: 'cream', n: 1, overheadK: 8, sizes: ['twin', 'full', 'king'] },
  { color: 'beige', n: 2, overheadK: 2, sizes: ['twin', 'full', 'queen', 'king'] },
  { color: 'mustard', n: 3, overheadK: 9, sizes: ['twin', 'full', 'queen', 'king'] },
  { color: 'taupe', n: 4, overheadK: 7, sizes: ['twin', 'full', 'queen', 'king'] },
  { color: 'terracotta', n: 5, overheadK: 7, sizes: ['twin', 'full', 'queen', 'king'] },
  { color: 'olive', n: 6, overheadK: 4, sizes: ['twin', 'full', 'queen', 'king'] },
];

// ─── B. 棉质感纯色：组 → 俯拍源文件名 ────────────────────────────────────────
const MK_GROUPS = [
  { id: 'CMILK4', code: 'CMILK', src: '1 (4).png' },
  { id: 'EUCAL4', code: 'EUCAL', src: '2 (6).png' },
  { id: 'LAVFG4', code: 'LAVFG', src: '3 (3).png' },
  { id: 'MISTG4', code: 'MISTG', src: '4 (7).png' },
  { id: 'NUDEP4', code: 'NUDEP', src: '5 (2).png' },
  { id: 'SKYBL4', code: 'SKYBL', src: '6 (9).png' },
];

// SATEEN4 产品展开（23 个 asin）
const sateenProducts = [];
for (const c of SATEEN_COLORS) {
  const galleryKs = [];
  for (let k = 1; k <= 9; k++) if (k !== c.overheadK) galleryKs.push(k);
  const overheadSrc = path.join(SATEEN_SRC, `${c.n} (${c.overheadK}).png`);
  for (const size of c.sizes) {
    const asin = `SATEEN4-${c.color.toUpperCase()}-${size.toUpperCase()}`;
    sateenProducts.push({
      asin, asinLower: asin.toLowerCase(), color: c.color, size, overheadSrc, galleryKs,
      gallerySrcs: galleryKs.map((k) => path.join(SATEEN_SRC, `${c.n} (${k}).png`)),
      imageMeta: [], // {name,width,height} 转换后填充（1.webp + 2..9.webp）
    });
  }
}

// MK 产品展开（12 个 asin）
const mkProducts = [];
for (const g of MK_GROUPS) {
  for (const size of ['QUEEN', 'KING']) {
    const asin = `MK-${g.id}-${g.code}-${size}`;
    mkProducts.push({ asin, overheadSrc: path.join(MK_SRC, g.src) });
  }
}

const report = { sateenDirs: {}, mkDirs: {}, data: [], notes: [] };

// ─── 并发池 ──────────────────────────────────────────────────────────────────
async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

async function writeWebp(sharp, src, out, opts) {
  const tmp = out + '.tmp-' + process.pid + '-' + Math.random().toString(36).slice(2, 8);
  await sharp(src).resize(opts).webp({ quality: 82 }).toFile(tmp);
  fs.renameSync(tmp, out);
}

// ─── 1. 图片转换 ─────────────────────────────────────────────────────────────
async function convertImages() {
  const sharp = require('sharp');
  const jobs = [];
  // A：SATEEN4 主图 3 张（俯拍 cover）+ 图集 8 张（fit inside ≤1600 保比例）
  for (const p of sateenProducts) {
    const dir = path.join(ROOT, 'public/images/products', p.asin);
    if (!fs.existsSync(dir)) { console.error(`缺目录: ${dir}`); process.exit(1); }
    for (const f of [p.overheadSrc, ...p.gallerySrcs]) {
      if (!fs.existsSync(f)) { console.error(`缺源图: ${f}`); process.exit(1); }
    }
    jobs.push({ p, dir, kind: 'cover', src: p.overheadSrc, name: '1.webp', w: 1200, h: 1200 });
    jobs.push({ p, dir, kind: 'cover', src: p.overheadSrc, name: '1-3x4.webp', w: 1200, h: 1600 });
    jobs.push({ p, dir, kind: 'cover', src: p.overheadSrc, name: '0-main-3x4.webp', w: 1200, h: 1600 });
    p.gallerySrcs.forEach((src, i) => {
      jobs.push({ p, dir, kind: 'inside', src, name: `${i + 2}.webp` });
    });
  }
  // B：MK 仅 3 张主图（覆盖，图集不动）
  const mkDirSnapshot = new Map();
  for (const p of mkProducts) {
    const dir = path.join(ROOT, 'public/images/products', p.asin);
    if (!fs.existsSync(dir)) { console.error(`缺目录: ${dir}`); process.exit(1); }
    if (!fs.existsSync(p.overheadSrc)) { console.error(`缺源图: ${p.overheadSrc}`); process.exit(1); }
    mkDirSnapshot.set(p.asin, fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).length);
    jobs.push({ mk: p, dir, kind: 'cover', src: p.overheadSrc, name: '1.webp', w: 1200, h: 1200 });
    jobs.push({ mk: p, dir, kind: 'cover', src: p.overheadSrc, name: '1-3x4.webp', w: 1200, h: 1600 });
    jobs.push({ mk: p, dir, kind: 'cover', src: p.overheadSrc, name: '0-main-3x4.webp', w: 1200, h: 1600 });
  }
  await pool(jobs, 6, async (j) => {
    const out = path.join(j.dir, j.name);
    if (j.kind === 'cover') {
      await writeWebp(sharp, j.src, out, { width: j.w, height: j.h, fit: 'cover', position: 'centre' });
    } else {
      await writeWebp(sharp, j.src, out, { width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true });
    }
    // SATEEN4 收集 images 列表（1.webp + 2..9.webp）真实宽高
    if (j.p && !j.name.endsWith('-3x4.webp')) {
      const meta = await sharp(out).metadata();
      j.p.imageMeta.push({ name: j.name, width: meta.width, height: meta.height });
    }
  });
  for (const p of sateenProducts) {
    p.imageMeta.sort((a, b) => parseInt(a.name) - parseInt(b.name));
  }
  // SATEEN4 目录清理：删除编号 ≥10 的遗留 webp（老图集高位编号，如 10.webp），其余非常规文件只报告不动
  for (const p of sateenProducts) {
    const dir = path.join(ROOT, 'public/images/products', p.asin);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.webp'));
    const expected = new Set(['1.webp', '1-3x4.webp', '0-main-3x4.webp', ...p.galleryKs.map((_, i) => `${i + 2}.webp`)]);
    const deleted = [];
    for (const f of files) {
      const m = f.match(/^(\d+)\.webp$/);
      if (m && Number(m[1]) >= 10) { fs.unlinkSync(path.join(dir, f)); deleted.push(f); }
      else if (!expected.has(f)) report.notes.push(`${p.asin}: 保留非常规文件 ${f}（不在目标集合，未删除）`);
    }
    const finalFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    report.sateenDirs[p.asin] = { deleted, finalFiles };
  }
  // MK 目录结构记录（确认只覆盖 3 个主图，数量不变）
  for (const p of mkProducts) {
    const dir = path.join(ROOT, 'public/images/products', p.asin);
    const finalFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    report.mkDirs[p.asin] = { before: mkDirSnapshot.get(p.asin), after: finalFiles.length, finalFiles };
  }
  console.log(`images: SATEEN4 23 目录 × 11 张 + MK 12 目录 × 3 主图，共 ${jobs.length} 任务完成`);
}

// ─── 2. 数据文件写入（只改指定 23 个条目） ──────────────────────────────────
function writeDataFiles() {
  // 2a. materials-map.ts：23 个 asin 行内 images/whiteBg 改为 9 张（移除老 1.webp 条目 + 重编号）
  {
    const file = path.join(ROOT, 'src/data/materials-map.ts');
    let s = fs.readFileSync(file, 'utf8');
    for (const p of sateenProducts) {
      const imagesArr = JSON.stringify(p.imageMeta.map((m) => `/images/products/${p.asin}/${m.name}`));
      const whiteBgArr = JSON.stringify(p.imageMeta.map(() => false));
      const needle = `\n  "${p.asinLower}": `;
      const start = s.indexOf(needle);
      if (start < 0) { console.error(`materials-map.ts 缺条目 ${p.asinLower}`); process.exit(1); }
      const lineEnd = s.indexOf('\n', start + 1);
      let line = s.slice(start + 1, lineEnd);
      if (!line.includes(`"/images/products/${p.asin}/1.webp"`)) { console.error(`materials-map.ts ${p.asinLower} 行不含本产品图 URL`); process.exit(1); }
      line = line.replace(/"images":\[[^\]]*\]/, `"images":${imagesArr}`).replace(/"whiteBg":\[[^\]]*\]/, `"whiteBg":${whiteBgArr}`);
      s = s.slice(0, start + 1) + line + s.slice(lineEnd);
    }
    fs.writeFileSync(file, s, 'utf8');
    report.data.push('materials-map.ts: 23 个 asin 的 images 改为 [1..9].webp（移除老 1.webp 条目）、whiteBg 9×false');
    console.log('materials-map.ts: 23 条目已同步');
  }

  // 2b. products-materials.ts：23 个 asin 的 images 数组重建（9 张，altText 沿用）+ featuredImage 设/添
  {
    const file = path.join(ROOT, 'src/data/products-materials.ts');
    let s = fs.readFileSync(file, 'utf8');
    for (const p of sateenProducts) {
      const asinNeedle = `"asin": "${p.asin}"`;
      const asinIdx = s.indexOf(asinNeedle);
      if (asinIdx < 0) { console.error(`products-materials.ts 缺条目 ${p.asin}`); process.exit(1); }
      const imgLabelIdx = s.indexOf('"images": [', asinIdx);
      if (imgLabelIdx < 0) { console.error(`products-materials.ts ${p.asin} 缺 images`); process.exit(1); }
      // images 数组结束：从 '[' 起按方括号深度扫描（字符串内无方括号）
      const arrStart = s.indexOf('[', imgLabelIdx);
      let depth = 0, arrEnd = -1;
      for (let i = arrStart; i < s.length; i++) {
        if (s[i] === '[') depth++;
        else if (s[i] === ']') { depth--; if (depth === 0) { arrEnd = i; break; } }
      }
      if (arrEnd < 0) { console.error(`products-materials.ts ${p.asin} images 数组未闭合`); process.exit(1); }
      const oldBlock = s.slice(imgLabelIdx, arrEnd + 1);
      const alt = (oldBlock.match(/"altText": "((?:[^"\\]|\\.)*)"/) || [])[1];
      if (alt === undefined) { console.error(`products-materials.ts ${p.asin} 缺 altText`); process.exit(1); }
      // 行首缩进
      const lineStart = s.lastIndexOf('\n', imgLabelIdx) + 1;
      const indent = s.slice(lineStart, imgLabelIdx).match(/^\s*/)[0];
      const e1 = indent + '    ';
      const e2 = indent + '        ';
      const items = p.imageMeta.map((m) =>
        `${e1}{\n${e2}"url": "/images/products/${p.asin}/${m.name}",\n${e2}"altText": ${JSON.stringify(JSON.parse(`"${alt}"`))},\n${e2}"width": ${m.width},\n${e2}"height": ${m.height}\n${e1}}`
      ).join(',\n');
      const newBlock = `"images": [\n${items}\n${indent}]`;
      s = s.slice(0, imgLabelIdx) + newBlock + s.slice(arrEnd + 1);
      // featuredImage：asinIdx 与 images 之间（字段在 images 之前）
      const seg = s.slice(asinIdx, imgLabelIdx);
      const fi = seg.match(/"featuredImage": "([^"]*)"/);
      const fiVal = `/images/products/${p.asin}/0-main-3x4.webp`;
      if (fi) {
        if (fi[1] !== fiVal) s = s.slice(0, asinIdx) + seg.replace(fi[0], `"featuredImage": "${fiVal}"`) + s.slice(imgLabelIdx);
      } else {
        // 无此字段则按 MK-BTFLY4 惯例在 images 前添加
        s = s.slice(0, lineStart) + `${indent}"featuredImage": "${fiVal}",\n` + s.slice(lineStart);
      }
    }
    fs.writeFileSync(file, s, 'utf8');
    report.data.push('products-materials.ts: 23 个 asin 的 images 重建为 9 张（altText 沿用原条目，width/height=实际尺寸）；featuredImage 统一设为 0-main-3x4.webp（缺失条目按 MK-BTFLY4 惯例新增）');
    console.log('products-materials.ts: 23 条目已同步');
  }

  // 2c. pdp-main-34-asins.ts：23 个 asin 追加到 PDP_MAIN_34_ASINS（注释说明本批）
  {
    const file = path.join(ROOT, 'src/data/pdp-main-34-asins.ts');
    let s = fs.readFileSync(file, 'utf8');
    const lines = [];
    for (const p of sateenProducts) {
      if (s.includes(`'${p.asinLower}',`)) continue; // Set 内已存在则跳过（prepend 表是 'asin': 不带逗号，不误判）
      lines.push(`  '${p.asinLower}',`);
    }
    if (lines.length) {
      const idx = s.lastIndexOf(']);');
      if (idx < 0) { console.error('pdp-main-34-asins.ts anchor not found'); process.exit(1); }
      s = s.slice(0, idx) + '  // 2026-12-03：SATEEN4 贡缎四件套俯拍主图批（6 色，cream 无 queen 重复款，共 23 个 asin，PDP 主图 1-3x4.webp）\n' + lines.join('\n') + '\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    report.data.push(`pdp-main-34-asins.ts: PDP_MAIN_34_ASINS +${lines.length} asin（共 23，带本批注释）`);
    console.log(`pdp-main-34-asins.ts: +${lines.length} asin`);
  }

  // 2d. image-aspect-overrides.ts：23 个 asin 加 '3/4'
  {
    const file = path.join(ROOT, 'src/data/image-aspect-overrides.ts');
    let s = fs.readFileSync(file, 'utf8');
    const lines = [];
    for (const p of sateenProducts) {
      if (s.includes(`'${p.asinLower}':`)) continue;
      lines.push(`  '${p.asinLower}': '3/4',`);
    }
    if (lines.length) {
      // IMAGE_ASPECT_OVERRIDES 收尾 '};' 在 CARD_SQUARE（以 ']);' 收尾）之前
      const idx = s.lastIndexOf('};');
      if (idx < 0) { console.error('image-aspect-overrides.ts anchor not found'); process.exit(1); }
      s = s.slice(0, idx) + '  // 2026-12-03：SATEEN4 贡缎四件套俯拍主图批（23 个 asin，3:4 PDP 图集容器）\n' + lines.join('\n') + '\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    report.data.push(`image-aspect-overrides.ts: IMAGE_ASPECT_OVERRIDES +${lines.length} asin '3/4'（共 23）`);
    console.log(`image-aspect-overrides.ts: +${lines.length} asin`);
  }
}

// ─── 3. 验证 ─────────────────────────────────────────────────────────────────
async function verify() {
  const sharp = require('sharp');
  const ts = require('typescript');
  const errors = [];

  // a. SATEEN4：目录最终文件集 + 主图尺寸 + 数据一致
  const pmTxt = fs.readFileSync(path.join(ROOT, 'src/data/products-materials.ts'), 'utf8');
  const mmTxt = fs.readFileSync(path.join(ROOT, 'src/data/materials-map.ts'), 'utf8');
  const pdpTxt = fs.readFileSync(path.join(ROOT, 'src/data/pdp-main-34-asins.ts'), 'utf8');
  const aspectTxt = fs.readFileSync(path.join(ROOT, 'src/data/image-aspect-overrides.ts'), 'utf8');
  const expectedNames = ['1.webp', '1-3x4.webp', '0-main-3x4.webp', ...[...Array(8)].map((_, i) => `${i + 2}.webp`)];
  for (const p of sateenProducts) {
    const dir = path.join(ROOT, 'public/images/products', p.asin);
    const webps = fs.readdirSync(dir).filter((f) => f.endsWith('.webp'));
    if (webps.length !== expectedNames.length) errors.push(`${p.asin}: 目录 webp ${webps.length} != ${expectedNames.length}`);
    for (const n of expectedNames) if (!webps.includes(n)) errors.push(`${p.asin}: 缺 ${n}`);
    const check = async (name, w, h) => {
      const m = await sharp(path.join(dir, name)).metadata();
      if (m.width !== w || m.height !== h) errors.push(`${p.asin}: ${name} ${m.width}x${m.height} != ${w}x${h}`);
    };
    await check('1.webp', 1200, 1200);
    await check('1-3x4.webp', 1200, 1600);
    await check('0-main-3x4.webp', 1200, 1600);
    // materials-map images 长度 9 且 URL 一致
    const mmStart = mmTxt.indexOf(`\n  "${p.asinLower}": `);
    const mmLine = mmTxt.slice(mmStart, mmTxt.indexOf('\n', mmStart + 1));
    const mmUrls = (mmLine.match(new RegExp(`/images/products/${p.asin}/\\d+\\.webp`, 'g')) || []);
    if (mmUrls.length !== 9) errors.push(`${p.asin}: materials-map images ${mmUrls.length} != 9`);
    if (!mmLine.includes('"whiteBg":[false,false,false,false,false,false,false,false,false]')) errors.push(`${p.asin}: whiteBg 非 9×false`);
    // products-materials images 长度 9、featuredImage、宽高与实际一致
    const aIdx = pmTxt.indexOf(`"asin": "${p.asin}"`);
    const secEnd = pmTxt.indexOf('"priceRange"', aIdx);
    const sec = pmTxt.slice(aIdx, secEnd);
    const pmUrls = [...sec.matchAll(/"url": "([^"]+)"/g)].map((m) => m[1]);
    if (pmUrls.length !== 9) errors.push(`${p.asin}: products-materials images ${pmUrls.length} != 9`);
    pmUrls.forEach((u, i) => { if (u !== `/images/products/${p.asin}/${i + 1}.webp`) errors.push(`${p.asin}: url[${i}] ${u} 与目录文件不一致`); });
    if (!sec.includes(`"featuredImage": "/images/products/${p.asin}/0-main-3x4.webp"`)) errors.push(`${p.asin}: featuredImage 未指向 0-main-3x4.webp`);
    const dims = [...sec.matchAll(/"width": (\d+),\s*"height": (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    if (dims.length !== 9) errors.push(`${p.asin}: products-materials width/height 对 ${dims.length} != 9`);
    // 两名单
    if (!pdpTxt.includes(`'${p.asinLower}',`)) errors.push(`${p.asin}: PDP_MAIN_34_ASINS 缺失`);
    if (!aspectTxt.includes(`'${p.asinLower}':`)) errors.push(`${p.asin}: IMAGE_ASPECT_OVERRIDES 缺失`);
  }

  // b. MK：3 主图尺寸正确 + 文件数不变
  for (const p of mkProducts) {
    const dir = path.join(ROOT, 'public/images/products', p.asin);
    const snap = report.mkDirs[p.asin];
    if (snap.before !== snap.after) errors.push(`${p.asin}: 目录文件数 ${snap.before} -> ${snap.after} 发生变化`);
    const check = async (name, w, h) => {
      const f = path.join(dir, name);
      if (!fs.existsSync(f)) { errors.push(`${p.asin}: 缺 ${name}`); return; }
      const m = await sharp(f).metadata();
      if (m.width !== w || m.height !== h) errors.push(`${p.asin}: ${name} ${m.width}x${m.height} != ${w}x${h}`);
    };
    await check('1.webp', 1200, 1200);
    await check('1-3x4.webp', 1200, 1600);
    await check('0-main-3x4.webp', 1200, 1600);
  }

  // c. 全部生成 webp 可读（metadata 抽检已覆盖）+ 9 个数据文件 TS shim transpile
  const files = [
    'products-materials.ts', 'materials-map.ts', 'variant-groups.ts', 'new-product-handles.ts',
    'specs-overrides.ts', 'short-titles.ts', 'image-aspect-overrides.ts', 'pdp-main-34-asins.ts', 'bedding-families.ts',
  ];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, 'src/data', f), 'utf8');
    const out = ts.transpileModule(src, { reportDiagnostics: true, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
    const errs = (out.diagnostics || []).filter((d) => d.category === ts.DiagnosticCategory.Error);
    if (errs.length) errors.push(`${f}: transpile errors: ${errs.map((d) => d.messageText).join('; ')}`);
    else console.log(`shim compile OK: ${f}`);
  }

  if (errors.length) {
    console.error('验证失败:\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log('验证通过：23 个 SATEEN4 asin + 12 个 MK asin，全部检查 OK');
}

// ─── 4. 报告 ─────────────────────────────────────────────────────────────────
function printReport() {
  console.log('\n========== 处理报告 ==========');
  console.log('A. SATEEN4（贡缎 6 色，23 个 asin）');
  for (const c of SATEEN_COLORS) {
    const asins = sateenProducts.filter((p) => p.color === c.color).map((p) => p.asin);
    console.log(`  ${c.color}: 俯拍源 ${c.n} (${c.overheadK}).png → 1.webp/1-3x4.webp/0-main-3x4.webp；图集 k=${c.overheadK} 移除，其余 8 张按 k 序重编号 2..9.webp`);
    for (const a of asins) {
      const r = report.sateenDirs[a];
      console.log(`    ${a}: 删除 [${r.deleted.join(', ') || '无'}]，最终 ${r.finalFiles.length} 文件 = ${r.finalFiles.join(', ')}`);
    }
  }
  console.log('B. 棉质感纯色 6 组（12 个 asin，仅覆盖 3 个主图文件）');
  for (const g of MK_GROUPS) console.log(`  ${g.id}: 俯拍源 ${g.src}`);
  for (const p of mkProducts) {
    const r = report.mkDirs[p.asin];
    console.log(`    ${p.asin}: 文件数 ${r.before} -> ${r.after}（不变），${r.finalFiles.join(', ')}`);
  }
  console.log('数据文件改动:');
  for (const d of report.data) console.log(`  - ${d}`);
  if (report.notes.length) {
    console.log('注意:');
    for (const n of report.notes) console.log(`  - ${n}`);
  }
}

(async () => {
  await convertImages();
  writeDataFiles();
  await verify();
  printReport();
  console.log('\n全部完成（幂等：重跑无副作用）');
})().catch((e) => { console.error('失败:', e); process.exit(1); });
