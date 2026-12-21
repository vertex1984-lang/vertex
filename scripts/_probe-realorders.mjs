#!/usr/bin/env node
// 真环境探针：最近订单 + 顾客邮箱（输出脱敏：邮箱打码、地址不出）一次性
import fs from 'node:fs';
const vars = {};
for (const line of fs.readFileSync('.dev.vars', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) vars[m[1]] = m[2];
}
const mask = (e) => (e ? `${e.slice(0, 3)}***${e.slice(e.indexOf('@'))}` : '(无)');
const tokenRes = await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/oauth/access_token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credentials', client_id: vars.SHOPIFY_ADMIN_CLIENT_ID, client_secret: vars.SHOPIFY_ADMIN_CLIENT_SECRET }),
});
const { access_token } = await tokenRes.json();
console.log('token ok:', Boolean(access_token));
const q = `{
  orders(first: 5, reverse: true) {
    nodes { id name createdAt displayFulfillmentStatus totalPriceSet { shopMoney { amount currencyCode } } customer { email defaultAddress { city country } } }
  }
}`;
const res = await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': access_token },
  body: JSON.stringify({ query: q }),
});
const j = await res.json();
for (const o of j.data?.orders?.nodes ?? []) {
  console.log(`${o.name} · ${o.createdAt?.slice(0, 10)} · ${o.displayFulfillmentStatus ?? '?'} · $${o.totalPriceSet?.shopMoney.amount} · customer=${mask(o.customer?.email)}`);
}
