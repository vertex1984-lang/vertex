#!/usr/bin/env node
// 列出最近折扣（discountNodes.discount union，一次性）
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
const q = `{
  discountNodes(first: 10, reverse: true) {
    nodes {
      id
      createdAt
      discount {
        __typename
        ... on DiscountCodeBasic {
          status
          codes(first: 5) { nodes { code } }
          combinesWith { orderDiscounts shippingDiscounts productDiscounts }
          minimumRequirement { ... on DiscountMinimumSubtotal { greaterThanOrEqualToSubtotal { amount } } }
          customerGets { value { ... on DiscountAmount { amount { amount } } } appliesOnOneTimePurchase }
        }
        ... on DiscountCodeFreeShipping {
          status
          codes(first: 5) { nodes { code } }
          combinesWith { shippingDiscounts }
          destinationSelection { ... on DiscountCountryAll { __typename } }
        }
      }
    }
  }
}`;
const res = await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': access_token },
  body: JSON.stringify({ query: q }),
});
const j = await res.json();
console.log(JSON.stringify(j, null, 1).slice(0, 5000));
