#!/usr/bin/env node
/**
 * Shopify webhook 订阅注册（R7/R8，部署后在生产地址执行一次）。
 * 用法：node scripts/webhook-register.mjs <base>
 *   base 例：https://makimoohome.com；凭证从 .dev.vars 读取，SHOPIFY_WEBHOOK_SECRET 用于校验配置完整性。
 * 订阅：ORDERS_PAID、ORDERS_CANCELLED、REFUNDS_CREATE → {base}/api/webhooks/orders
 * 幂等：重复创建同 topic+address 会返回 userError（可忽略/换 address 前先查）。
 */
import fs from 'node:fs';
const [base = ''] = process.argv.slice(2);
if (!base) {
  console.log('用法：node scripts/webhook-register.mjs <base>');
  process.exit(1);
}
const vars = {};
for (const line of fs.readFileSync('.dev.vars', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) vars[m[1]] = m[2];
}
if (!vars.SHOPIFY_ADMIN_SHOP || !vars.SHOPIFY_ADMIN_CLIENT_ID || !vars.SHOPIFY_ADMIN_CLIENT_SECRET || !vars.SHOPIFY_WEBHOOK_SECRET) {
  console.error('.dev.vars 需完整配置 SHOPIFY_ADMIN_SHOP/CLIENT_ID/CLIENT_SECRET 与 SHOPIFY_WEBHOOK_SECRET');
  process.exit(1);
}
const t = await (await fetch('https://' + vars.SHOPIFY_ADMIN_SHOP + '/admin/oauth/access_token', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ grant_type: 'client_credentials', client_id: vars.SHOPIFY_ADMIN_CLIENT_ID, client_secret: vars.SHOPIFY_ADMIN_CLIENT_SECRET }),
})).json();
const H = { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': t.access_token };
const address = `${base.replace(/\/$/, '')}/api/webhooks/orders`;
for (const topic of ['ORDERS_PAID', 'ORDERS_CANCELLED', 'REFUNDS_CREATE']) {
  const res = await (await fetch('https://' + vars.SHOPIFY_ADMIN_SHOP + '/admin/api/2025-01/graphql.json', {
    method: 'POST', headers: H,
    body: JSON.stringify({
      query: `mutation($topic: WebhookSubscriptionTopic!, $w: WebhookSubscriptionInput!) { webhookSubscriptionCreate(topic: $topic, webhookSubscription: $w) { userErrors { field message } webhookSubscription { id } } }`,
      variables: { topic, w: { callbackUrl: address, format: 'JSON' } },
    }),
  })).json();
  console.log(topic, '→', JSON.stringify(res.data?.webhookSubscriptionCreate ?? res));
}
console.log('\n记得：CF Pages env 配 SHOPIFY_WEBHOOK_SECRET = 同一 API secret key（处理器 HMAC 校验用）。');
