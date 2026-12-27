#!/usr/bin/env node
/**
 * 构建后清理：开关关闭时不产出的路由壳（4B f1）。
 * output:export 会为 notFound() 的路由写一个 __next_error__ 壳（out/community/index.html），
 * 不满足「关闭 = 与现状一致（页面不生成）」的验收口径——这里按同一开关条件删除。
 * 幂等：目录不存在时为 no-op。
 */
const fs = require('fs');
const path = require('path');

const COMMUNITY_ENABLED = process.env.NEXT_PUBLIC_COMMUNITY_ENABLED === '1';
const DROP_ENABLED = process.env.NEXT_PUBLIC_DROP_SOCIAL_ENABLED === '1';
const root = path.join(__dirname, '..', 'out');
// 注意：此处目标与开关一一对应；新增门控页面时在此登记（lead 2026-12-26 提示）
const targets = [];
if (!COMMUNITY_ENABLED) targets.push(path.join(root, 'community'), path.join(root, 'account', 'community'));
if (!DROP_ENABLED || !COMMUNITY_ENABLED) targets.push(path.join(root, 'next-drop'));

for (const target of targets) {
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true });
    console.log(`[prune-disabled-routes] removed ${path.relative(path.dirname(root), target)} (flag off)`);
  }
}
