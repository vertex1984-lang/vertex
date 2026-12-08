/**
 * add-buliaotu2-newproducts.js — G:\布料图2 批次 18 组全新床品四件套接入（2026-12-06，幂等，可重复运行）
 * 每组 Queen + King 两个 asin，共 36 SKU；Coming Soon 模式（availableForSale:false，price "0.00"）。
 *
 * 组清单（asin = MK-<GROUP>-<COLORCODE>-<SIZE>，源图 G:/布料图2/<文件夹>，每组 9 图）：
 *  A. Cotton Feel 纯色 5 组（用户定：编号1 = cotton feel，布料 polyester；
 *     specs material 'Washed Cotton-Like' 与 CHAMP4/12-03 A组同口径，展示 Cotton Feel，标题不写实际材质）
 *    1. MK-MIDGY4-MIDGY   Mid Grey（1中灰长绒棉）
 *    2. MK-KHAKI4-KHAKI   Khaki（1卡其长绒棉）
 *    3. MK-LILAC4-SLILAC  Soft Lilac（1柔紫长绒棉；LILAC 裸码与 bedset4-lilac 前缀撞车，改 SLILAC）
 *    4. MK-LGREEN4-LGREEN Light Green（1浅绿长绒棉）
 *    5. MK-BLUSHP4-BLUSHP Blush Pink（1粉卡其长绒棉）
 *  B. 100% Cotton 格纹 3 组（用户定：编号2 = 纯棉，新面料分类；kind 'check'，AB 面 = 格纹面 + 纯色 reverse）
 *    6. MK-PINGH4-PINGH     Pink Gingham（2浅粉细格纹，reverse 纯色灰粉）
 *    7. MK-CPLAID4-CPLAID   Camel Plaid（2驼棕白大格纹，reverse 纯色暖灰）
 *    8. MK-YNPLAID4-YNPLAID Yellow Navy Plaid（2黄白藏青大格纹，reverse 纯色米白）
 *  C. Cotton Feel Jacquard 提花 10 组（用户定：编号4 = cotton feel，布料 polyester；
 *     同色系条纹提花，specs material 同 A 组）
 *    9. MK-JGREY4-JGREY   Mid Grey（4中灰提花）
 *   10. MK-JOLIV4-JOLIV   Olive Gold（4橄榄金绿提花）
 *   11. MK-JGRN4-JGRN     Light Green（4浅绿提花）
 *   12. MK-JYEL4-JYEL     Pale Yellow（4浅黄提花）
 *   13. MK-JVIO4-JVIO     Violet（4灰紫提花）
 *   14. MK-JROSE4-JROSE   Rose Red（4玫红提花）
 *   15. MK-JPINK4-JPINK   Pink（4粉色提花）
 *   16. MK-JBLUG4-JBLUG   Blue Grey（4蓝灰提花）
 *   17. MK-JAPRI4-JAPRI   Apricot（4雀橙提花）
 *   18. MK-JCAMEL4-JCAMEL Camel（4驼色提花）
 *
 * 写入文件（只追加，不覆盖既有改动）：
 *   products-materials.ts、materials-map.ts、variant-groups.ts（18 个新组，optionName 'Size'）、
 *   new-product-handles.ts、specs-overrides.ts、short-titles.ts、image-aspect-overrides.ts（3/4）、
 *   pdp-main-34-asins.ts、bedding-families.ts（classifySet 前缀 + COLOR_LABELS）。
 *   另：生成 100% Cotton 面料特写图 public/images/fabric-guide/fabric-cotton.webp
 *   （裁自 2驼棕白大格纹/1.png 被套格纹区域，1200x900，供 bedding-fabrics.ts 注册条目用——
 *    注册条目与 build-sitemap.js 面料清单为手工编辑，不在本脚本内）。
 * 图片：每组源图第一张（均为俯拍整床图）→ 1.webp（1200x1200 cover）+ 1-3x4.webp（1200x1600 cover）
 *   + 0-main-3x4.webp（featuredImage）；其余图 ≤1600px 保比例不裁切，编号 2..N.webp。
 *   Queen/King 两个 asin 目录各生成一份同内容图集（同 12-03 批次惯例）。源图均为 3:4 竖图，主图近零裁切。
 * 不跑 generate-tags / build-sitemap / build-weights / build；不动 shopify-map.ts、product-weights.ts。
 * 用法: node scripts/add-buliaotu2-newproducts.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const SIZES = [
  { key: 'queen', name: 'Queen', duvet: '88 x 88 in', sheet: '60 x 80 in', pc: '20 x 30 in', cm: '220 x 220 cm', dims: [220, 220] },
  { key: 'king', name: 'King', duvet: '104 x 90 in', sheet: '78 x 80 in', pc: '20 x 36 in', cm: '260 x 220 cm', dims: [260, 220] },
];

// kind: 'solid' → title 带 Solid；'check' → title 带 pattern；'jacquard' → title 带 Jacquard（同色系提花，不带 Solid）
const CF = { fabricSeg: 'cotton-feel', fabricTitle: 'Cotton Feel', shortFabric: 'Cotton Feel', material: 'Washed Cotton-Like' };
const CT = { fabricSeg: 'cotton', fabricTitle: '100% Cotton', shortFabric: '100% Cotton', material: '100% Cotton' };
const CJ = { fabricSeg: 'cotton-feel-jacquard', fabricTitle: 'Cotton Feel', shortFabric: 'Cotton Feel Jacquard', material: 'Washed Cotton-Like' };

const GROUPS = [
  // ── A. Cotton Feel 纯色（编号1） ──
  { id: 'MIDGY4', code: 'MIDGY', color: 'Mid Grey', kind: 'solid', ...CF, colorSlug: 'mid-grey', srcDir: 'G:/布料图2/1中灰长绒棉',
    desc: 'A solid mid grey in a soft cotton-feel weave—calm and versatile, it grounds any bedroom palette with ease.' },
  { id: 'KHAKI4', code: 'KHAKI', color: 'Khaki', kind: 'solid', ...CF, colorSlug: 'khaki', srcDir: 'G:/布料图2/1卡其长绒棉',
    desc: 'A solid warm khaki in a soft cotton-feel weave—an easy neutral that layers naturally with wood tones and whites.' },
  { id: 'LILAC4', code: 'SLILAC', color: 'Soft Lilac', kind: 'solid', ...CF, colorSlug: 'soft-lilac', srcDir: 'G:/布料图2/1柔紫长绒棉',
    desc: 'A solid soft lilac in a soft cotton-feel weave—a hazy blue-violet that reads calm, cool and restful.' },
  { id: 'LGREEN4', code: 'LGREEN', color: 'Light Green', kind: 'solid', ...CF, colorSlug: 'light-green', srcDir: 'G:/布料图2/1浅绿长绒棉',
    desc: 'A solid light celadon green in a soft cotton-feel weave—pale and airy, it brings a quiet freshness to the room.' },
  { id: 'BLUSHP4', code: 'BLUSHP', color: 'Blush Pink', kind: 'solid', ...CF, colorSlug: 'blush-pink', srcDir: 'G:/布料图2/1粉卡其长绒棉',
    desc: 'A solid blush pink in a soft cotton-feel weave—gentle and warm, it softens any bedroom palette.' },
  // ── B. 100% Cotton 格纹（编号2，新面料分类） ──
  { id: 'PINGH4', code: 'PINGH', color: 'Pink Gingham', kind: 'check', pattern: 'Gingham Check', ...CT, colorSlug: 'pink-gingham', srcDir: 'G:/布料图2/2浅粉细格纹',
    desc: 'A pink-and-white gingham check woven in soft 100% cotton, reversing to a solid dusty pink—fresh, classic, and easy to layer.' },
  { id: 'CPLAID4', code: 'CPLAID', color: 'Camel Plaid', kind: 'check', pattern: 'Plaid Check', ...CT, colorSlug: 'camel-plaid', srcDir: 'G:/布料图2/2驼棕白大格纹',
    desc: 'A camel-brown and ivory large plaid woven in soft 100% cotton, reversing to a solid warm grey—timeless checks with a cozy, tailored feel.' },
  { id: 'YNPLAID4', code: 'YNPLAID', color: 'Yellow Navy Plaid', kind: 'check', pattern: 'Plaid Check', ...CT, colorSlug: 'yellow-navy-plaid', srcDir: 'G:/布料图2/2黄白藏青大格纹',
    desc: 'A yellow, ivory and navy large plaid woven in soft 100% cotton, reversing to a solid ivory—crisp checks with a bright, collegiate note.' },
  // ── C. Cotton Feel Jacquard 提花（编号4） ──
  { id: 'JGREY4', code: 'JGREY', color: 'Mid Grey', kind: 'jacquard', ...CJ, colorSlug: 'mid-grey', srcDir: 'G:/布料图2/4中灰提花',
    desc: 'Tone-on-tone striped jacquard in a mid grey cotton-feel weave—subtle woven depth that stays calm and versatile.' },
  { id: 'JOLIV4', code: 'JOLIV', color: 'Olive Gold', kind: 'jacquard', ...CJ, colorSlug: 'olive-gold', srcDir: 'G:/布料图2/4橄榄金绿提花',
    desc: 'Tone-on-tone striped jacquard in an olive gold cotton-feel weave—an earthy green with a quiet, woven richness.' },
  { id: 'JGRN4', code: 'JGRN', color: 'Light Green', kind: 'jacquard', ...CJ, colorSlug: 'light-green', srcDir: 'G:/布料图2/4浅绿提花',
    desc: 'Tone-on-tone striped jacquard in a pale celadon cotton-feel weave—fresh and airy, with texture you notice up close.' },
  { id: 'JYEL4', code: 'JYEL', color: 'Pale Yellow', kind: 'jacquard', ...CJ, colorSlug: 'pale-yellow', srcDir: 'G:/布料图2/4浅黄提花',
    desc: 'Tone-on-tone striped jacquard in a pale yellow cotton-feel weave—a soft wash of morning light for the bed.' },
  { id: 'JVIO4', code: 'JVIO', color: 'Violet', kind: 'jacquard', ...CJ, colorSlug: 'violet', srcDir: 'G:/布料图2/4灰紫提花',
    desc: 'Tone-on-tone striped jacquard in a rich violet cotton-feel weave—bold yet restful, with a subtle woven sheen.' },
  { id: 'JROSE4', code: 'JROSE', color: 'Rose Red', kind: 'jacquard', ...CJ, colorSlug: 'rose-red', srcDir: 'G:/布料图2/4玫红提花',
    desc: 'Tone-on-tone striped jacquard in a deep rose cotton-feel weave—warm and enveloping, with quiet woven texture.' },
  { id: 'JPINK4', code: 'JPINK', color: 'Pink', kind: 'jacquard', ...CJ, colorSlug: 'pink', srcDir: 'G:/布料图2/4粉色提花',
    desc: 'Tone-on-tone striped jacquard in a soft pink cotton-feel weave—gentle and luminous, with delicate woven depth.' },
  { id: 'JBLUG4', code: 'JBLUG', color: 'Blue Grey', kind: 'jacquard', ...CJ, colorSlug: 'blue-grey', srcDir: 'G:/布料图2/4蓝灰提花',
    desc: 'Tone-on-tone striped jacquard in a deep blue grey cotton-feel weave—moody and grounded, with a subtle woven sheen.' },
  { id: 'JAPRI4', code: 'JAPRI', color: 'Apricot', kind: 'jacquard', ...CJ, colorSlug: 'apricot', srcDir: 'G:/布料图2/4雀橙提花',
    desc: 'Tone-on-tone striped jacquard in a muted apricot cotton-feel weave—warm clay tones with a soft, lived-in feel.' },
  { id: 'JCAMEL4', code: 'JCAMEL', color: 'Camel', kind: 'jacquard', ...CJ, colorSlug: 'camel', srcDir: 'G:/布料图2/4驼色提花',
    desc: 'Tone-on-tone striped jacquard in a light camel cotton-feel weave—a creamy neutral with quiet woven depth.' },
];

// ─── 源图清单（排序：1.png → "1 (k)" 数字序 → 2.png → uuid 字母序） ───────────
function listSrc(g) {
  const files = fs.readdirSync(g.srcDir).filter((f) => /\.png$/i.test(f));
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
    const fabricPart =
      g.kind === 'solid' ? `${g.fabricTitle} Solid` :
      g.kind === 'check' ? `${g.fabricTitle} ${g.pattern}` :
      `${g.fabricTitle} Jacquard`;
    const title = `Makimoo ${s.name} Bedding Set 4 Piece ${fabricPart} Duvet Cover Fitted Sheet 2 Pillowcases ${s.duvet} (${g.color})`;
    const handle = `makimoo-${s.key}-bedding-set-4-piece-${g.fabricSeg}-${g.colorSlug}-${s.key}-mk-${g.id.toLowerCase()}-${g.code.toLowerCase()}-${s.key}`;
    const bullets =
      `${g.desc}\n\n` +
      `Complete ${s.name} 4-piece set: duvet cover (${s.duvet}), fitted sheet (${s.sheet}), and 2 pillowcases (${s.pc}).\n\n` +
      `Machine washable and softens with every wash.`;
    products.push({
      group: g, size: s, asin, asinLower: asin.toLowerCase(), title, handle, bullets,
      shortTitle: `${g.shortFabric} Bedding Set, 4 Piece, ${g.color}, ${s.name}`,
      sku: asin.toLowerCase(),
      srcFiles,
      images: srcFiles.map((_, i) => `/images/products/${asin}/${i + 1}.webp`),
      whiteBg: srcFiles.map(() => false),
      imageMeta: [], // 转换后填充 {name,width,height}
    });
  }
}

// ─── 图片转换（先跑，数据文件需要真实宽高） ──────────────────────────────
async function convertImages() {
  const sharp = require('sharp');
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
    if (!j.name.startsWith('0-') && !j.name.endsWith('-3x4.webp')) {
      const meta = await sharp(out).metadata();
      j.p.imageMeta.push({ name: j.name, width: meta.width, height: meta.height });
    }
  });
  for (const p of products) {
    p.imageMeta.sort((a, b) => parseInt(a.name) - parseInt(b.name));
  }
  console.log(`images: +${done} webp（跳过已存在 ${skipped}），共 ${jobs.length} 任务`);

  // 100% Cotton 面料特写图（2驼棕白大格纹/1.png 被套格纹区域裁 4:3，同 cotton-blend 主图裁切先例）
  const heroOut = path.join(ROOT, 'public/images/fabric-guide/fabric-cotton.webp');
  if (!fs.existsSync(heroOut)) {
    await sharp('G:/布料图2/2驼棕白大格纹/1.png')
      .extract({ left: 250, top: 780, width: 640, height: 480 })
      .resize(1200, 900)
      .webp({ quality: 82 })
      .toFile(heroOut);
    console.log('fabric-cotton.webp: 已生成（1200x900）');
  } else console.log('fabric-cotton.webp: 已存在，跳过');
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

  // 3. variant-groups.ts（锚 = '];\r\n\r\nconst groupsByAsin'，插到数组末尾）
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
        `    // 2026-12-06：${g.color} 四件套（单色 × Queen/King，G:\\布料图2 源，Coming Soon）\r\n` +
        `    members: [\r\n${members}\r\n    ],\r\n  },\r\n`
      );
    }
    if (blocks.length) {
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
      s = s.slice(0, idx) + '  // 2026-12-06：布料图2 批次 18 组新品（Cotton Feel 纯色 5 + 100% Cotton 格纹 3 + Cotton Feel Jacquard 提花 10，各 Queen/King，Coming Soon）\n' + lines.join('\n') + s.slice(idx);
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
      s = s.slice(0, idx) + '  // 2026-12-06：布料图2 批次 18 组新品（A/C 组 cotton feel=polyester 同 CHAMP4 口径；B 组纯棉 100% Cotton）\n' + lines.join('\n') + '\n' + s.slice(idx);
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
      s = s.slice(0, idx) + '  // 2026-12-06：布料图2 批次 18 组新品\n' + lines.join('\n') + '\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`short-titles.ts: +${lines.length} entries`);
  }

  // 7. image-aspect-overrides.ts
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
      s = s.slice(0, idx) + '  // 2026-12-06：布料图2 批次 18 组新品（3:4 PDP 图集容器）\n' + lines.join('\n') + '\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`image-aspect-overrides.ts: +${lines.length} entries`);
  }

  // 8. pdp-main-34-asins.ts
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
      s = s.slice(0, idx) + '  // 2026-12-06：布料图2 批次 18 组新品（各 Queen/King，PDP 主图 1-3x4.webp）\n' + lines.join('\n') + '\n' + s.slice(idx);
      fs.writeFileSync(file, s, 'utf8');
    }
    console.log(`pdp-main-34-asins.ts: +${lines.length} entries`);
  }

  // 9. bedding-families.ts：classifySet 前缀 + COLOR_LABELS（组 id → 展示名）
  {
    const file = path.join(ROOT, 'src/data/bedding-families.ts');
    let s = fs.readFileSync(file, 'utf8');
    let changed = false;
    if (!s.includes("MIDGY4: '")) {
      const labelLines = GROUPS.map((g) => `  ${g.id}: '${g.color}',`).join('\n');
      const anchor = "  SATFL4: 'Satin Floral',\n};";
      if (!s.includes(anchor)) { console.error('bedding-families.ts COLOR_LABELS anchor not found'); process.exit(1); }
      s = s.replace(anchor, "  SATFL4: 'Satin Floral',\n" + '  // 2026-12-06：布料图2 批次 18 组新品（mk- 前缀，family key 第二段 = 组 id；LILAC 裸码撞 bedset4-lilac，改 SLILAC）\n' + labelLines + '\n};');
      changed = true;
    }
    if (!s.includes("a.startsWith('mk-midgy4-')")) {
      const anchor2 = "  if (a.startsWith('mk-satfl4-')) return 'four'; // Satin Floral\n";
      if (!s.includes(anchor2)) { console.error('bedding-families.ts classifySet anchor not found'); process.exit(1); }
      const prefixLines =
        '  // 2026-12-06 用户定：布料图2 批次 18 组新品四件套（各 Queen/King），归 four\n' +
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
    const sec = pmTxt.slice(pmTxt.indexOf(`"asin": "${p.asin}"`));
    const urlCount = (sec.slice(0, sec.indexOf('"priceRange"')).match(/"url":/g) || []).length;
    if (urlCount !== p.images.length) errors.push(`${p.asin}: products-materials images ${urlCount} != ${p.images.length}`);
    const needle = `"${p.asinLower}":`;
    const lineStart = mmTxt.indexOf(needle);
    const lineEnd = mmTxt.indexOf('\n', lineStart);
    const mmCount = (mmTxt.slice(lineStart, lineEnd).match(new RegExp(`/images/products/${p.asin}/\\d+\\.webp`, 'g')) || []).length;
    if (mmCount !== p.images.length) errors.push(`${p.asin}: materials-map images ${mmCount} != ${p.images.length}`);
  }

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

  const pm = fs.readFileSync(path.join(ROOT, 'src/data/products-materials.ts'), 'utf8');
  const vg = fs.readFileSync(path.join(ROOT, 'src/data/variant-groups.ts'), 'utf8');
  for (const p of products) {
    if (!pm.includes(`"asin": "${p.asin}"`)) errors.push(`${p.asin}: products-materials 缺条目`);
    if (!vg.includes(`asin: '${p.asin}'`)) errors.push(`${p.asin}: variant-groups 缺成员`);
  }

  const handles = [...pm.matchAll(/"handle": "([^"]+)"/g)].map((m) => m[1]);
  const dup = handles.filter((h, i) => handles.indexOf(h) !== i);
  if (dup.length) errors.push(`重复 handle: ${[...new Set(dup)].join(', ')}`);
  for (const p of products) {
    if (handles.filter((h) => h === p.handle).length !== 1) errors.push(`${p.handle}: 出现次数 != 1`);
  }
  console.log(`handles: 共 ${handles.length} 条，36 条新 handle 均唯一`);

  const bf = fs.readFileSync(path.join(ROOT, 'src/data/bedding-families.ts'), 'utf8');
  for (const g of GROUPS) {
    if (!bf.includes(`a.startsWith('mk-${g.id.toLowerCase()}-')`)) errors.push(`classifySet 缺 mk-${g.id.toLowerCase()}- 前缀`);
    if (!bf.includes(`${g.id}: '${g.color}'`)) errors.push(`COLOR_LABELS 缺 ${g.id}`);
  }

  if (errors.length) {
    console.error('验证失败:\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log(`验证通过：36 SKU（18 组 × Queen/King），图数 ${products.reduce((n, p) => n + p.images.length, 0)} + 派生 3:4 图 72`);
}

(async () => {
  await convertImages();
  writeDataFiles();
  await verify();
  console.log('全部完成（幂等：重跑无副作用）');
})().catch((e) => { console.error('失败:', e); process.exit(1); });
