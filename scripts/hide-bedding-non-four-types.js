/**
 * 2026-12-04 用户指令（一次性脚本）：Sheet Sets / Duvet Covers / Pillowcases & Shams /
 * Fitted Sheets / Duvet Cover Sets 五个类型页的原有产品全部隐藏（这些页面随后改展示
 * 4 件套 Featured + Damask 的复制卡，见 bedding/[slug]/page.tsx 的 COPY_4PC_SLUGS）。
 * 隐藏范围 = 全部可见的 kind ∈ {duvet, sheet, pillowcase, sheetset, duvetset} 产品
 * （kind 判定与 bedding-families.classifySet 同口径；kind=four / bundle / comforter 不动）。
 * 只隐藏不删除：handle 追加进 src/data/products.ts 的 HIDDEN_HANDLES（幂等），
 * PDP 404 / 列表 / 搜索 / sitemap 同步排除。恢复 = 移除本批条目
 * （定位注释 "2026-12-04 用户指令：五个单品类型页原有产品全部隐藏"）。
 * 运行：node scripts/hide-bedding-non-four-types.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// 与 bedding-families.classifySet 同口径的目标 kind 判定（顺序一致：先后缀后前缀）
function targetKind(asin) {
  const a = asin.toLowerCase();
  if (/-duvet$/.test(a)) return 'duvet';
  if (/-sheet$/.test(a)) return 'sheet';
  if (/(^|-)pc(-|$)/.test(a)) return 'pillowcase';
  if (a.startsWith('sheetset-')) return 'sheetset';
  if (a.startsWith('duvetset-')) return 'duvetset';
  return null;
}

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
const byKind = {};
for (const [label, list] of sources) {
  const hit = list.filter((p) => targetKind(p.asin));
  for (const p of hit) byKind[targetKind(p.asin)] = (byKind[targetKind(p.asin)] || 0) + 1;
  console.log(`${label}: 共 ${list.length} 条，命中隐藏 ${hit.length} 条`);
  toHide.push(...hit.map((p) => p.handle));
}
console.log('按类型:', JSON.stringify(byKind));
if (toHide.length === 0) throw new Error('未命中任何产品，检查口径');

const productsPath = path.join(ROOT, 'src/data/products.ts');
const productsSrc = fs.readFileSync(productsPath, 'utf8');
const hiddenMatch = productsSrc.match(/const HIDDEN_HANDLES = new Set\(\[([\s\S]*?)\]\)/);
if (!hiddenMatch) throw new Error('HIDDEN_HANDLES not found in products.ts');
const existing = new Set([...hiddenMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
const fresh = toHide.filter((h) => !existing.has(h));
console.log(`已在 HIDDEN_HANDLES: ${toHide.length - fresh.length} 条，新增 ${fresh.length} 条`);

const block =
  `\n  // 2026-12-04 用户指令：五个单品类型页原有产品全部隐藏（Sheet Sets / Duvet Covers /\n` +
  `  // Pillowcases & Shams / Fitted Sheets / Duvet Cover Sets 的 kind=sheetset/duvet/pillowcase/\n` +
  `  // sheet/duvetset 全部产品；这些页面改展示 4 件套复制卡）。只隐藏不删除\n` +
  `  // （由 scripts/hide-bedding-non-four-types.js 生成）。\n` +
  fresh.map((h) => `  '${h}',`).join('\n');

const insertAt = hiddenMatch.index + hiddenMatch[0].lastIndexOf('])');
const newSrc = productsSrc.slice(0, insertAt) + block + '\n' + productsSrc.slice(insertAt);
fs.writeFileSync(productsPath, newSrc, 'utf8');
console.log('products.ts HIDDEN_HANDLES 已追加');
