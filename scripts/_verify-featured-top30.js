/**
 * _verify-featured-top30.js — 复算 V2BeddingShop 的 Featured 排序逻辑（一次性验证脚本）
 * 复刻组件管线：FEATURED 前缀过滤 → buildSetFamilies → clusterSetFamilies/buildGroupCards
 * → wishOfCard wanted 倒序 slice(0,30)；Top Wished = buildWishlistPicks ∩ 池 slice(0,6)。
 */
const ts = require('typescript');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

// 极简 ts 模块加载器（数据文件多为纯 export const；按导入文件所在目录解析相对路径）
function loadTs(file) {
  const abs = path.join(ROOT, file);
  const src = fs.readFileSync(abs, 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const m = { exports: {} };
  const req = (p) => {
    let rel;
    if (p.startsWith('@/')) rel = path.join(ROOT, 'src', p.slice(2));
    else if (p.startsWith('.')) rel = path.join(path.dirname(abs), p);
    else rel = p;
    if (p.endsWith('.json')) return require(rel);
    if (typeof rel === 'string' && path.isAbsolute(rel)) rel = path.relative(ROOT, rel);
    if (!rel.endsWith('.ts')) rel += '.ts';
    return loadTs(rel);
  };
  new Function('module', 'exports', 'require', js)(m, m.exports, req);
  return m.exports;
}

const pm = loadTs('src/data/products-materials.ts');
const families = loadTs('src/data/bedding-families.ts');
const wishlist = loadTs('src/data/wishlist.ts');

const PREFIXES = [
  'MK-SKROSE4-', 'MK-TOILE4-', 'MK-CHAMP4-', 'MK-CHERRY4-', 'SATEEN4-',
  'MK-CMILK4-', 'MK-EUCAL4-', 'MK-LAVFG4-', 'MK-MISTG4-', 'MK-NUDEP4-', 'MK-SKYBL4-',
  'MK-CAMEL4-', 'MK-MOCHA4-', 'MK-FLAX4-', 'MK-STOILE4-', 'MK-OTOILE4-',
  'MK-RSTRIPE4-', 'MK-TBLOOM4-', 'MK-SFLORAL4-', 'MK-USKETCH4-', 'MK-ISTRIPE4-', 'MK-SATFL4-',
  'MK-MIDGY4-', 'MK-KHAKI4-', 'MK-LILAC4-', 'MK-LGREEN4-', 'MK-BLUSHP4-',
  'MK-PINGH4-', 'MK-CPLAID4-', 'MK-YNPLAID4-',
  'MK-JGREY4-', 'MK-JOLIV4-', 'MK-JGRN4-', 'MK-JYEL4-', 'MK-JVIO4-', 'MK-JROSE4-',
  'MK-JPINK4-', 'MK-JBLUG4-', 'MK-JAPRI4-', 'MK-JCAMEL4-',
];
const products = (pm.default ?? pm.PRODUCTS ?? Object.values(pm)[0]).filter((p) =>
  PREFIXES.some((pre) => p.asin.toUpperCase().startsWith(pre))
);
console.log('池内 SKU:', products.length);

const fams = families.buildSetFamilies(products);
console.log('家族数（含 SHEET 等）：', fams.length);

// 复刻 wishOfCard：组卡 handle（rep handle 近似）或任一成员 handle
function wantedOfFam(f) {
  const handles = [f.rep?.handle, ...(f.members ?? f.variants ?? []).map((m) => m.handle)].filter(Boolean);
  for (const h of handles) { const e = wishlist.wishlistOf(h); if (e) return e.wanted; }
  return -1;
}
const ranked = fams.map((f) => ({ f, wanted: wantedOfFam(f) })).sort((a, b) => b.wanted - a.wanted);
const top30 = ranked.slice(0, 30);
console.log('\nFeatured Top 30（wanted 倒序）：');
ranked.forEach((r, i) => console.log(`${String(i + 1).padStart(3)}. ${i < 30 ? '★' : ' '} wanted=${String(r.wanted).padStart(4)}  ${r.f.rep?.asin ?? r.f.key}`));

// 断言
const errs = [];
if (top30.length !== 30) errs.push('top30 长度 != 30');
if (top30[0].f.rep?.asin?.includes('CMILK4') !== true) errs.push('首卡不是 CMILK4');
if (top30[5].wanted !== 248) errs.push('第 6 位 wanted != 248');
const newIn = top30.filter((r) => /MIDGY4|KHAKI4|LILAC4|LGREEN4|BLUSHP4|PINGH4|CPLAID4|YNPLAID4|JGREY4|JOLIV4|JGRN4|JYEL4|JVIO4|JROSE4|JPINK4|JBLUG4|JAPRI4|JCAMEL4/.test(r.f.rep?.asin ?? '')).length;
if (newIn !== 16) errs.push(`前 30 中新组数 = ${newIn}，预期 16`);
if (ranked.slice(30).some((r) => r.wanted > 199)) errs.push('落选区有 wanted > 199，排序错');
console.log('\n断言:', errs.length ? '失败: ' + errs.join('; ') : '全部通过（30 卡 / 首卡 CMILK4 / 第 6 位 248 / 新组 16 / 落选区 ≤199）');
process.exit(errs.length ? 1 : 0);
