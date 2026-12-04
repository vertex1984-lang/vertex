/**
 * 2026-12-04 用户指令（一次性脚本）：Sheets & Duvet Sets（4 件套）类目收敛——
 * 除 Featured 集合（Drop 01 四款 + SATEEN4 + G 盘 17 新品组）与 POMPOM4-DAMASK（Queen/King）外，
 * 其余全部 4 件套产品全站隐藏。只隐藏不删除：handle 追加进 src/data/products.ts 的
 * HIDDEN_HANDLES（幂等），PDP 404 / 列表 / 搜索 / sitemap 同步排除，variant-groups 不动。
 * 口径说明：
 *   - 只隐藏 kind=four 的产品——同名前缀下的独立被套（-duvet）、床笠（-sheet）、
 *     枕套对装（-pc）属于 Duvet Covers / Fitted Sheets / Pillowcases 类目，不在本批；
 *   - Muslin 双层纱（1025015219200 四件套 3 色）经用户确认一并隐藏（sheetset/duvet 单品保留）。
 * 恢复 = 移除本批条目（定位注释 "2026-12-04 用户指令：4 件套类目收敛"）。
 * 运行：node scripts/hide-4pc-old-families.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// 保留的 Featured 集合前缀（与 V2BeddingShop.FEATURED_ASIN_PREFIXES 一致）
const FEATURED_PREFIXES = [
  'mk-skrose4-', 'mk-toile4-', 'mk-champ4-', 'mk-cherry4-',
  'sateen4-',
  'mk-cmilk4-', 'mk-eucal4-', 'mk-lavfg4-', 'mk-mistg4-', 'mk-nudep4-', 'mk-skybl4-',
  'mk-camel4-', 'mk-mocha4-', 'mk-flax4-',
  'mk-stoile4-', 'mk-otoile4-',
  'mk-rstripe4-', 'mk-tbloom4-', 'mk-sfloral4-', 'mk-usketch4-', 'mk-istripe4-', 'mk-satfl4-',
];
// 额外保留：Embossed Velvet Pom Pom Damask Queen/King
const KEEP_ASINS = new Set(['pompom4-damask-queen', 'pompom4-damask-king']);

// 待隐藏的 4 件套家族前缀（Featured 之外的全部可见 four 家族）
const HIDE_PREFIXES = [
  'bedset4-', 'duvset-', 'percale-', 'percalejac-', 'percalecheck-', 'percalestripe-',
  'percalepatch-', 'washstripe-', 'washjac-', 'veljac-', 'velstripe-', 'pompom4-',
  '1071466105053', '1025015219200',
  'mk-heart4-', 'mk-print4-', 'mk-floral4-', 'mk-btfly4-',
];

// kind=four 判定辅助：独立被套/床笠/枕套对装不归 four（与 bedding-families.classifySet 同口径）
const NOT_FOUR = (a) => /-duvet$/.test(a) || /-sheet$/.test(a) || /(^|-)pc(-|$)/.test(a);
const isHideTarget = (asin) => {
  const a = asin.toLowerCase();
  if (KEEP_ASINS.has(a)) return false;
  if (FEATURED_PREFIXES.some((p) => a.startsWith(p))) return false;
  if (NOT_FOUR(a)) return false;
  return HIDE_PREFIXES.some((p) => a.startsWith(p));
};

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
  if (asins.length !== handles.length) {
    throw new Error(`field count mismatch: asin=${asins.length} handle=${handles.length}`);
  }
  return asins.map((asin, i) => ({ asin, handle: handles[i] }));
}

const base = extract(region('src/data/products.ts', 'const BASE_PRODUCTS', '\n}];'));
const mats = extract(region('src/data/products-materials.ts', 'const MATERIALS_PRODUCTS', '\n];'));
const planned = extract(region('src/data/products-planned.ts', 'const PLANNED_PRODUCTS', '\n];'));
const admin = (JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/admin-products.json'), 'utf8')).products ?? [])
  .map((p) => ({ asin: p.asin, handle: p.handle }));

const sources = [
  ['BASE_PRODUCTS (products.ts)', base],
  ['MATERIALS_PRODUCTS (products-materials.ts)', mats],
  ['PLANNED_PRODUCTS (products-planned.ts)', planned],
  ['admin-products.json', admin],
];

const toHide = [];
for (const [label, list] of sources) {
  const hit = list.filter((p) => isHideTarget(p.asin));
  console.log(`${label}: 共 ${list.length} 条，命中隐藏 ${hit.length} 条`);
  toHide.push(...hit.map((p) => p.handle));
}
if (toHide.length === 0) throw new Error('未命中任何产品，检查前缀口径');

// 校验保留款确实存在于数据源（防前缀笔误）
const all = [...base, ...mats, ...planned, ...admin];
for (const keep of KEEP_ASINS) {
  if (!all.some((p) => p.asin.toLowerCase() === keep)) {
    console.warn(`警告：保留款 ${keep} 未在数据源中找到（可能不存在该尺寸）`);
  }
}

const productsPath = path.join(ROOT, 'src/data/products.ts');
const productsSrc = fs.readFileSync(productsPath, 'utf8');
const hiddenMatch = productsSrc.match(/const HIDDEN_HANDLES = new Set\(\[([\s\S]*?)\]\)/);
if (!hiddenMatch) throw new Error('HIDDEN_HANDLES not found in products.ts');
const existing = new Set([...hiddenMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
const fresh = toHide.filter((h) => !existing.has(h));
console.log(`已在 HIDDEN_HANDLES: ${toHide.length - fresh.length} 条，新增 ${fresh.length} 条`);

const block =
  `\n  // 2026-12-04 用户指令：4 件套类目收敛——Sheets & Duvet Sets 除 Featured 集合（Drop 01 +\n` +
  `  // SATEEN4 + G 盘 17 新品组）与 POMPOM4-DAMASK（Queen/King）外全部隐藏；只隐藏不删除\n` +
  `  // （由 scripts/hide-4pc-old-families.js 生成；-duvet/-sheet/-pc 单品不在本批）。\n` +
  fresh.map((h) => `  '${h}',`).join('\n');

const insertAt = hiddenMatch.index + hiddenMatch[0].lastIndexOf('])');
const newSrc = productsSrc.slice(0, insertAt) + block + '\n' + productsSrc.slice(insertAt);
fs.writeFileSync(productsPath, newSrc, 'utf8');
console.log('products.ts HIDDEN_HANDLES 已追加');
