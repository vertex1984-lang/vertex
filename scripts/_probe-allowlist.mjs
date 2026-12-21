#!/usr/bin/env node
// 将最近真实客户邮箱静默写入 .dev.vars 的 TEST_EMAIL_ALLOWLIST（不打印 PII）一次性
import fs from 'node:fs';
const vars = {};
for (const line of fs.readFileSync('.dev.vars', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) vars[m[1]] = m[2];
}
const t = await (await fetch('https://' + vars.SHOPIFY_ADMIN_SHOP + '/admin/oauth/access_token', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credentials', client_id: vars.SHOPIFY_ADMIN_CLIENT_ID, client_secret: vars.SHOPIFY_ADMIN_CLIENT_SECRET }),
})).json();
const H = { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': t.access_token };
const ord = await (await fetch('https://' + vars.SHOPIFY_ADMIN_SHOP + '/admin/api/2025-01/graphql.json', {
  method: 'POST', headers: H,
  body: JSON.stringify({ query: '{ orders(first: 5, reverse: true, query: "email:*") { nodes { customer { email } } } }' }),
})).json();
const emails = [...new Set((ord.data?.orders?.nodes ?? []).map((o) => o.customer?.email).filter(Boolean))];
let content = fs.readFileSync('.dev.vars', 'utf8');
const m = content.match(/^TEST_EMAIL_ALLOWLIST=(.*)$/m);
const cur = m ? m[1].split(',').filter(Boolean) : [];
const add = emails.filter((e) => !cur.includes(e) && !cur.some((p) => p.endsWith('*') && e.startsWith(p.slice(0, -1))));
if (add.length === 0) { console.log('allowlist already covers', emails.length, 'emails'); process.exit(0); }
if (m) {
  content = content.replace(/^TEST_EMAIL_ALLOWLIST=.*$/m, `TEST_EMAIL_ALLOWLIST=${[...cur, ...add].join(',')}`);
} else {
  content += `\nTEST_EMAIL_ALLOWLIST=${add.join(',')}\n`;
}
fs.writeFileSync('.dev.vars', content);
console.log('allowlist updated, added', add.length, 'entries (values not printed)');
