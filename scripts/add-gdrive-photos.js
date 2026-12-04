// 2026-12-03：G:\ 盘实拍图追加到 4 组已上线产品（一次性脚本，幂等，可重跑）
// 任务：
//   1) SATEEN4 组 6 色纯色贡缎：G:/床品图片/贡缎纯棉床单 "N (k).png"（N=套组，k=图序）
//      → 每色 9 张新图追加到该色各尺寸成员目录（2..10.webp），1.webp 主图不动。
//   2) CHERRY4（樱桃散点 9 张）→ MK-CHERRY4-BLOOM-{QUEEN,KING}/2..10.webp
//      SKROSE4（炭灰玫瑰速写 13 张，其中 7 张与现有 1..7.webp 重复，自动剔除）
//        → MK-SKROSE4-IVORY-{QUEEN,KING}/8..13.webp（6 张新图）
//      TOILE4（灰绿调的鼠尾草 10 张，其中 1 张与现有 2.webp 重复，自动剔除）
//        → MK-TOILE4-SCARLET-{QUEEN,KING}/8..16.webp（9 张新图）
//   转图口径：sharp webp q82，长边 ≤1600（fit inside，保持比例，不裁切、不放大）。
//   现有图一律保留，只追加；同套图在 Queen/King（或各尺寸）目录各放一份副本（站内惯例）。
//   排序：文件名自然排序（数字名按数值在前，GUID 名按字典序）——SATEEN4 按套内 k 序号。
//   重复检测：对 MK 三组用 24x24 灰度缩略图 MSE<400 判定与现有 webp 重复并跳过（只添加新图）。
// 数据同步：
//   materials-map.ts 对应条目 images 末尾追加新 URL、whiteBg 末尾追加 false（现有元素不动）。
//   products-materials.ts 对应条目 images 末尾追加 {url, altText, width, height}，
//   altText 沿用该条目首图 altText，width/height 取实际 webp 尺寸。
// 验证：跑完自动核对各目录文件数 = 两个数据文件 images 数组长度，且末尾顺序一致；
//   并用项目 TS shim（transpileModule）require 两个 ts 数据文件确认语法可解析。
// 用法: node scripts/add-gdrive-photos.js
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const ROOT = path.resolve(__dirname, '..');
const PRODUCTS_DIR = path.join(ROOT, 'public', 'images', 'products');

const SATEEN_SRC = 'G:/床品图片/贡缎纯棉床单';
const MK_SRC = 'G:/布料图';

// ─── 产品组定义 ────────────────────────────────────────────────────────────
// SATEEN4：cream 只有 twin/full/king（无 queen，variant-groups.ts 口径），其余 5 色 4 尺寸
// base = 追加前目录现有数字编号 webp 数量（幂等判定基准：目录数==base → 执行追加；==base+新增数 → 已完成跳过；其它 → 报错人工检查）
const SATEEN_COLORS = [
  { set: 1, color: 'CREAM', sizes: ['TWIN', 'FULL', 'KING'] },
  { set: 2, color: 'BEIGE', sizes: ['TWIN', 'FULL', 'QUEEN', 'KING'] },
  { set: 3, color: 'MUSTARD', sizes: ['TWIN', 'FULL', 'QUEEN', 'KING'] },
  { set: 4, color: 'TAUPE', sizes: ['TWIN', 'FULL', 'QUEEN', 'KING'] },
  { set: 5, color: 'TERRACOTTA', sizes: ['TWIN', 'FULL', 'QUEEN', 'KING'] },
  { set: 6, color: 'OLIVE', sizes: ['TWIN', 'FULL', 'QUEEN', 'KING'] },
];
const SATEEN_BASE = 1; // SATEEN4 各成员目录现状只有 1.webp
const MK_GROUPS = [
  { srcDir: path.join(MK_SRC, '樱桃散点'), base: 1, asins: ['MK-CHERRY4-BLOOM-QUEEN', 'MK-CHERRY4-BLOOM-KING'] },
  { srcDir: path.join(MK_SRC, '炭灰玫瑰速写'), base: 7, asins: ['MK-SKROSE4-IVORY-QUEEN', 'MK-SKROSE4-IVORY-KING'] },
  { srcDir: path.join(MK_SRC, '灰绿调的鼠尾草'), base: 7, asins: ['MK-TOILE4-SCARLET-QUEEN', 'MK-TOILE4-SCARLET-KING'] },
];

// 文件名自然排序：数字名（1.png、2.png）按数值排前，GUID 名按字典序
function naturalSort(files) {
  return files.slice().sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

// ─── 重复检测（24x24 灰度缩略图 MSE） ──────────────────────────────────────
async function thumb(p) {
  return sharp(p).resize(24, 24, { fit: 'fill' }).greyscale().raw().toBuffer();
}
function mse(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
  return s / a.length;
}
// 返回与 existDir 现有 1..base.webp 不重复的源文件（保持原顺序）
async function filterNewFiles(srcDir, files, existDir, base) {
  const exist = fs.readdirSync(existDir).filter((f) => /^\d+\.webp$/.test(f) && parseInt(f, 10) <= base);
  if (!exist.length) return files;
  const et = await Promise.all(exist.map((f) => thumb(path.join(existDir, f))));
  const keep = [];
  for (const f of files) {
    const t = await thumb(path.join(srcDir, f));
    const best = Math.min(...et.map((e) => mse(t, e)));
    if (best < 400) console.log(`  dup 跳过（与现有图重复，mse=${best.toFixed(0)}）: ${f}`);
    else keep.push(f);
  }
  return keep;
}

// ─── 转图：源 PNG → webp buffer（q82，长边 ≤1600，fit inside） ─────────────
async function convertOne(srcPath) {
  const buf = await sharp(srcPath)
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  const meta = await sharp(buf).metadata();
  return { buf, width: meta.width, height: meta.height };
}

// 目录现有最大数字编号
function maxExisting(dir) {
  if (!fs.existsSync(dir)) return 0;
  return fs.readdirSync(dir).filter((f) => /^\d+\.webp$/.test(f))
    .reduce((m, f) => Math.max(m, parseInt(f, 10)), 0);
}

// ─── 主流程 ────────────────────────────────────────────────────────────────
// targets: Map<asinUpper, { urls: string[], dims: {width,height}[], start: number }>
const targets = new Map();
const report = [];

(async () => {
  // SATEEN4
  for (const c of SATEEN_COLORS) {
    const files = fs.readdirSync(SATEEN_SRC)
      .filter((f) => new RegExp(`^${c.set} \\(\\d+\\)\\.png$`).test(f))
      .sort((a, b) => parseInt(a.match(/\((\d+)\)/)[1], 10) - parseInt(b.match(/\((\d+)\)/)[1], 10));
    if (files.length !== 9) { console.error(`SATEEN4 set ${c.set} 源图数 ${files.length} ≠ 9`); process.exit(1); }
    const start = SATEEN_BASE + 1;
    const finalCount = SATEEN_BASE + files.length;
    let conv = null;
    for (const size of c.sizes) {
      const asin = `SATEEN4-${c.color}-${size}`;
      const dir = path.join(PRODUCTS_DIR, asin);
      const cur = maxExisting(dir);
      if (cur === finalCount) { console.log(`${asin}: 已是目标状态（1..${finalCount}.webp），跳过`); continue; }
      if (cur !== SATEEN_BASE) { console.error(`${asin} 现有编号 ${cur}，既非基线 ${SATEEN_BASE} 也非目标 ${finalCount}，请人工检查`); process.exit(1); }
      if (!conv) {
        conv = [];
        for (const f of files) conv.push(await convertOne(path.join(SATEEN_SRC, f)));
      }
      fs.mkdirSync(dir, { recursive: true });
      for (let i = 0; i < conv.length; i++) {
        fs.writeFileSync(path.join(dir, `${start + i}.webp`), conv[i].buf);
      }
    }
    // 数据更新目标（无论本轮是否写入，都登记以便幂等补写/校验数据文件）
    if (conv) {
      for (const size of c.sizes) {
        const asin = `SATEEN4-${c.color}-${size}`;
        targets.set(asin, {
          urls: conv.map((_, i) => `/images/products/${asin}/${start + i}.webp`),
          dims: conv.map((x) => ({ width: x.width, height: x.height })),
        });
      }
    }
    report.push({ group: `SATEEN4-${c.color}`, src: `${SATEEN_SRC} (${c.set} (1..9).png)`, n: files.length,
      dims: conv ? `${conv[0].width}x${conv[0].height}${conv.every((x) => x.width === conv[0].width && x.height === conv[0].height) ? '' : ' 等（个别图尺寸不同）'}` : '（已落盘）',
      dirs: c.sizes.map((s) => `SATEEN4-${c.color}-${s}`), range: `${start}..${finalCount}` });
  }

  // MK 三组（Queen/King 共享同一套图）
  for (const g of MK_GROUPS) {
    const firstDir = path.join(PRODUCTS_DIR, g.asins[0]);
    // 先判定状态：所有目录都已是终态就整组跳过（避免重跑时新图被 dup 检测误判）
    const counts = g.asins.map((a) => maxExisting(path.join(PRODUCTS_DIR, a)));
    if (counts.every((x) => x > g.base)) {
      console.log(`${g.asins.join('/')}: 已是目标状态（>${g.base}.webp），跳过`);
      continue;
    }
    let files = naturalSort(fs.readdirSync(g.srcDir).filter((f) => f.endsWith('.png')));
    files = await filterNewFiles(g.srcDir, files, firstDir, g.base);
    if (!files.length) { console.error(`${g.srcDir}: 无新图但目录未达终态，请人工检查`); process.exit(1); }
    const start = g.base + 1;
    const finalCount = g.base + files.length;
    const conv = [];
    for (const f of files) conv.push(await convertOne(path.join(g.srcDir, f)));
    for (const asin of g.asins) {
      const dir = path.join(PRODUCTS_DIR, asin);
      const cur = maxExisting(dir);
      if (cur === finalCount) { console.log(`${asin}: 已是目标状态（1..${finalCount}.webp），跳过`); continue; }
      if (cur !== g.base) { console.error(`${asin} 现有编号 ${cur}，既非基线 ${g.base} 也非目标 ${finalCount}，请人工检查`); process.exit(1); }
      for (let i = 0; i < conv.length; i++) {
        fs.writeFileSync(path.join(dir, `${start + i}.webp`), conv[i].buf);
      }
      targets.set(asin, {
        urls: conv.map((_, i) => `/images/products/${asin}/${start + i}.webp`),
        dims: conv.map((x) => ({ width: x.width, height: x.height })),
      });
    }
    report.push({ group: g.asins[0].replace(/-(QUEEN|KING)$/, ''), src: g.srcDir, n: conv.length,
      dims: `${conv[0].width}x${conv[0].height}`, dirs: g.asins, range: `${start}..${finalCount}` });
  }

  console.log('\n=== 转图完成 ===');
  for (const r of report) console.log(`${r.group}: ${r.n} 张新图（${r.dims}）→ ${r.range}.webp × ${r.dirs.length} 目录`);

  if (targets.size) {
    updateMaterialsMap(targets);
    updateProductsMaterials(targets);
  } else {
    console.log('数据文件：所有条目已是目标状态，跳过');
  }

  verify();
})().catch((e) => { console.error('失败:', e); process.exit(1); });

// ─── materials-map.ts：单行 JSON 条目，images 追加 URL、whiteBg 追加 false ─
function updateMaterialsMap(targets) {
  const file = path.join(ROOT, 'src', 'data', 'materials-map.ts');
  let s = fs.readFileSync(file, 'utf8');
  let changed = 0;
  for (const [asin, t] of targets) {
    const asinLower = asin.toLowerCase();
    const lines = s.split('\n');
    const idx = lines.findIndex((l) => l.startsWith(`  "${asinLower}": `));
    if (idx < 0) { console.error(`materials-map.ts: 缺条目 ${asinLower}`); process.exit(1); }
    const line = lines[idx];
    const m = line.match(/^(\s*"[^"]+":\s*)(\{.*\})(,?\r?)$/);
    if (!m) { console.error(`materials-map.ts: 条目格式异常 ${asinLower}`); process.exit(1); }
    const entry = JSON.parse(m[2]);
    if (entry.images.includes(t.urls[t.urls.length - 1])) { console.log(`materials-map.ts: ${asinLower} 已更新，跳过`); continue; }
    entry.images = entry.images.concat(t.urls);
    entry.whiteBg = entry.whiteBg.concat(t.urls.map(() => false));
    lines[idx] = `${m[1]}${JSON.stringify(entry)}${m[3]}`;
    s = lines.join('\n');
    changed++;
  }
  if (changed) fs.writeFileSync(file, s, 'utf8');
  console.log(`materials-map.ts: ${changed} 条目更新`);
}

// ─── products-materials.ts：pretty JSON，images 数组末尾追加 {url,altText,width,height} ─
function updateProductsMaterials(targets) {
  const file = path.join(ROOT, 'src', 'data', 'products-materials.ts');
  let s = fs.readFileSync(file, 'utf8');
  let changed = 0;
  for (const [asin, t] of targets) {
    const re = new RegExp(`("asin": "${asin}"[\\s\\S]*?)(\\n([ \\t]*)"images": \\[)([\\s\\S]*?)(\\n\\3\\])`);
    const m = s.match(re);
    if (!m) { console.error(`products-materials.ts: 未找到 ${asin} 的 images 数组`); process.exit(1); }
    const lastUrl = t.urls[t.urls.length - 1];
    if (m[4].includes(`"${lastUrl}"`)) { console.log(`products-materials.ts: ${asin} 已更新，跳过`); continue; }
    const altM = m[4].match(/"altText":\s*("(?:[^"\\]|\\.)*")/);
    const altText = altM ? JSON.parse(altM[1]) : asin;
    const pad = m[3]; // "images" 行缩进
    const itemPad = pad + '    ';
    const propPad = pad + '        ';
    const items = t.urls.map((url, i) =>
      `${itemPad}{\n${propPad}"url": "${url}",\n${propPad}"altText": ${JSON.stringify(altText)},\n` +
      `${propPad}"width": ${t.dims[i].width},\n${propPad}"height": ${t.dims[i].height}\n${itemPad}}`
    ).join(',\n');
    s = s.replace(re, (mm, p1, p2, p3, arr, p5) => `${p1}${p2}${arr},\n${items}${p5}`);
    changed++;
  }
  if (changed) fs.writeFileSync(file, s, 'utf8');
  console.log(`products-materials.ts: ${changed} 条目更新`);
}

// ─── 验证：目录文件数 / 数据数组长度 / 顺序 / webp 可读 / TS 可解析 ────────
function verify() {
  const ts = require('typescript');
  require.extensions['.ts'] = function (mod, f) {
    const src = fs.readFileSync(f, 'utf8');
    const js = ts.transpileModule(src, {
      compilerOptions: { module: 'commonjs', target: 'es2020' },
    }).outputText;
    mod._compile(js, f);
  };
  const { MATERIALS_MAP } = require(path.join(ROOT, 'src', 'data', 'materials-map.ts'));
  const { MATERIALS_PRODUCTS } = require(path.join(ROOT, 'src', 'data', 'products-materials.ts'));
  console.log('TS shim require：materials-map.ts / products-materials.ts 语法 OK');

  const asins = [
    ...SATEEN_COLORS.flatMap((c) => c.sizes.map((sz) => `SATEEN4-${c.color}-${sz}`)),
    ...MK_GROUPS.flatMap((g) => g.asins),
  ];
  let fail = 0;
  (async () => {
    for (const asin of asins) {
      const dir = path.join(PRODUCTS_DIR, asin);
      const files = fs.readdirSync(dir).filter((f) => /^\d+\.webp$/.test(f))
        .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
      const entry = MATERIALS_MAP[asin.toLowerCase()];
      const prod = MATERIALS_PRODUCTS.find((p) => p.asin === asin);
      const mmUrls = entry ? entry.images : [];
      const pmUrls = prod ? prod.images.map((im) => im.url) : [];
      const dirUrls = files.map((f) => `/images/products/${asin}/${f}`);
      const okCount = mmUrls.length === files.length && pmUrls.length === files.length;
      const okOrder = JSON.stringify(mmUrls) === JSON.stringify(dirUrls) && JSON.stringify(pmUrls) === JSON.stringify(dirUrls);
      const okWhiteBg = entry && entry.whiteBg.length === mmUrls.length;
      // 新图 webp 可读性（抽查每组末张 + 首张新图全部读 metadata）
      let okRead = true;
      for (const f of files) {
        try { await sharp(path.join(dir, f)).metadata(); } catch { okRead = false; }
      }
      const pass = okCount && okOrder && okWhiteBg && okRead;
      if (!pass) fail++;
      console.log(`${pass ? 'PASS' : 'FAIL'} ${asin}: dir=${files.length} mm=${mmUrls.length} pm=${pmUrls.length} 顺序=${okOrder} whiteBg=${okWhiteBg} webp可读=${okRead}`);
    }
    if (fail) { console.error(`验证失败 ${fail} 项`); process.exit(1); }
    console.log('\n全部验证通过');
  })().catch((e) => { console.error(e); process.exit(1); });
}
