/**
 * 2026-12-04 用户指令（一次性脚本）：100% Linen 面料线下线——LINEN3 全部产品
 * （linen3- 四件套/被套、duvetset-linen3-、sheetset-linen3-，共 101 个 SKU）全站隐藏。
 * 原则：只隐藏、不删除任何记录——handle 追加进 src/data/products.ts 的 HIDDEN_HANDLES
 * （幂等：已在清单中的不重复追加），PDP 404 / 列表 / 搜索 / sitemap 同步排除，
 * variant-groups 成员记录不动。抽屉 Fabric 列与 /bedding/linen/ PLP 随在售产品消失自动隐藏/404。
 * 恢复 = 移除本批条目（定位注释 "2026-12-04 用户指令：100% Linen"）。
 * 运行：node scripts/hide-linen3.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const LINEN3_PREFIXES = ['linen3-', 'duvetset-linen3-', 'sheetset-linen3-'];
const isLinen3 = (asin) => LINEN3_PREFIXES.some((pre) => asin.toLowerCase().startsWith(pre));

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
  const hit = list.filter((p) => isLinen3(p.asin));
  console.log(`${label}: 共 ${list.length} 条，LINEN3 ${hit.length} 条`);
  toHide.push(...hit.map((p) => p.handle));
}
if (toHide.length === 0) throw new Error('未命中任何 LINEN3 产品，检查前缀口径');

const productsPath = path.join(ROOT, 'src/data/products.ts');
const productsSrc = fs.readFileSync(productsPath, 'utf8');
const hiddenMatch = productsSrc.match(/const HIDDEN_HANDLES = new Set\(\[([\s\S]*?)\]\)/);
if (!hiddenMatch) throw new Error('HIDDEN_HANDLES not found in products.ts');
const existing = new Set([...hiddenMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
const fresh = toHide.filter((h) => !existing.has(h));
console.log(`已在 HIDDEN_HANDLES: ${toHide.length - fresh.length} 条，新增 ${fresh.length} 条`);

const block =
  `\n  // 2026-12-04 用户指令：100% Linen 面料线下线，LINEN3 全部产品（linen3- / duvetset-linen3- /\n` +
  `  // sheetset-linen3- 前缀，共 101 个 SKU）全站隐藏，只隐藏不删除（由 scripts/hide-linen3.js 生成）。\n` +
  fresh.map((h) => `  '${h}',`).join('\n');

const insertAt = hiddenMatch.index + hiddenMatch[0].lastIndexOf('])');
const newSrc = productsSrc.slice(0, insertAt) + block + '\n' + productsSrc.slice(insertAt);
fs.writeFileSync(productsPath, newSrc, 'utf8');
console.log('products.ts HIDDEN_HANDLES 已追加');
