#!/usr/bin/env node
// 内省嵌套 discount 类型（一次性）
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
const names = process.argv.slice(2);
const q = `query { ${names.map((n, i) => `t${i}: __type(name: "${n}") { inputFields { name type { name kind ofType { name kind } } } }`).join('\n')} }`;
const res = await fetch(`https://${vars.SHOPIFY_ADMIN_SHOP}/admin/api/2025-01/graphql.json`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': access_token },
  body: JSON.stringify({ query: q }),
});
const j = await res.json();
names.forEach((name, i) => {
  console.log(`\n== ${name} ==`);
  for (const f of j.data?.[`t${i}`]?.inputFields ?? []) {
    console.log(`  ${f.name}: ${f.type.name || (f.type.ofType ? `${f.type.kind} of ${f.type.ofType.name}` : f.type.kind)}`);
  }
});
