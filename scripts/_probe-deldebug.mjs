#!/usr/bin/env node
// 删除码调试：查 MKPTS-DAVT7D 节点并删除，打印原始响应（一次性）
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
const found = await (await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
  method: 'POST', headers: H,
  body: JSON.stringify({ query: `query{ discountNodes(first: 5, reverse: true) { nodes { id discount { __typename ... on DiscountCodeBasic { codes(first: 5) { nodes { code } } } } } } }` }),
})).json();
const node = (found.data?.discountNodes?.nodes ?? []).find((n) => JSON.stringify(n.discount).includes('MKPTS-DAVT7D'));
console.log('node:', node?.id);
if (node) {
  const del = await (await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
    method: 'POST', headers: H,
    body: JSON.stringify({ query: `mutation($id: ID!) { discountCodeDelete(id: $id) { deletedCodeDiscountIds userErrors { field message } } }`, variables: { id: node.id } }),
  })).json();
  console.log('delete raw:', JSON.stringify(del, null, 1).slice(0, 800));
}
