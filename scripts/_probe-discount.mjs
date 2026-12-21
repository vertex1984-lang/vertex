#!/usr/bin/env node
// 折扣码创建探针（最终形态）：basic $5/满$30 + freeship 各建一个，输出完整响应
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
console.log('token ok:', Boolean(access_token));

const startsAt = new Date().toISOString();
const endsAt = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString();

const basicQuery = `
  mutation discountCodeBasicCreate($basicCodeDiscount: DiscountCodeBasicInput!) {
    discountCodeBasicCreate(basicCodeDiscount: $basicCodeDiscount) {
      codeDiscountNode { id }
      userErrors { field message }
    }
  }`;
const basicVars = {
  basicCodeDiscount: {
    title: 'PTS probe $5 off',
    code: 'MKPTS-PROBE1',
    startsAt,
    endsAt,
    combinesWith: { productDiscounts: false, orderDiscounts: false, shippingDiscounts: false },
    minimumRequirement: { subtotal: { greaterThanOrEqualToSubtotal: '30.00' } },
    customerGets: { value: { discountAmount: { amount: 5, appliesOnEachItem: false } }, items: { all: true } },
    context: { all: 'ALL' },
    appliesOncePerCustomer: true,
  },
};

const freeQuery = `
  mutation discountCodeFreeShippingCreate($freeShippingCodeDiscount: DiscountCodeFreeShippingInput!) {
    discountCodeFreeShippingCreate(freeShippingCodeDiscount: $freeShippingCodeDiscount) {
      codeDiscountNode { id }
      userErrors { field message }
    }
  }`;
const freeVars = {
  freeShippingCodeDiscount: {
    title: 'PTS probe free shipping',
    code: 'MKSHIP-PROBE1',
    startsAt,
    endsAt,
    combinesWith: { productDiscounts: false, orderDiscounts: false, shippingDiscounts: false },
    destination: { all: true },
    context: { all: 'ALL' },
    appliesOncePerCustomer: true,
  },
};

async function call(query, variables) {
  const res = await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': access_token },
    body: JSON.stringify({ query, variables }),
  });
  return res.json();
}

const jb = await call(basicQuery, basicVars);
console.log('BASIC:', JSON.stringify(jb, null, 1).slice(0, 1200));
const jf = await call(freeQuery, freeVars);
console.log('FREESHIP:', JSON.stringify(jf, null, 1).slice(0, 1200));
