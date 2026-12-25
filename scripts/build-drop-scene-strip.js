/**
 * 生成 src/data/drop-scene-strip.ts（类目页当前 Drop 场景入口条的客户端安全快照）。
 * 数据源 = drop-social.ts featuredSceneIds + scene-registry（单一口径，lead 裁定：
 * 不手工维护，挂 build 链自动生成；幂等，内容无变化不重写）。
 * 运行：node scripts/build-drop-scene-strip.js（已挂 package.json build 链）
 */
const fs = require('fs');
const path = require('path');
const Module = require('module');

const ROOT = path.resolve(__dirname, '..');
process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN =
  process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN || 'mkhome-3.myshopify.com';
process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN =
  process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN || '';

// TS require hook + "@/…" 别名（仅本进程内生效，与 build-weights 同模式）
const ts = require(path.join(ROOT, 'node_modules', 'typescript'));
require.extensions['.ts'] = (m, filename) => {
  const out = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  m._compile(out, filename);
};
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  if (request.startsWith('@/')) request = path.join(ROOT, 'src', request.slice(2));
  return origResolve.call(this, request, ...args);
};

function generate() {
  // 惰性加载：registry 依赖产品库，加载重，放在函数内
  const reg = require(path.join(ROOT, 'src/data/scene-registry.ts'));
  const items = reg.getCurrentDropFeaturedScenes().map((c) => ({
    slug: c.slug,
    title: c.title,
    heroImage: c.heroImage,
    heroAlt: c.heroAlt,
    tagline: c.tagline,
  }));
  const body = items
    .map((it) => `  { slug: '${it.slug}', title: '${it.title.replace(/'/g, "\\'")}', heroImage: '${it.heroImage}', heroAlt: '${it.heroAlt.replace(/'/g, "\\'")}', tagline: '${it.tagline.replace(/'/g, "\\'")}' },`)
    .join('\n');
  return `/**
 * 当前 Drop 场景入口条——客户端安全快照（4A，自动生成勿手改）。
 * 生成：node scripts/build-drop-scene-strip.js（挂 package.json build 链，幂等）。
 * 数据源 = drop-social.ts DROPS[0].featuredSceneIds + scene-registry.ts（单一口径）。
 * 空数组 = /products 类目页场景入口条整块不渲染（诚实降级，不放假内容）。
 */

export interface SceneStripItem {
  slug: string;
  title: string;
  heroImage: string;
  heroAlt: string;
  tagline: string;
}

export const DROP_SCENE_STRIP: SceneStripItem[] = [
${body}
];
`;
}

function main() {
  const outFile = path.join(ROOT, 'src/data/drop-scene-strip.ts');
  const content = generate();
  const prev = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '';
  if (prev === content) {
    console.log(`drop-scene-strip: unchanged (${content.match(/slug: '/g)?.length ?? 0} scenes)`);
    return;
  }
  fs.writeFileSync(outFile, content);
  console.log(`drop-scene-strip generated: ${content.match(/slug: '/g)?.length ?? 0} scenes`);
}

if (require.main === module) main();

module.exports = { generate };
