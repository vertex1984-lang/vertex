#!/usr/bin/env node
// 删除已知探针折扣码（按 DiscountCodeNode id）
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
const ids = ['gid://shopify/DiscountCodeNode/1673253454122'];
for (const id of ids) {
  const del = await (await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
    method: 'POST', headers: H,
    body: JSON.stringify({ query: `mutation($id: ID!) { discountCodeDelete(id: $id) { deletedCodeDiscountIds userErrors { message } } }`, variables: { id } }),
  })).json();
  console.log(id, '→', JSON.stringify(del.data?.discountCodeDelete));
}
