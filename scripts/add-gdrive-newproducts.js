/**
 * add-gdrive-newproducts.js — 17 组全新床品四件套接入（2026-12-03，幂等，可重复运行）
 * 每组 Queen + King 两个 asin，共 34 SKU；Coming Soon 模式（availableForSale:false，price "0.00"）。
 *
 * 组清单（asin = MK-<GROUP>-<COLORCODE>-<SIZE>，源图 G:\）：
 *  A. Cotton Feel 纯色（fabric cotton-feel，specs material "Cotton-Like"，源 G:/床品图片/棉质感床单套装，文件名 "N (k).png"）
 *   1. MK-CMILK4-CMILK  Coconut Milk（N=1，11 图）
 *   2. MK-EUCAL4-EUCAL  Eucalyptus（N=2，9 图）
 *   3. MK-LAVFG4-LAVFG  Lavender Fog（N=3，9 图）
 *   4. MK-MISTG4-MISTG  Mist Grey（N=4，8 图）
 *   5. MK-NUDEP4-NUDEP  Nude Pink（N=5，9 图）
 *   6. MK-SKYBL4-SKYBL  Sky Blue（N=6，9 图）
 *   色码均不与 PERCALE 既有 asin 前缀（COCONUT/EUCA/LAVENDER/MIST/NUDE/SKY）冲突；展示名复用同名色。
 *  B. Cotton Seersucker（fabric cotton-seersucker，material "Cotton Seersucker"）
 *   7. MK-CAMEL4-CAMEL  Camel（G:/布料图/浅咖纯色，9 图）
 *   8. MK-MOCHA4-MOCHA  Mocha（G:/布料图/纯色摩卡棕，11 图）
 *   9. MK-FLAX4-FLAX    Flax（G:/布料图/麻本色的泡泡纱，10 图）
 *      ⚠ 该组源图实为灰调植物速写印花（A 面印花、B 面麻本色纯色），按印花写 title/bullets（title 用 Botanical Print、
 *      不带 Solid），分组/色名仍按任务定归 B、色名 Flax——见报告。
 *  C. TOILE 同版换色（fabric linen-feel，material "Linen-Like"，bullets 仿 MK-TOILE4-SCARLET）
 *  10. MK-STOILE4-SEPIA Sepia Toile（G:/布料图/金色线稿 + 深褐蚀刻花束，9 图）
 *  11. MK-OTOILE4-OLIVE Olive Toile（G:/布料图/橄榄金线稿 + 墨绿蚀刻花束，11 图）
 *  D. 花色 6 组（bullets 仿 CHERRY4/SKROSE4）
 *  12. MK-RSTRIPE4-ROSE  Rose Stripe（G:/布料图/玫红花枝条纹，8 图，Cotton Seersucker）
 *  13. MK-TBLOOM4-TAUPE  Taupe Bloom（G:/布料图/暖灰褐色的亚麻感花布，12 图，Linen-Like）
 *  14. MK-SFLORAL4-SEPIAF Sepia Floral（G:/布料图/褐灰水彩花 + 浅褐线描，11 图，Linen-Like）
 *  15. MK-USKETCH4-UMBER Umber Sketch（G:/布料图/褐灰花枝速写，11 图，Linen-Like）
 *  16. MK-ISTRIPE4-INDIGO Indigo Stripe（G:/布料图/黑灰花纹蓝条纹，9 图，Cotton Seersucker）
 *  17. MK-SATFL4-SATIN   Satin Floral（G:/布料图/缎面花布，12 图，Satin，fabric 段 satin）
 *
 * 写入文件（只追加，不覆盖既有改动）：
 *   products-materials.ts（含 featuredImage 0-main-3x4.webp 字段，仿 MK-BTFLY4 条目）、materials-map.ts、
 *   variant-groups.ts（17 个新组，optionName 'Size'）、new-product-handles.ts、specs-overrides.ts、
 *   short-titles.ts、image-aspect-overrides.ts（3/4）、pdp-main-34-asins.ts（PDP_MAIN_34_ASINS）、
 *   bedding-families.ts（classifySet 前缀 + COLOR_LABELS 组 id→展示名）。
 * 图片：每组源图第一张 → 1.webp（1200x1200 cover centre 卡片方图）+ 1-3x4.webp（1200x1600 cover centre PDP 主图）
 *   + 0-main-3x4.webp（1200x1600，与 1-3x4 同内容，featuredImage 用）；其余图 ≤1600px 保比例不裁切，编号 2..N.webp。
 *   Queen/King 两个 asin 目录各生成一份同内容图集（同 TOILE4/CHERRY4 既有惯例）。
 * 不跑 generate-tags / build-sitemap / build-weights / build；不动 shopify-map.ts、product-weights.ts、scripts/staging/。
 * 用法: node scripts/add-gdrive-newproducts.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const SIZES = [
  { key: 'queen', name: 'Queen', duvet: '88 x 88 in', sheet: '60 x 80 in', pc: '20 x 30 in', cm: '220 x 220 cm', dims: [220, 220] },
  { key: 'king', name: 'King', duvet: '104 x 90 in', sheet: '78 x 80 in', pc: '20 x 36 in', cm: '260 x 220 cm', dims: [260, 220] },
];

// kind: 'solid' → title 带 Solid；'print' → title 带 Print（pattern 缺省取 color）
const GROUPS = [
  // ── A. Cotton Feel 纯色（G:/床品图片/棉质感床单套装，"N (k).png"） ──
  { id: 'CMILK4', code: 'CMILK', color: 'Coconut Milk', kind: 'solid', fabricSeg: 'cotton-feel', fabricTitle: 'Cotton Feel', material: 'Cotton-Like', colorSlug: 'coconut-milk', srcDir: 'G:/床品图片/棉质感床单套装', filePrefix: '1',
    desc: 'A solid coconut milk white in a soft cotton-feel weave—clean and airy, it layers easily with any bedroom palette.' },
  { id: 'EUCAL4', code: 'EUCAL', color: 'Eucalyptus', kind: 'solid', fabricSeg: 'cotton-feel', fabricTitle: 'Cotton Feel', material: 'Cotton-Like', colorSlug: 'eucalyptus', srcDir: 'G:/床品图片/棉质感床单套装', filePrefix: '2',
    desc: 'A solid eucalyptus green in a soft cotton-feel weave—a muted grey-green that brings a calm, botanical note to the room.' },
  { id: 'LAVFG4', code: 'LAVFG', color: 'Lavender Fog', kind: 'solid', fabricSeg: 'cotton-feel', fabricTitle: 'Cotton Feel', material: 'Cotton-Like', colorSlug: 'lavender-fog', srcDir: 'G:/床品图片/棉质感床单套装', filePrefix: '3',
    desc: 'A solid lavender fog in a soft cotton-feel weave—a pale, hazy lilac that reads soft and restful.' },
  { id: 'MISTG4', code: 'MISTG', color: 'Mist Grey', kind: 'solid', fabricSeg: 'cotton-feel', fabricTitle: 'Cotton Feel', material: 'Cotton-Like', colorSlug: 'mist-grey', srcDir: 'G:/床品图片/棉质感床单套装', filePrefix: '4',
    desc: 'A solid mist grey in a soft cotton-feel weave—a cool, pale grey-blue that pairs quietly with any décor.' },
  { id: 'NUDEP4', code: 'NUDEP', color: 'Nude Pink', kind: 'solid', fabricSeg: 'cotton-feel', fabricTitle: 'Cotton Feel', material: 'Cotton-Like', colorSlug: 'nude-pink', srcDir: 'G:/床品图片/棉质感床单套装', filePrefix: '5',
    desc: 'A solid nude pink in a soft cotton-feel weave—a gentle, warm blush that stays soft and understated.' },
  { id: 'SKYBL4', code: 'SKYBL', color: 'Sky Blue', kind: 'solid', fabricSeg: 'cotton-feel', fabricTitle: 'Cotton Feel', material: 'Cotton-Like', colorSlug: 'sky-blue', srcDir: 'G:/床品图片/棉质感床单套装', filePrefix: '6',
    desc: 'A solid sky blue in a soft cotton-feel weave—light and fresh, it keeps the bed looking crisp and airy.' },
  // ── B. Cotton Seersucker ──
  { id: 'CAMEL4', code: 'CAMEL', color: 'Camel', kind: 'solid', fabricSeg: 'cotton-seersucker', fabricTitle: 'Cotton Seersucker', material: 'Cotton Seersucker', colorSlug: 'camel', srcDir: 'G:/布料图/浅咖纯色',
    desc: 'A solid camel beige in a puckered cotton seersucker weave—warm and neutral, with a light, airy texture.' },
  { id: 'MOCHA4', code: 'MOCHA', color: 'Mocha', kind: 'solid', fabricSeg: 'cotton-seersucker', fabricTitle: 'Cotton Seersucker', material: 'Cotton Seersucker', colorSlug: 'mocha', srcDir: 'G:/布料图/纯色摩卡棕',
    desc: 'A solid mocha taupe in a puckered cotton seersucker weave—a muted earthy neutral with a light, airy texture.' },
  { id: 'FLAX4', code: 'FLAX', color: 'Flax', kind: 'print', pattern: 'Botanical', fabricSeg: 'cotton-seersucker', fabricTitle: 'Cotton Seersucker', material: 'Cotton Seersucker', colorSlug: 'flax', srcDir: 'G:/布料图/麻本色的泡泡纱',
    desc: 'A grey botanical sketch print drifts across a natural flax cotton-seersucker ground, reversing to a solid flax beige.' },
  // ── C. TOILE 换色（Linen Feel） ──
  { id: 'STOILE4', code: 'SEPIA', color: 'Sepia Toile', kind: 'print', fabricSeg: 'linen-feel', fabricTitle: 'Linen Feel', material: 'Linen-Like', colorSlug: 'sepia-toile', srcDir: 'G:/布料图/金色线稿 + 深褐蚀刻花束',
    desc: 'Sepia-brown etched toile bouquets with delicate golden butterfly accents drift across a warm ivory linen-feel ground, reversing to a solid light taupe.' },
  { id: 'OTOILE4', code: 'OLIVE', color: 'Olive Toile', kind: 'print', fabricSeg: 'linen-feel', fabricTitle: 'Linen Feel', material: 'Linen-Like', colorSlug: 'olive-toile', srcDir: 'G:/布料图/橄榄金线稿 + 墨绿蚀刻花束',
    desc: 'Ink-green etched toile bouquets with soft olive-gold butterfly accents drift across a warm ivory linen-feel ground, reversing to a solid pale grey-green.' },
  // ── D. 花色 6 组 ──
  { id: 'RSTRIPE4', code: 'ROSE', color: 'Rose Stripe', kind: 'print', fabricSeg: 'cotton-seersucker', fabricTitle: 'Cotton Seersucker', material: 'Cotton Seersucker', colorSlug: 'rose-stripe', srcDir: 'G:/布料图/玫红花枝条纹',
    desc: 'Rose-pink floral vines trail along fine dotted stripes on an ivory cotton-seersucker ground, reversing to a solid dusty pink.' },
  { id: 'TBLOOM4', code: 'TAUPE', color: 'Taupe Bloom', kind: 'print', fabricSeg: 'linen-feel', fabricTitle: 'Linen Feel', material: 'Linen-Like', colorSlug: 'taupe-bloom', srcDir: 'G:/布料图/暖灰褐色的亚麻感花布',
    desc: 'Dusty rose and cream watercolor blossoms scatter across a warm taupe linen-feel ground, reversing to a solid grey taupe.' },
  { id: 'SFLORAL4', code: 'SEPIAF', color: 'Sepia Floral', kind: 'print', fabricSeg: 'linen-feel', fabricTitle: 'Linen Feel', material: 'Linen-Like', colorSlug: 'sepia-floral', srcDir: 'G:/布料图/褐灰水彩花 + 浅褐线描',
    desc: 'Soft sepia-grey watercolor blossoms traced with light brown line work bloom across an ivory linen-feel ground, reversing to a solid light taupe.' },
  { id: 'USKETCH4', code: 'UMBER', color: 'Umber Sketch', kind: 'print', fabricSeg: 'linen-feel', fabricTitle: 'Linen Feel', material: 'Linen-Like', colorSlug: 'umber-sketch', srcDir: 'G:/布料图/褐灰花枝速写',
    desc: 'Umber-grey sketch-style floral branches drift across a pale grey linen-feel ground, reversing to a solid deep grey.' },
  { id: 'ISTRIPE4', code: 'INDIGO', color: 'Indigo Stripe', kind: 'print', fabricSeg: 'cotton-seersucker', fabricTitle: 'Cotton Seersucker', material: 'Cotton Seersucker', colorSlug: 'indigo-stripe', srcDir: 'G:/布料图/黑灰花纹蓝条纹',
    desc: 'Black-grey ornamental floral bands and fine indigo pinstripes line an ivory cotton-seersucker ground, reversing to a solid light grey-blue.' },
  { id: 'SATFL4', code: 'SATIN', color: 'Satin Floral', kind: 'print', pattern: 'Floral', fabricSeg: 'satin', fabricTitle: 'Satin', material: 'Satin', colorSlug: 'floral', srcDir: 'G:/布料图/缎面花布',
    desc: 'A silvery-grey floral toile print glides across an ivory satin ground with a soft sheen, reversing to a solid dusty mauve.' },
];

// ─── 源图清单（排序：1.png → "1 (k)" 数字序 → 2.png → uuid 字母序） ───────────
function listSrc(g) {
  const files = fs.readdirSync(g.srcDir).filter((f) => /\.png$/i.test(f));
  if (g.filePrefix) {
    const re = new RegExp(`^${g.filePrefix} \\((\\d+)\\)\\.png$`, 'i');
    const sel = files.filter((f) => re.test(f));
    sel.sort((a, b) => Number(a.match(re)[1]) - Number(b.match(re)[1]));
    return sel;
  }
  const rank = (f) => {
    if (/^1\.png$/i.test(f)) return 0;
    const m = f.match(/^1 \((\d+)\)\.png$/i);
    if (m) return 10 + Number(m[1]);
    if (/^2\.png$/i.test(f)) return 50;
    return 100;
  };
  return files.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

// ─── 产品展开（组 × 尺寸） ──────────────────────────────────────────────────
const products = [];
for (const g of GROUPS) {
  const srcFiles = listSrc(g);
  if (!srcFiles.length) { console.error(`缺源图: ${g.srcDir}`); process.exit(1); }
  for (const s of SIZES) {
    const asin = `MK-${g.id}-${g.code}-${s.key.toUpperCase()}`;
    const fabricPart = g.kind === 'solid' ? `${g.fabricTitle} Solid` : `${g.fabricTitle} ${g.pattern || g.color} Print`;
    const title = `Makimoo ${s.name} Bedding Set 4 Piece ${fabricPart} Duvet Cover Fitted Sheet 2 Pillowcases ${s.duvet} (${g.color})`;
    const handle = `makimoo-${s.key}-bedding-set-4-piece-${g.fabricSeg}-${g.colorSlug}-${s.key}-mk-${g.id.toLowerCase()}-${g.code.toLowerCase()}-${s.key}`;
    const bullets =
      `${g.desc}\n\n` +
      `Complete ${s.name} 4-piece set: duvet cover (${s.duvet}), fitted sheet (${s.sheet}), and 2 pillowcases (${s.pc}).\n\n` +
      `Machine washable and softens with every wash.`;
    products.push({
      group: g, size: s, asin, asinLower: asin.toLowerCase(), title, handle, bullets,
      shortTitle: `${g.fabricTitle} Bedding Set, 4 Piece, ${g.color}, ${s.name}`,
      sku: asin.toLowerCase(),
      srcFiles,
      images: srcFiles.map((_, i) => `/images/products/${asin}/${i + 1}.webp`),
      whiteBg: srcFiles.map(() => false),
      imageMeta: [], // 转换后填充 {url,width,height}
    });
  }
}

// ─── 9. 图片转换（先跑，数据文件需要真实宽高） ──────────────────────────────
async function convertImages() {
  const sharp = require('sharp');
  // 并发池
  async function pool(items, n, fn) {
    let i = 0;
    await Promise.all(
      Array.from({ length: n }, async () => {
        while (i < items.length) await fn(items[i++]);
      })
    );
  }
  const jobs = [];
  for (const p of products) {
    const dir = path.join(ROOT, 'public/images/products', p.asin);
    fs.mkdirSync(dir, { recursive: true });
    const first = path.join(p.group.srcDir, p.srcFiles[0]);
    jobs.push({ p, dir, kind: 'main', src: first, name: '1-3x4.webp', w: 1200, h: 1600, cover: true });
    jobs.push({ p, dir, kind: 'main', src: first, name: '0-main-3x4.webp', w: 1200, h: 1600, cover: true });
    jobs.push({ p, dir, kind: 'main', src: first, name: '1.webp', w: 1200, h: 1200, cover: true });
    for (let i = 1; i < p.srcFiles.length; i++) {
      jobs.push({ p, dir, kind: 'rest', src: path.join(p.group.srcDir, p.srcFiles[i]), name: `${i + 1}.webp` });
    }
  }
  let done = 0, skipped = 0;
  await pool(jobs, 6, async (j) => {
    const out = path.join(j.dir, j.name);
    if (!fs.existsSync(out)) {
      const tmp = out + '.tmp-' + process.pid + '-' + Math.random().toString(36).slice(2, 8);
      if (j.cover) {
        await sharp(j.src).resize(j.w, j.h, { fit: 'cover', position: 'centre' }).webp({ quality: 82 }).toFile(tmp);
      } else {
        await sharp(j.src).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(tmp);
      }
      fs.renameSync(tmp, out);
      done++;
    } else skipped++;
    // 收集 images 列表（1..N.webp）真实宽高
    if (!j.name.startsWith('0-') && !j.name.endsWith('-3x4.webp')) {
      const meta = await sharp(out).metadata();
      j.p.imageMeta.push({ name: j.name, width: meta.width, height: meta.height });
    }
  });
  for (const p of products) {
    p.imageMeta.sort((a, b) => parseInt(a.name) - parseInt(b.name));
  }
  console.log(`images: +${done} webp（跳过已存在 ${skipped}），共 ${jobs.length} 任务`);
}

// ─── 数据文件写入 ────────────────────────────────────────────────────────────
function writeDataFiles() {
  // 1. products-materials.ts
  {
    const file = path.join(ROOT, 'src/data/products-materials.ts');
    let s = fs.readFileSync(file, 'utf8');
    const entries = [];
    for (const p of products) {
      if (s.includes(`"asin": "${p.asin}"`)) continue;
      const descParas = p.bullets.split('\n\n');
      const entry = {
        id: `makimoo-${p.asin}`,
        asin: p.asin,
        title: p.title,
        handle: p.handle,
        description: descParas.join(' '),
        descriptionHtml: descParas.map((x) => `<p>${x}</p>`).join(''),
        productType: 'Bedding',
        tags: ['Bedding'],
        availableForSale: false,
        featuredImage: `/images/products/${p.asin}/0-main-3x4.webp`,
        images: p.imageMeta.map((m) => ({
          url: `/images/products/${p.asin}/${m.name}`,
          altText: p.title,
          width: m.width,
          height: m.height,
        })),
        priceRange: { minVariantPrice: { amount: '0.00', currencyCode: 'USD' } },
        variants: [
          {
            id: `variant-${p.asin}`,
            title: 'Default Title',
            price: { amount: '0.00', currencyCode: 'USD' },
            availableForSale: false,
            selectedOptions: [],
          },
        ],
        amazonUrl: '',
      };
      entries.push('  ' + JSON.stringify(entry, null, 2).replace(/\n/g, '\n  '));
    }
    if (entries.length) {
      const idx = s.lastIndexOf('];');
      if (idx < 0) { console.error('products-materials.ts anchor not found'); process.exit(1); }
      let head = s.slice(0, idx);
      if (/}\s*$/.test(head)) head = head.replace(/}(\s*)$/, '},$1');
      s = head + entries.join(',\n') + ',\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`products-materials.ts: +${entries.length} entries`);
  }

  // 2. materials-map.ts（锚 = 第一个 \n};，即 MATERIALS_MAP 末尾）
  {
    const file = path.join(ROOT, 'src/data/materials-map.ts');
    let s = fs.readFileSync(file, 'utf8');
    const lines = [];
    for (const p of products) {
      if (s.includes(`"${p.asinLower}":`)) continue;
      const entry = { title: p.title, bullets: p.bullets, sku: p.sku, images: p.images, whiteBg: p.whiteBg };
      lines.push(`  "${p.asinLower}": ${JSON.stringify(entry)},`);
    }
    if (lines.length) {
      const idx = s.indexOf('\n};');
      if (idx < 0) { console.error('materials-map.ts anchor not found'); process.exit(1); }
      s = s.slice(0, idx) + '\n' + lines.join('\n') + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`materials-map.ts: +${lines.length} entries`);
  }

  // 3. variant-groups.ts（锚 = '];\r\n\r\nconst groupsByAsin'，插到数组末尾、planned 块之后）
  {
    const file = path.join(ROOT, 'src/data/variant-groups.ts');
    let s = fs.readFileSync(file, 'utf8');
    const anchor = '];\r\n\r\nconst groupsByAsin';
    const idx = s.indexOf(anchor);
    if (idx < 0) { console.error('variant-groups.ts anchor not found'); process.exit(1); }
    const blocks = [];
    for (const g of GROUPS) {
      if (s.includes(`id: '${g.id}'`)) continue;
      const members = SIZES.map((sz) => {
        const p = products.find((x) => x.group === g && x.size === sz);
        return `    { asin: '${p.asin}', handle: '${p.handle}', color: '${g.color}', size: '${sz.cm}' },`;
      }).join('\r\n');
      blocks.push(
        `  {\r\n    id: '${g.id}',\r\n    optionName: 'Size',\r\n` +
        `    // 2026-12-03：${g.color} 四件套（单色 × Queen/King，G 盘新图源，Coming Soon）\r\n` +
        `    members: [\r\n${members}\r\n    ],\r\n  },\r\n`
      );
    }
    if (blocks.length) {
      // slice(0, idx) 以 '<<<\r' 结尾，补 '\n' 成 CRLF 后接新块
      s = s.slice(0, idx) + '\n' + blocks.join('') + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`variant-groups.ts: +${blocks.length} groups`);
  }

  // 4. new-product-handles.ts
  {
    const file = path.join(ROOT, 'src/data/new-product-handles.ts');
    let s = fs.readFileSync(file, 'utf8');
    const lines = [];
    for (const p of products) {
      if (s.includes(`'${p.handle}'`)) continue;
      lines.push(`  '${p.handle}',`);
    }
    if (lines.length) {
      const idx = s.indexOf('\n]);');
      if (idx < 0) { console.error('new-product-handles.ts anchor not found'); process.exit(1); }
      s = s.slice(0, idx) + '  // 2026-12-03：17 组新品（棉质感 6 + 泡泡纱 3 + TOILE 换色 2 + 花色 6，各 Queen/King，Coming Soon）\n' + lines.join('\n') + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`new-product-handles.ts: +${lines.length} handles`);
  }

  // 5. specs-overrides.ts
  {
    const file = path.join(ROOT, 'src/data/specs-overrides.ts');
    let s = fs.readFileSync(file, 'utf8');
    const lines = [];
    for (const p of products) {
      if (s.includes(`"${p.asinLower}":`)) continue;
      lines.push(`  "${p.asinLower}": { material: "${p.group.material}", dimensionsCm: [${p.size.dims.join(', ')}] },`);
    }
    if (lines.length) {
      const idx = s.lastIndexOf('};');
      if (idx < 0) { console.error('specs-overrides.ts anchor not found'); process.exit(1); }
      s = s.slice(0, idx) + '  // 2026-12-03：17 组新品（G 盘新图源）\n' + lines.join('\n') + '\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`specs-overrides.ts: +${lines.length} entries`);
  }

  // 6. short-titles.ts
  {
    const file = path.join(ROOT, 'src/data/short-titles.ts');
    let s = fs.readFileSync(file, 'utf8');
    const lines = [];
    for (const p of products) {
      if (s.includes(`"${p.asinLower}":`)) continue;
      lines.push(`  "${p.asinLower}": ${JSON.stringify(p.shortTitle)},`);
    }
    if (lines.length) {
      const idx = s.lastIndexOf('};');
      if (idx < 0) { console.error('short-titles.ts anchor not found'); process.exit(1); }
      s = s.slice(0, idx) + '  // 2026-12-03：17 组新品（G 盘新图源）\n' + lines.join('\n') + '\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`short-titles.ts: +${lines.length} entries`);
  }

  // 7. image-aspect-overrides.ts（lastIndexOf('};') = IMAGE_ASPECT_OVERRIDES 末尾，CARD_SQUARE 以 ']);' 收尾）
  {
    const file = path.join(ROOT, 'src/data/image-aspect-overrides.ts');
    let s = fs.readFileSync(file, 'utf8');
    const lines = [];
    for (const p of products) {
      if (s.includes(`'${p.asinLower}':`)) continue;
      lines.push(`  '${p.asinLower}': '3/4',`);
    }
    if (lines.length) {
      const idx = s.lastIndexOf('};');
      if (idx < 0) { console.error('image-aspect-overrides.ts anchor not found'); process.exit(1); }
      s = s.slice(0, idx) + '  // 2026-12-03：17 组新品（3:4 PDP 图集容器）\n' + lines.join('\n') + '\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`image-aspect-overrides.ts: +${lines.length} entries`);
  }

  // 8. pdp-main-34-asins.ts（lastIndexOf(']);') = PDP_MAIN_34_ASINS 末尾）
  {
    const file = path.join(ROOT, 'src/data/pdp-main-34-asins.ts');
    let s = fs.readFileSync(file, 'utf8');
    const lines = [];
    for (const p of products) {
      if (s.includes(`'${p.asinLower}'`)) continue;
      lines.push(`  '${p.asinLower}',`);
    }
    if (lines.length) {
      const idx = s.lastIndexOf(']);');
      if (idx < 0) { console.error('pdp-main-34-asins.ts anchor not found'); process.exit(1); }
      s = s.slice(0, idx) + '  // 2026-12-03：17 组新品（各 Queen/King，PDP 主图 1-3x4.webp）\n' + lines.join('\n') + '\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`pdp-main-34-asins.ts: +${lines.length} entries`);
  }

  // 10. bedding-families.ts：classifySet 前缀 + COLOR_LABELS（组 id → 展示名）
  {
    const file = path.join(ROOT, 'src/data/bedding-families.ts');
    let s = fs.readFileSync(file, 'utf8');
    let changed = false;
    // COLOR_LABELS：插到 CHERRY4 条目后、map 收尾前
    if (!s.includes("CMILK4: '")) {
      const labelLines = GROUPS.map((g) => `  ${g.id}: '${g.color}',`).join('\n');
      const anchor = "  // 2026-11-27：Cherry Cream 樱桃印花四件套（mk-cherry4 前缀，family key 第二段；合并命名）\n  CHERRY4: 'Cherry Cream',\n};";
      if (!s.includes(anchor)) { console.error('bedding-families.ts COLOR_LABELS anchor not found'); process.exit(1); }
      s = s.replace(anchor, anchor.slice(0, -2) + '  // 2026-12-03：17 组新品（mk- 前缀，family key 第二段 = 组 id；色码不与 PERCALE 既有 asin 前缀冲突）\n' + labelLines + '\n};');
      changed = true;
    }
    // classifySet：插到 mk-cherry4- 行后
    if (!s.includes("a.startsWith('mk-cmilk4-')")) {
      const anchor2 = "  if (a.startsWith('mk-cherry4-')) return 'four'; // 2026-11-27：Cherry Bloom\n";
      if (!s.includes(anchor2)) { console.error('bedding-families.ts classifySet anchor not found'); process.exit(1); }
      const prefixLines =
        '  // 2026-12-03 用户定：17 组新品四件套（各 Queen/King），归 four\n' +
        GROUPS.map((g) => `  if (a.startsWith('mk-${g.id.toLowerCase()}-')) return 'four'; // ${g.color}`).join('\n') + '\n';
      s = s.replace(anchor2, anchor2 + prefixLines);
      changed = true;
    }
    if (changed) fs.writeFileSync(file, s, 'utf8');
    console.log(`bedding-families.ts: ${changed ? '已更新（classifySet 前缀 + COLOR_LABELS）' : '已存在，跳过'}`);
  }
}

// ─── 验证 ───────────────────────────────────────────────────────────────────
async function verify() {
  const sharp = require('sharp');
  const ts = require('typescript');
  const errors = [];

  // a. 每个 asin：目录 webp 数 = images 长度 + 2（1-3x4 / 0-main-3x4 派生图）；三张主图尺寸正确
  const pmTxt = fs.readFileSync(path.join(ROOT, 'src/data/products-materials.ts'), 'utf8');
  const mmTxt = fs.readFileSync(path.join(ROOT, 'src/data/materials-map.ts'), 'utf8');
  for (const p of products) {
    const dir = path.join(ROOT, 'public/images/products', p.asin);
    const webps = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.webp')) : [];
    if (webps.length !== p.images.length + 2) errors.push(`${p.asin}: dir webp ${webps.length} != images ${p.images.length} + 2`);
    const check = async (name, w, h) => {
      const f = path.join(dir, name);
      if (!fs.existsSync(f)) { errors.push(`${p.asin}: 缺 ${name}`); return; }
      const m = await sharp(f).metadata();
      if (m.width !== w || m.height !== h) errors.push(`${p.asin}: ${name} ${m.width}x${m.height} != ${w}x${h}`);
    };
    await check('1.webp', 1200, 1200);
    await check('1-3x4.webp', 1200, 1600);
    await check('0-main-3x4.webp', 1200, 1600);
    // materials-map 与 products-materials 的 images 长度一致（按 url 出现次数统计）
    const sec = pmTxt.slice(pmTxt.indexOf(`"asin": "${p.asin}"`));
    const urlCount = (sec.slice(0, sec.indexOf('"priceRange"')).match(/"url":/g) || []).length;
    if (urlCount !== p.images.length) errors.push(`${p.asin}: products-materials images ${urlCount} != ${p.images.length}`);
    const needle = `"${p.asinLower}":`;
    const lineStart = mmTxt.indexOf(needle);
    const lineEnd = mmTxt.indexOf('\n', lineStart);
    const mmCount = (mmTxt.slice(lineStart, lineEnd).match(new RegExp(`/images/products/${p.asin}/\\d+\\.webp`, 'g')) || []).length;
    if (mmCount !== p.images.length) errors.push(`${p.asin}: materials-map images ${mmCount} != ${p.images.length}`);
  }

  // b. TS shim：typescript transpile 所有改过的数据文件（语法编译通过）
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

  // c. variant-groups 新组成员 asin 在 products-materials.ts 有对应条目
  const pm = fs.readFileSync(path.join(ROOT, 'src/data/products-materials.ts'), 'utf8');
  const vg = fs.readFileSync(path.join(ROOT, 'src/data/variant-groups.ts'), 'utf8');
  for (const p of products) {
    if (!pm.includes(`"asin": "${p.asin}"`)) errors.push(`${p.asin}: products-materials 缺条目`);
    if (!vg.includes(`asin: '${p.asin}'`)) errors.push(`${p.asin}: variant-groups 缺成员`);
  }

  // d. handle 全局唯一（products-materials.ts 内无重复）
  const handles = [...pm.matchAll(/"handle": "([^"]+)"/g)].map((m) => m[1]);
  const dup = handles.filter((h, i) => handles.indexOf(h) !== i);
  if (dup.length) errors.push(`重复 handle: ${[...new Set(dup)].join(', ')}`);
  for (const p of products) {
    if (handles.filter((h) => h === p.handle).length !== 1) errors.push(`${p.handle}: 出现次数 != 1`);
  }
  console.log(`handles: 共 ${handles.length} 条，34 条新 handle 均唯一`);

  // e. bedding-families：classifySet 前缀 + COLOR_LABELS 覆盖
  const bf = fs.readFileSync(path.join(ROOT, 'src/data/bedding-families.ts'), 'utf8');
  for (const g of GROUPS) {
    if (!bf.includes(`a.startsWith('mk-${g.id.toLowerCase()}-')`)) errors.push(`classifySet 缺 mk-${g.id.toLowerCase()}- 前缀`);
    if (!bf.includes(`${g.id}: '${g.color}'`)) errors.push(`COLOR_LABELS 缺 ${g.id}`);
  }

  if (errors.length) {
    console.error('验证失败:\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log(`验证通过：34 SKU（17 组 × Queen/King），图数 ${products.reduce((n, p) => n + p.images.length, 0)} + 派生 3:4 图 68`);
}

(async () => {
  await convertImages();
  writeDataFiles();
  await verify();
  console.log('全部完成（幂等：重跑无副作用）');
})().catch((e) => { console.error('失败:', e); process.exit(1); });
