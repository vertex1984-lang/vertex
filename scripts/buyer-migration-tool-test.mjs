#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const base = (process.env.BASE_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const adminSecret = process.env.PAGES_ADMIN_API_SECRET || 'buyer-test-admin-secret';
const migrationScript = fileURLToPath(new URL('./migrate-buyer-api-to-d1.mjs', import.meta.url));
const tempDir = fs.mkdtempSync(path.join(process.cwd(), '.wrangler', 'buyer-migration-tool-test-'));
const inputPath = path.join(tempDir, 'input.json');
const identityMapPath = path.join(tempDir, 'identity-map.json');
const customerId = 'gid://shopify/Customer/9001';
const mappedUid = '0123456789abcdef';
const unmappedUid = 'fedcba0987654321';
let passed = 0;

function ok(name) {
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

function runMigration(extraArgs, expectedStatus = 0) {
  const result = spawnSync(process.execPath, [
    migrationScript,
    '--input', inputPath,
    '--identity-map', identityMapPath,
    '--base', base,
    ...extraArgs,
  ], {
    cwd: process.cwd(),
    env: { ...process.env, PAGES_ADMIN_API_SECRET: adminSecret },
    encoding: 'utf8',
  });
  if (result.status !== expectedStatus) {
    console.error(result.stdout);
    console.error(result.stderr);
  }
  assert.equal(result.status, expectedStatus);
  return result.stdout ? JSON.parse(result.stdout) : null;
}

async function getCounts() {
  const response = await fetch(`${base}/api/admin/buyer-migration`, {
    headers: { 'x-admin-api-secret': adminSecret },
  });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  return body.counts;
}

async function sharedHandles(share) {
  const response = await fetch(`${base}/api/wishlist?share=${encodeURIComponent(share)}`);
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  return body.handles;
}

try {
  fs.writeFileSync(inputPath, JSON.stringify({
    wishlists: [
      { customerId, handles: ['a', 'b'], at: '2026-01-01T00:00:00Z' },
      { customerId: mappedUid, handles: ['b', 'c'], at: '2026-01-02T00:00:00Z' },
      { customerId: unmappedUid, handles: ['d'], at: '2026-01-03T00:00:00Z' },
      { customerId: 'legacy:owner', handles: ['e'], at: '2026-01-04T00:00:00Z' },
    ],
    captures: [{ id: 'capture-1', productId: 'a', email: 'buyer@example.invalid', marketingConsent: true, at: '2026-01-05T00:00:00Z' }],
    reviews: [{ id: 'review-1', handle: 'a', text: 'Migration test review', rating: 5, status: 'approved', at: '2026-01-06T00:00:00Z' }],
    subscriptions: [{ id: 'subscription-1', handle: 'a', email: 'buyer@example.invalid', at: '2026-01-07T00:00:00Z' }],
  }));
  fs.writeFileSync(identityMapPath, JSON.stringify({ [mappedUid]: customerId }));

  const dryRun = runMigration([]);
  assert.equal(dryRun.mode, 'dry-run');
  assert.equal(dryRun.canApply, false);
  assert.deepEqual(dryRun.identity, { shopifyCustomerId: 1, mappedUid: 1, unmappedUid: 1, otherCustomerId: 1 });
  assert.deepEqual(dryRun.expected, { wishlists: 2, wishlist_items: 4, captures: 1, reviews: 1, subscriptions: 1 });
  assert.deepEqual(dryRun.skipped, { wishlists: 1, wishlistItems: 1 });
  assert.equal(dryRun.mergedWishlistRecords, 1);
  assert.equal(dryRun.duplicateWishlistItems, 1);
  ok('dry-run classifies identities and reports merged, deduplicated and skipped records');

  runMigration(['--apply'], 1);
  const emptyCounts = await getCounts();
  assert.ok(Object.values(emptyCounts).every((count) => count === 0), JSON.stringify(emptyCounts));
  ok('apply refuses unmapped legacy uids before writing');

  const applied = runMigration(['--apply', '--skip-unmapped-uids']);
  assert.equal(applied.reconciliation.ok, true, JSON.stringify(applied.reconciliation));
  assert.equal(applied.reconciliation.receivedMatches, true);
  assert.equal(applied.reconciliation.deltasValid, true);
  assert.deepEqual(applied.delta, applied.expected);
  assert.deepEqual(applied.after, applied.expected);
  assert.deepEqual(await sharedHandles(customerId), ['a', 'b', 'c']);
  assert.deepEqual(await sharedHandles(unmappedUid), []);
  assert.deepEqual(await sharedHandles('legacy:owner'), ['e']);
  ok('mapped identities merge correctly and D1 deltas reconcile with source records');

  const repeated = runMigration(['--apply', '--skip-unmapped-uids']);
  assert.equal(repeated.reconciliation.ok, true, JSON.stringify(repeated.reconciliation));
  assert.ok(Object.values(repeated.delta).every((count) => count === 0), JSON.stringify(repeated.delta));
  assert.deepEqual(repeated.existingOrPreserved, repeated.expected);
  assert.deepEqual(repeated.after, applied.after);
  ok('repeat apply is idempotent and reports zero count growth');

  assert.equal(repeated.before.wishlists, 2);
  assert.equal(repeated.before.wishlist_items, 4);
  assert.equal(repeated.received.wishlist_items, 4);
  ok('before, received and after counts provide a complete migration audit trail');

  console.log(`All migration tool tests passed: ${passed}`);
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
