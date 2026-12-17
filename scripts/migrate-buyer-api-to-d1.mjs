#!/usr/bin/env node
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const skipUnmappedUids = args.includes('--skip-unmapped-uids');

function option(name, fallback = '') {
  const index = args.indexOf(name);
  return index >= 0 ? (args[index + 1] || '') : fallback;
}

const inputPath = option('--input');
const identityMapPath = option('--identity-map');
const baseUrl = option('--base', process.env.MIGRATION_BASE_URL || 'http://127.0.0.1:8788').replace(/\/$/, '');
const adminSecret = process.env.PAGES_ADMIN_API_SECRET || '';
const countFields = ['wishlists', 'wishlist_items', 'captures', 'reviews', 'subscriptions'];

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

function loadIdentityMap(path) {
  if (!path) return new Map();
  const input = JSON.parse(fs.readFileSync(path, 'utf8'));
  const entries = Array.isArray(input)
    ? input.map((entry) => [entry.uid, entry.customerId])
    : Array.isArray(input.mappings)
      ? input.mappings.map((entry) => [entry.uid, entry.customerId])
      : Object.entries(input);
  const mapping = new Map();
  for (const [rawUid, rawCustomerId] of entries) {
    const uid = String(rawUid || '').trim().toLowerCase();
    const customerId = String(rawCustomerId || '').trim();
    if (!/^[0-9a-f]{16}$/.test(uid)) throw new Error(`Identity map uid must be 16 hexadecimal characters: ${uid || '(empty)'}`);
    if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId)) throw new Error(`Identity map customerId must be a Shopify Customer GID for uid ${uid}`);
    if (mapping.has(uid) && mapping.get(uid) !== customerId) throw new Error(`Conflicting customerId mappings for uid ${uid}`);
    mapping.set(uid, customerId);
  }
  return mapping;
}

function normalizedHandle(value) {
  const handle = String(value || '').trim();
  if (!handle || handle.length > 200 || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(handle)) {
    throw new Error(`Invalid wishlist handle: ${handle || '(empty)'}`);
  }
  return handle;
}

function prepareWishlists(records, identityMap) {
  const identity = { shopifyCustomerId: 0, mappedUid: 0, unmappedUid: 0, otherCustomerId: 0 };
  const merged = new Map();
  let sourceItems = 0;
  let skippedItems = 0;
  let duplicateItems = 0;
  let migratableRecords = 0;

  for (const entry of records) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Wishlist entries must be objects');
    const sourceId = String(entry.customerId || entry.uid || '').trim();
    if (!sourceId) throw new Error('Every wishlist requires customerId or uid');
    if (!Array.isArray(entry.handles)) throw new Error(`Wishlist handles must be an array for ${sourceId}`);
    sourceItems += entry.handles.length;

    const mappedCustomerId = identityMap.get(sourceId.toLowerCase());
    let customerId = sourceId;
    let skipped = false;
    if (mappedCustomerId) {
      customerId = mappedCustomerId;
      identity.mappedUid += 1;
    } else if (/^gid:\/\/shopify\/Customer\/\d+$/.test(sourceId) || /^\d+$/.test(sourceId)) {
      identity.shopifyCustomerId += 1;
    } else if (/^[0-9a-f]{16}$/i.test(sourceId)) {
      identity.unmappedUid += 1;
      skipped = true;
    } else {
      identity.otherCustomerId += 1;
    }

    if (skipped) {
      skippedItems += entry.handles.length;
      continue;
    }
    migratableRecords += 1;
    const target = merged.get(customerId) || { customerId, handles: [], at: entry.at };
    const seen = new Set(target.handles.map((handle) => handle.toLowerCase()));
    for (const value of entry.handles) {
      const handle = normalizedHandle(value);
      const normalized = handle.toLowerCase();
      if (seen.has(normalized)) {
        duplicateItems += 1;
        continue;
      }
      seen.add(normalized);
      target.handles.push(handle);
    }
    if (target.handles.length > 500) throw new Error(`Merged wishlist exceeds 500 items for customer ${customerId}`);
    merged.set(customerId, target);
  }

  return {
    identity,
    records: [...merged.values()],
    sourceItems,
    skippedItems,
    duplicateItems,
    mergedRecords: migratableRecords - merged.size,
  };
}

function deduplicate(records, keyOf) {
  const unique = new Map();
  for (const entry of records) {
    const key = keyOf(entry);
    if (!key) throw new Error('Migration record is missing its natural key');
    if (!unique.has(key)) unique.set(key, entry);
  }
  return [...unique.values()];
}

const input = inputPath ? JSON.parse(fs.readFileSync(inputPath, 'utf8')) : fromKv(await readRemoteKv());
const source = Array.isArray(input) ? fromKv(input) : input;
const collections = {
  wishlists: Array.isArray(source.wishlists) ? source.wishlists : [],
  captures: Array.isArray(source.wishlistCaptures || source.captures) ? (source.wishlistCaptures || source.captures) : [],
  reviews: Array.isArray(source.reviews) ? source.reviews : [],
  subscriptions: Array.isArray(source.notifySubscribes || source.subscriptions) ? (source.notifySubscribes || source.subscriptions) : [],
};
const identityMap = loadIdentityMap(identityMapPath);
const wishlistPreparation = prepareWishlists(collections.wishlists, identityMap);
const prepared = {
  wishlists: wishlistPreparation.records,
  captures: deduplicate(collections.captures, (entry) => `${String(entry.productId || '').toLowerCase()}\n${String(entry.email || '').toLowerCase()}`),
  reviews: deduplicate(collections.reviews, (entry) => String(entry.id || '')),
  subscriptions: deduplicate(collections.subscriptions, (entry) => `${String(entry.handle || '').toLowerCase()}\n${String(entry.email || '').toLowerCase()}`),
};
const expected = {
  wishlists: prepared.wishlists.length,
  wishlist_items: prepared.wishlists.reduce((sum, entry) => sum + entry.handles.length, 0),
  captures: prepared.captures.length,
  reviews: prepared.reviews.length,
  subscriptions: prepared.subscriptions.length,
};
const report = {
  mode: apply ? 'apply' : 'dry-run',
  identityMapEntries: identityMap.size,
  identity: wishlistPreparation.identity,
  source: {
    wishlists: collections.wishlists.length,
    wishlistItems: wishlistPreparation.sourceItems,
    captures: collections.captures.length,
    reviews: collections.reviews.length,
    subscriptions: collections.subscriptions.length,
  },
  expected,
  skipped: {
    wishlists: wishlistPreparation.identity.unmappedUid,
    wishlistItems: wishlistPreparation.skippedItems,
  },
  mergedWishlistRecords: wishlistPreparation.mergedRecords,
  duplicateWishlistItems: wishlistPreparation.duplicateItems,
};

if (!apply) {
  console.log(JSON.stringify({
    ...report,
    canApply: wishlistPreparation.identity.unmappedUid === 0 || skipUnmappedUids,
    note: 'Dry-run only. Unmapped legacy uids require --identity-map or explicit --skip-unmapped-uids.',
  }, null, 2));
  process.exit(0);
}

if (wishlistPreparation.identity.unmappedUid > 0 && !skipUnmappedUids) {
  throw new Error(`Found ${wishlistPreparation.identity.unmappedUid} unmapped legacy uid wishlist(s). Provide --identity-map or explicitly use --skip-unmapped-uids.`);
}

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(adminSecret ? { 'x-admin-api-secret': adminSecret } : {}),
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.ok !== true) throw new Error(`Migration API ${response.status}: ${body.error || 'unknown error'}`);
  return body;
}

async function getCounts() {
  const body = await request('/api/admin/buyer-migration');
  return body.counts;
}

async function post(patch) {
  return request('/api/admin/buyer-migration', { method: 'POST', body: JSON.stringify(patch) });
}

const before = await getCounts();
const received = { wishlists: 0, wishlist_items: 0, captures: 0, reviews: 0, subscriptions: 0 };

function collectReceived(body) {
  received.wishlists += Number(body.received?.wishlists || 0);
  received.wishlist_items += Number(body.received?.wishlistItems || 0);
  received.captures += Number(body.received?.captures || 0);
  received.reviews += Number(body.received?.reviews || 0);
  received.subscriptions += Number(body.received?.subscriptions || 0);
}

for (const wishlist of prepared.wishlists) {
  collectReceived(await post({ wishlists: [wishlist] }));
}
for (const field of ['captures', 'reviews', 'subscriptions']) {
  const records = prepared[field];
  for (let offset = 0; offset < records.length; offset += 100) {
    collectReceived(await post({ [field]: records.slice(offset, offset + 100) }));
  }
}

const after = await getCounts();
const delta = {};
const existingOrPreserved = {};
for (const field of countFields) {
  delta[field] = Number(after?.[field] || 0) - Number(before?.[field] || 0);
  existingOrPreserved[field] = expected[field] - delta[field];
}
const receivedMatches = countFields.every((field) => received[field] === expected[field]);
const deltasValid = countFields.every((field) => delta[field] >= 0 && delta[field] <= expected[field]);
const reconciled = receivedMatches && deltasValid;
console.log(JSON.stringify({
  ...report,
  before,
  received,
  after,
  delta,
  existingOrPreserved,
  reconciliation: {
    ok: reconciled,
    receivedMatches,
    deltasValid,
    note: 'existingOrPreserved includes records already present in D1 and unsubscribe states intentionally preserved.',
  },
}, null, 2));
if (!reconciled) process.exitCode = 1;
