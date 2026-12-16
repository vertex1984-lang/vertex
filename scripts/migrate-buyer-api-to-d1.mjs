#!/usr/bin/env node
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const inputIndex = args.indexOf('--input');
const inputPath = inputIndex >= 0 ? args[inputIndex + 1] : '';
const baseIndex = args.indexOf('--base');
const baseUrl = (baseIndex >= 0 ? args[baseIndex + 1] : process.env.MIGRATION_BASE_URL || 'http://127.0.0.1:8788').replace(/\/$/, '');
const adminSecret = process.env.PAGES_ADMIN_API_SECRET || '';

async function cloudflare(path, options = {}) {
  const token = process.env.CF_API_TOKEN || '';
  if (!token) throw new Error('CF_API_TOKEN is required for KV export');
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  if (!response.ok) throw new Error(`Cloudflare API ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const contentType = response.headers.get('content-type') || '';
  return contentType.includes('application/json') ? response.json() : response.text();
}

async function readRemoteKv() {
  const accountId = process.env.CF_ACCOUNT_ID || '';
  const namespaceId = process.env.CF_KV_WISHLIST_ID || '';
  if (!accountId || !namespaceId) throw new Error('CF_ACCOUNT_ID and CF_KV_WISHLIST_ID are required for remote KV export');
  const root = `/accounts/${accountId}/storage/kv/namespaces/${namespaceId}`;
  const records = [];
  for (const prefix of ['wl:', 'cap:']) {
    let cursor = '';
    do {
      const query = new URLSearchParams({ prefix, limit: '1000', ...(cursor ? { cursor } : {}) });
      const page = await cloudflare(`${root}/keys?${query}`);
      if (page.success === false) throw new Error(JSON.stringify(page.errors));
      for (const item of page.result || []) {
        const value = await cloudflare(`${root}/values/${encodeURIComponent(item.name)}`);
        records.push({ key: item.name, value });
      }
      cursor = page.result_info?.next_cursor || '';
    } while (cursor);
  }
  return records;
}

function parseValue(value) {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

function fromKv(records) {
  const result = { wishlists: [], captures: [], reviews: [], notifySubscribes: [] };
  for (const item of records) {
    if (item.key.startsWith('wl:')) {
      const value = parseValue(item.value);
      result.wishlists.push({ customerId: item.key.slice(3), handles: value.handles || [], at: value.at });
    } else if (item.key.startsWith('cap:')) {
      const value = parseValue(item.value);
      const match = /^cap:([^:]+):(.+)$/.exec(item.key);
      result.captures.push({
        id: `kv-${createHash('sha256').update(item.key).digest('hex').slice(0, 40)}`,
        productId: value.productId || match?.[1],
        email: value.email || match?.[2],
        marketingConsent: value.marketingConsent === true,
        at: value.at,
      });
    }
  }
  return result;
}

const input = inputPath ? JSON.parse(fs.readFileSync(inputPath, 'utf8')) : fromKv(await readRemoteKv());
const source = Array.isArray(input) ? fromKv(input) : input;
const collections = {
  wishlists: Array.isArray(source.wishlists) ? source.wishlists : [],
  captures: Array.isArray(source.wishlistCaptures || source.captures) ? (source.wishlistCaptures || source.captures) : [],
  reviews: Array.isArray(source.reviews) ? source.reviews : [],
  subscriptions: Array.isArray(source.notifySubscribes || source.subscriptions) ? (source.notifySubscribes || source.subscriptions) : [],
};

console.log(JSON.stringify({
  mode: apply ? 'apply' : 'dry-run',
  wishlists: collections.wishlists.length,
  captures: collections.captures.length,
  reviews: collections.reviews.length,
  subscriptions: collections.subscriptions.length,
}, null, 2));

if (!apply) {
  console.log('Dry-run only. Use --apply with MIGRATION_ENABLED=1 on the target Pages service.');
  process.exit(0);
}

async function post(patch) {
  const response = await fetch(`${baseUrl}/api/admin/buyer-migration`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(adminSecret ? { 'x-admin-api-secret': adminSecret } : {}),
    },
    body: JSON.stringify(patch),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.ok !== true) throw new Error(`Migration API ${response.status}: ${body.error || 'unknown error'}`);
  return body;
}

for (const wishlist of collections.wishlists) {
  await post({ wishlists: [wishlist] });
}
for (const field of ['captures', 'reviews', 'subscriptions']) {
  const records = collections[field];
  for (let offset = 0; offset < records.length; offset += 100) {
    await post({ [field]: records.slice(offset, offset + 100) });
  }
}
console.log('Migration completed. Re-run is idempotent by legacy IDs and natural keys.');
