#!/usr/bin/env node
/**
 * Shopify webhook 订阅注册（R7/R8，部署后在生产地址执行一次）。
 * 用法：node scripts/webhook-register.mjs <productionBase> [API secret key]
 *   productionBase 例：https://makimoohome.com；secret = 应用 API Secret key（webhook 签名验证用，会同时写入 CF env SHOPIFY_WEBHOOK_SECRET）。
 * 订阅：orders/paid、orders/cancelled、orders/refunded → {productionBase}/api/webhooks/orders
 * 幂等：重复创建同 topic+address 会返回 userError（可忽略/换 address 前先查）。
 */
import fs from 'node:fs';
const [base = '', secret = ''] = process.argv.slice(2);
if (!base || !secret) {
  console.log('用法：node scripts/webhook-register.mjs <productionBase> <apiSecretKey>');
  process.exit(1);
}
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
const address = `${base.replace(/\/$/, '')}/api/webhooks/orders`;
for (const topic of ['orders/paid', 'orders/cancelled', 'orders/refunded']) {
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
