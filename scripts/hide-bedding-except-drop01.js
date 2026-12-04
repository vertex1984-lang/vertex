/**
 * 2026-12-03 用户指令（一次性脚本）：bedding 类目除 Drop 01 四款（各 Queen+King 共 8 个 asin）外全站隐藏。
 * 原则：只隐藏、不删除任何记录——
 *   1. 枚举 src/data/products.ts 的 BASE_PRODUCTS、src/data/products-materials.ts 的 MATERIALS_PRODUCTS、
 *      src/data/products-planned.ts 的 PLANNED_PRODUCTS（Coming Soon 规划款，在类目页以 Concept 卡展示，同属 bedding 类目可见层）、
 *      src/data/admin-products.json 的 admin 发布产品，筛出全部 productType === 'Bedding' 的 handle；
 *   2. 排除保留 8 个 asin 对应 handle，其余写入 src/data/products.ts 的 HIDDEN_HANDLES
 *      （幂等：已在清单中的不重复追加）；
 *   3. src/data/admin-preorder.json：保留 8 handle 的预售配置不动，其余 config 加 "hidden": true；
 *   4. src/data/next-drops.ts：NEXT_DROPS_WISHLIST 整体迁到 HIDDEN_NEXT_DROPS_WISHLIST（原数组留空）。
 * 恢复 = 移除这批 HIDDEN_HANDLES 条目 + 还原 next-drops/preorder 改动。
 * 运行：node scripts/hide-bedding-except-drop01.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// ── 保留的 8 个 asin（Drop 01 四款 × Queen/King）──────────────────────────────
const KEPT_ASINS = new Set(
  [
    'MK-SKROSE4-IVORY-QUEEN',
    'MK-SKROSE4-IVORY-KING',
    'MK-TOILE4-SCARLET-QUEEN',
    'MK-TOILE4-SCARLET-KING',
    'MK-CHAMP4-CREAM-QUEEN',
    'MK-CHAMP4-CREAM-KING',
    'MK-CHERRY4-BLOOM-QUEEN',
    'MK-CHERRY4-BLOOM-KING',
  ].map((s) => s.toLowerCase())
);

// 2026-12-03 用户补充：SATEEN4 四件套（贡缎 6 色，asin 前缀 sateen4-）恢复展示，
// 以 Concept 状态上线（未上 Shopify）。sheetset-sateen4- / duvetset-sateen4- 仍隐藏。
// 本脚本若重跑，下列前缀同样排除，防再次隐藏。
const KEPT_ASIN_PREFIXES = ['sateen4-'];

// ── 枚举各产品来源（JSON 风格字面量，正则按字段顺序三元组提取）──────────────
function region(file, marker, closer) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const start = src.indexOf(marker);
  if (start < 0) throw new Error(`marker not found in ${file}: ${marker}`);
  const end = src.indexOf(closer, start);
  return src.slice(start, end < 0 ? undefined : end);
}

function extract(body) {
  const asins = [...body.matchAll(/"asin":\s*"([^"]+)"/g)].map((m) => m[1]);
  const handles = [...body.matchAll(/"handle":\s*"([^"]+)"/g)].map((m) => m[1]);
  const types = [...body.matchAll(/"productType":\s*"([^"]+)"/g)].map((m) => m[1]);
  if (asins.length !== handles.length || asins.length !== types.length) {
    throw new Error(`field count mismatch: asin=${asins.length} handle=${handles.length} type=${types.length}`);
  }
  return asins.map((asin, i) => ({ asin, handle: handles[i], productType: types[i] }));
}

const base = extract(region('src/data/products.ts', 'const BASE_PRODUCTS', '\n}];'));
const mats = extract(region('src/data/products-materials.ts', 'const MATERIALS_PRODUCTS', '\n];'));
const planned = extract(region('src/data/products-planned.ts', 'const PLANNED_PRODUCTS', '\n];'));
const admin = (JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/admin-products.json'), 'utf8')).products ?? [])
  .map((p) => ({ asin: p.asin, handle: p.handle, productType: p.productType }));

const sources = [
  ['BASE_PRODUCTS (products.ts)', base],
  ['MATERIALS_PRODUCTS (products-materials.ts)', mats],
  ['PLANNED_PRODUCTS (products-planned.ts)', planned],
  ['admin-products.json', admin],
];

const all = [...base, ...mats, ...planned, ...admin];
const kept = all.filter((p) => KEPT_ASINS.has(p.asin.toLowerCase()));
if (kept.length !== 8) {
  throw new Error(`kept asin 命中数应为 8，实际 ${kept.length}: ${kept.map((p) => p.asin).join(', ')}`);
}
const keptHandles = new Set(kept.map((p) => p.handle));

let totalBedding = 0;
const toHide = [];
for (const [label, list] of sources) {
  const bedding = list.filter((p) => p.productType === 'Bedding');
  totalBedding += bedding.length;
  const hide = bedding.filter(
    (p) =>
      !KEPT_ASINS.has(p.asin.toLowerCase()) &&
      !KEPT_ASIN_PREFIXES.some((pre) => p.asin.toLowerCase().startsWith(pre))
  );
  console.log(`${label}: 共 ${list.length} 条，bedding ${bedding.length} 条，隐藏 ${hide.length} 条`);
  toHide.push(...hide.map((p) => p.handle));
}

// ── 1. 写 HIDDEN_HANDLES ────────────────────────────────────────────────────
const productsPath = path.join(ROOT, 'src/data/products.ts');
const productsSrc = fs.readFileSync(productsPath, 'utf8');
const hiddenMatch = productsSrc.match(/const HIDDEN_HANDLES = new Set\(\[([\s\S]*?)\]\)/);
if (!hiddenMatch) throw new Error('HIDDEN_HANDLES not found in products.ts');
const existing = new Set([...hiddenMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
const fresh = toHide.filter((h) => !existing.has(h));
console.log(`已在 HIDDEN_HANDLES: ${toHide.length - fresh.length} 条，新增 ${fresh.length} 条`);

const block =
  `\n  // 2026-12-03 用户指令：bedding 类目除 Drop 01 四款（各 Queen+King 共 8 个 asin：` +
  `SKROSE4-IVORY / TOILE4-SCARLET / CHAMP4-CREAM / CHERRY4-BLOOM）外全站隐藏。\n` +
  `  // 只隐藏不删除（PDP 404、列表/搜索/推荐/sitemap 同步排除，variant-groups 成员记录未动）。\n` +
  `  // 覆盖范围 = BASE_PRODUCTS + MATERIALS_PRODUCTS + PLANNED_PRODUCTS（规划 Concept 卡）+ admin-products.json 全部 bedding handle。\n` +
  `  // 恢复 = 移除本批条目（由 scripts/hide-bedding-except-drop01.js 生成）。\n` +
  fresh.map((h) => `  '${h}',`).join('\n');

const insertAt = hiddenMatch.index + hiddenMatch[0].lastIndexOf('])');
const newSrc = productsSrc.slice(0, insertAt) + block + '\n' + productsSrc.slice(insertAt);
fs.writeFileSync(productsPath, newSrc, 'utf8');
console.log('products.ts HIDDEN_HANDLES 已追加');

// ── 2. admin-preorder.json：非保留 config 加 hidden 标记 ────────────────────
const preorderPath = path.join(ROOT, 'src/data/admin-preorder.json');
const preorder = JSON.parse(fs.readFileSync(preorderPath, 'utf8'));
let preKept = 0;
let preHidden = 0;
for (const c of preorder.configs ?? []) {
  if (keptHandles.has(c.handle)) {
    preKept++;
    delete c.hidden;
  } else {
    if (!c.hidden) preHidden++;
    c.hidden = true;
  }
}
fs.writeFileSync(preorderPath, JSON.stringify(preorder, null, 2) + '\n', 'utf8');
console.log(`admin-preorder.json: 保留 ${preKept} 条配置，新标记 hidden ${preHidden} 条（共 ${(preorder.configs ?? []).length - preKept} 条隐藏）`);

// ── 3. next-drops.ts：心愿池整体迁入 HIDDEN_NEXT_DROPS_WISHLIST ──────────────
const ndPath = path.join(ROOT, 'src/data/next-drops.ts');
const ndSrc = fs.readFileSync(ndPath, 'utf8');
const wlMatch = ndSrc.match(/export const NEXT_DROPS_WISHLIST: WishItem\[\] = \[([\s\S]*?)\];/);
if (!wlMatch) throw new Error('NEXT_DROPS_WISHLIST not found in next-drops.ts');
const items = wlMatch[1].trim();
if (items) {
  const replaced =
    ndSrc.slice(0, wlMatch.index) +
    `// 2026-12-03 用户指令：bedding 除 Drop 01 四款外全隐藏，心愿池 10 条记录全部是非保留款——\n` +
    `// 只隐藏不删除：整体迁入下方 HIDDEN_NEXT_DROPS_WISHLIST（原样保留），本数组留空。\n` +
    `// 恢复 = 把 HIDDEN_NEXT_DROPS_WISHLIST 的内容搬回本数组。\n` +
    `export const NEXT_DROPS_WISHLIST: WishItem[] = [];\n\n` +
    `/** 隐藏的心愿池记录（2026-12-03 下架批次原样留存，恢复时搬回 NEXT_DROPS_WISHLIST） */\n` +
    `export const HIDDEN_NEXT_DROPS_WISHLIST: WishItem[] = [\n${items}\n];` +
    ndSrc.slice(wlMatch.index + wlMatch[0].length);
  fs.writeFileSync(ndPath, replaced, 'utf8');
  console.log('next-drops.ts: NEXT_DROPS_WISHLIST 已置空，记录迁入 HIDDEN_NEXT_DROPS_WISHLIST');
} else {
  console.log('next-drops.ts: NEXT_DROPS_WISHLIST 已是空数组，跳过');
}
