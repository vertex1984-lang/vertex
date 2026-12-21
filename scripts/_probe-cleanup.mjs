#!/usr/bin/env node
// 清理正式店所有 MKPTS-* / MKSHIP-* 测试折扣码（积分商城测试遗留；功能未上线无真实码，安全）
import fs from 'node:fs';
const vars = {};
for (const line of fs.readFileSync('.dev.vars', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) vars[m[1]] = m[2];
}
const tokenRes = await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/oauth/access_token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credentials', client_id: vars.SHOPIFY_ADMIN_CLIENT_ID, client_secret: vars.SHOPIFY_ADMIN_CLIENT_SECRET }),
});
const { access_token } = await tokenRes.json();
const H = { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': access_token };

const LIST_QUERY = 'query{ discountNodes(first: 100) { nodes { id discount { __typename ... on DiscountCodeBasic { codes(first: 10) { nodes { code } } } ... on DiscountCodeFreeShipping { codes(first: 10) { nodes { code } } } } } } }';
const list = await (await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
  method: 'POST', headers: H,
  body: JSON.stringify({ query: LIST_QUERY }),
})).json();
const nodes = list.data?.discountNodes?.nodes ?? [];
console.log('errors:', JSON.stringify(list.errors ?? null), 'nodes:', nodes.length);

const targets = [];
for (const n of nodes) {
  const codes = (n.discount?.codes?.nodes ?? []).map((c) => c.code);
  console.log('node:', JSON.stringify(codes), n.discount?.__typename);
  if (codes.some((c) => c.startsWith('MKPTS-') || c.startsWith('MKSHIP-'))) targets.push({ id: n.id, codes });
}
console.log('待删:', targets.length);
for (const { id, codes } of targets) {
  const del = await (await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
    method: 'POST', headers: H,
    body: JSON.stringify({ query: 'mutation($id: ID!) { discountCodeDelete(id: $id) { userErrors { field message } } }', variables: { id } }),
  })).json();
  const errs = del.data?.discountCodeDelete?.userErrors ?? [];
  console.log(`${codes.join(',')} → ${errs.length === 0 ? 'deleted' : 'ERR ' + JSON.stringify(errs)}`);
}
console.log('done');
