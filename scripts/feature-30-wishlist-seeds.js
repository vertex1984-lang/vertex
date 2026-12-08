/**
 * feature-30-wishlist-seeds.js — Featured 前 30 心愿排序种子值补全（2026-12-08 用户定，幂等）
 *
 * 背景：bedding 页 Featured 网格改为「心愿数 wanted 倒序前 30 款」（候选池 = 原 27 家族 +
 * 布料图2 新 18 组 = 45 家族），但 admin-wishlist.json 只有 12 条 bedding 种子（其中 6 条
 * 在 Featured 池内：465/418/372/331/285/248）。本脚本给池内其余 39 个家族补种子值，
 * 使 45 家族全部有 wanted 可排。
 *
 * 口径（用户定）：
 * - 既有 6 条 Featured 池内种子（CMILK4 465、STOILE4 418、FLAX4 372、OTOILE4 331、
 *   MOCHA4 285、RSTRIPE4 248）保持不变 → Top Wished 前 6 位次不动；
 * - 其余 39 家族按家族代码字母序赋 245、243、241…169（步长 2，全部低于既有 12 条
 *   bedding 种子，不保证新 18 组位次，按数值自然排）；
 * - 心愿池其他类目条目不动。
 *
 * 只改 src/data/admin-wishlist.json（含 _note）。排序/截取逻辑在 V2BeddingShop.tsx（手工编辑）。
 * 用法: node scripts/feature-30-wishlist-seeds.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

/** Featured 候选池前缀（与 V2BeddingShop.tsx FEATURED_ASIN_PREFIXES 同源，改动需两边同步） */
const FEATURED_PREFIXES = [
  'MK-SKROSE4-', 'MK-TOILE4-', 'MK-CHAMP4-', 'MK-CHERRY4-',
  'SATEEN4-',
  'MK-CMILK4-', 'MK-EUCAL4-', 'MK-LAVFG4-', 'MK-MISTG4-', 'MK-NUDEP4-', 'MK-SKYBL4-',
  'MK-CAMEL4-', 'MK-MOCHA4-', 'MK-FLAX4-',
  'MK-STOILE4-', 'MK-OTOILE4-',
  'MK-RSTRIPE4-', 'MK-TBLOOM4-', 'MK-SFLORAL4-', 'MK-USKETCH4-', 'MK-ISTRIPE4-', 'MK-SATFL4-',
  // 2026-12-06 布料图2 批次 18 组
  'MK-MIDGY4-', 'MK-KHAKI4-', 'MK-LILAC4-', 'MK-LGREEN4-', 'MK-BLUSHP4-',
  'MK-PINGH4-', 'MK-CPLAID4-', 'MK-YNPLAID4-',
  'MK-JGREY4-', 'MK-JOLIV4-', 'MK-JGRN4-', 'MK-JYEL4-', 'MK-JVIO4-', 'MK-JROSE4-',
  'MK-JPINK4-', 'MK-JBLUG4-', 'MK-JAPRI4-', 'MK-JCAMEL4-',
];

const WISHLIST_FILE = path.join(ROOT, 'src/data/admin-wishlist.json');
const PM_FILE = path.join(ROOT, 'src/data/products-materials.ts');

// ─── 1. 从 products-materials.ts 提取 Featured 池家族（家族 key = asin 去尺寸尾） ───
const pm = fs.readFileSync(PM_FILE, 'utf8');
const recs = [...pm.matchAll(/"asin":\s*"([^"]+)"[\s\S]{0,2000}?"handle":\s*"([^"]+)"/g)]
  .map((m) => ({ asin: m[1], handle: m[2] }));

const families = new Map(); // familyKey → { queenHandle, anyHandle }
for (const r of recs) {
  if (!FEATURED_PREFIXES.some((pre) => r.asin.toUpperCase().startsWith(pre))) continue;
  const key = r.asin.replace(/-(QUEEN|KING|TWIN|FULL)$/i, '');
  // 独立床笠单件（SATEEN4-SAGE-SHEET，classifySet 归 Fitted Sheets）不属四件套家族，
  // 不给种子 → wanted 记 -1 沉底，自然掉出前 30（2026-12-08 口径）
  if (/-SHEET$/i.test(key)) continue;
  const fam = families.get(key) ?? { queenHandle: null, anyHandle: null };
  fam.anyHandle = fam.anyHandle ?? r.handle;
  if (/-QUEEN$/i.test(r.asin)) fam.queenHandle = r.handle;
  families.set(key, fam);
}
const famList = [...families.entries()].map(([key, f]) => ({
  key,
  code: key.replace(/^MK-/, '').replace(/-[^-]+$/, ''),
  handle: f.queenHandle ?? f.anyHandle,
}));
if (famList.length !== 45) {
  console.error(`Featured 家族数 = ${famList.length}，预期 45（27 + 18），中止`);
  console.error(famList.map((f) => f.key).join('\n'));
  process.exit(1);
}

// ─── 2. 读取现心愿 JSON，区分「池内已种子」与「待补」 ───
const wish = JSON.parse(fs.readFileSync(WISHLIST_FILE, 'utf8'));
const existingByHandle = new Map(wish.items.map((it) => [it.handle, it]));

const kept = [];   // 池内已有种子（保持原值）
const toSeed = []; // 待补家族
for (const f of famList) {
  if (existingByHandle.has(f.handle)) kept.push({ ...f, wanted: existingByHandle.get(f.handle).wanted });
  else toSeed.push(f);
}
console.log(`池内已有种子 ${kept.length} 条（预期 6）：${kept.map((k) => `${k.code}=${k.wanted}`).join(', ')}`);
if (kept.length !== 6) { console.error('预期 6 条池内既有种子，中止'); process.exit(1); }

// ─── 3. 补种子：字母序 245 递减步长 2（全部 < 既有最低 248，Top Wished 前 6 不动） ───
toSeed.sort((a, b) => a.code.localeCompare(b.code));
const newItems = toSeed.map((f, i) => ({ handle: f.handle, wanted: 245 - i * 2 }));
const minNew = newItems[newItems.length - 1].wanted;
const maxKept = Math.min(...kept.map((k) => k.wanted));
if (newItems[0].wanted >= maxKept) { console.error('新种子最高值 >= 既有最低值，口径破坏，中止'); process.exit(1); }
const dup = newItems.filter((n) => existingByHandle.has(n.handle));
if (dup.length) { console.error('重复 handle: ' + dup.map((d) => d.handle).join(', ')); process.exit(1); }

// ─── 4. 写回 admin-wishlist.json（幂等：已补过的跳过写入） ───
const already = newItems.every((n) => existingByHandle.get(n.handle)?.wanted === n.wanted);
if (already) {
  console.log('39 条新种子已全部存在且数值一致，无需写入（幂等跳过）');
} else {
  const added = newItems.filter((n) => !existingByHandle.has(n.handle));
  wish.items.push(...added);
  wish._note =
    '演示数据，后续由 ops-admin 发布写入；wanted 为种子演示值。' +
    '2026-11-29 用户定（纯 Drop + 心愿池改版）：心愿池收拢为首发 30 款——Bedding/Pillows/Cushions/' +
    'Towels/Blankets 每类目各 6 款，只放自主设计/定制款；Mats/Decor 类目砍掉，入池款一并移除。' +
    'Cushions 入池 = makimoo-* 自主设计坐垫（在售款，心愿池语义 = 定制批次候选）；Towels 入池 = ' +
    'mk-towel-lsc 定制长绒棉浴巾 6 色（站点无 bathrobe 产品，浴袍款暂缺位，到货后可替换 1-2 条）。' +
    '2026-12-08 用户定：bedding Featured 网格改「wanted 倒序前 30 款」，候选池 45 家族全部补种子值——' +
    '池内既有 6 条（465-248）保持原值不动（Top Wished 前 6 不变），其余 39 家族按家族代码字母序' +
    '补 245 递减至 ' + minNew + '（步长 2，均低于既有最低 248；不保证新 18 组位次，按数值自然排）。' +
    'Featured 排序/Top 30 截取逻辑在 V2BeddingShop.tsx。';
  fs.writeFileSync(WISHLIST_FILE, JSON.stringify(wish, null, 2) + '\n', 'utf8');
  console.log(`admin-wishlist.json: +${added.length} 条（39 条目标），现共 ${wish.items.length} 条`);
}

// ─── 5. 输出最终 Featured 排序预览（wanted 倒序，前 30 进网格） ───
const ranked = famList
  .map((f) => ({ ...f, wanted: existingByHandle.get(f.handle)?.wanted ?? newItems.find((n) => n.handle === f.handle)?.wanted }))
  .sort((a, b) => b.wanted - a.wanted);
console.log('\nFeatured 最终排序（wanted 倒序，★=进前 30）：');
ranked.forEach((r, i) => console.log(`${String(i + 1).padStart(3)}. ${i < 30 ? '★' : ' '} ${r.code.padEnd(9)} wanted=${r.wanted}`));
console.log(`\n前 30 含新 18 组中的 ${ranked.slice(0, 30).filter((r) => /^MK-(MIDGY4|KHAKI4|LILAC4|LGREEN4|BLUSHP4|PINGH4|CPLAID4|YNPLAID4|JGREY4|JOLIV4|JGRN4|JYEL4|JVIO4|JROSE4|JPINK4|JBLUG4|JAPRI4|JCAMEL4)-/.test(r.key)).length} 组`);
