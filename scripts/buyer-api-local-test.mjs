#!/usr/bin/env node
import assert from 'node:assert/strict';

const base = (process.env.BASE_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const adminSecret = process.env.PAGES_ADMIN_API_SECRET || 'buyer-test-admin-secret';
const pointsAdminSecret = process.env.POINTS_ADMIN_SECRET || 'buyer-test-points-secret';
const run = Date.now().toString(36);
const buyerA = 'local:buyer-a';
const buyerB = 'local:buyer-b';
let passed = 0;

async function api(path, { method = 'GET', body, token, admin = false, pointsAdmin = false, ip } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(admin ? { 'x-admin-api-secret': adminSecret } : {}),
      ...(pointsAdmin ? { 'x-points-admin-secret': pointsAdminSecret } : {}),
      ...(ip ? { 'cf-connecting-ip': ip } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  return { status: response.status, body: json };
}

function ok(name) {
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

if (process.env.RATE_LIMIT_ONLY === '1') {
  let last;
  for (let index = 0; index < 10; index += 1) {
    last = await api('/api/subscribe', {
      method: 'POST',
      ip: '203.0.113.10',
      body: { handle: `rate-${run}`, email: `rate-${index}-${run}@example.invalid`, requestId: `rate-${run}-${index}` },
    });
    assert.equal(last.status, 200, JSON.stringify(last.body));
  }
  const blocked = await api('/api/subscribe', {
    method: 'POST',
    ip: '203.0.113.10',
    body: { handle: `rate-${run}`, email: `rate-blocked-${run}@example.invalid`, requestId: `rate-${run}-blocked` },
  });
  assert.equal(blocked.status, 429, JSON.stringify(blocked.body));
  ok('public write rate limit returns 429 after 10 requests per IP/hour');
  console.log(`Rate-limit test passed: ${passed}`);
  process.exit(0);
}

let result = await api('/api/wishlist');
assert.equal(result.status, 401);
result = await api('/api/wishlist', { method: 'POST', body: { handles: [] } });
assert.equal(result.status, 401);
ok('wishlist rejects anonymous reads and writes');

const productA = `makimoo-TEST-${run}-A`;
const productB = `makimoo-TEST-${run}-B`;
const writes = await Promise.all(Array.from({ length: 20 }, () => api('/api/wishlist', {
  method: 'POST',
  token: buyerA,
  body: { handles: [productA, productB, productA.toLowerCase()] },
})));
assert.ok(writes.every((entry) => entry.status === 200 && entry.body.count === 2), JSON.stringify(writes.find((entry) => entry.status !== 200)?.body));
const shareId = writes[0].body.shareId;
assert.ok(shareId && !shareId.includes('buyer-a'));
ok('20 concurrent wishlist replacements keep two unique items');

result = await api('/api/wishlist', { token: buyerA });
assert.deepEqual(result.body.handles, [productA, productB]);
assert.equal(result.body.shareId, shareId);
result = await api('/api/wishlist', { token: buyerB });
assert.deepEqual(result.body.handles, []);
ok('buyer accounts are isolated');

result = await api(`/api/wishlist?share=${encodeURIComponent(shareId)}`);
assert.deepEqual(result.body.handles, [productA, productB]);
result = await api(`/api/wishlist?share=${encodeURIComponent(buyerA)}`);
assert.deepEqual(result.body.handles, [productA, productB]);
ok('random share ID and legacy customerId share links are read-only');

const incremental = Array.from({ length: 20 }, (_, index) => `makimoo-TEST-${run}-I${index}`);
const additions = await Promise.all(incremental.map((handle) => api('/api/wishlist', {
  method: 'POST',
  token: buyerA,
  ip: '198.51.100.20',
  body: { op: 'add', handle },
})));
assert.ok(additions.every((entry) => entry.status === 200 && entry.body.op === 'add' && entry.body.shareId === shareId), JSON.stringify(additions.find((entry) => entry.status !== 200)?.body));
result = await api('/api/wishlist', { token: buyerA });
assert.equal(result.body.handles.length, 22);
assert.deepEqual(new Set(result.body.handles), new Set([productA, productB, ...incremental]));
ok('20 concurrent incremental additions preserve every item');

result = await api('/api/wishlist', {
  method: 'POST',
  token: buyerA,
  ip: '198.51.100.21',
  body: { op: 'add', handle: productA.toLowerCase() },
});
assert.equal(result.status, 200, JSON.stringify(result.body));
assert.equal(result.body.count, 22);
assert.equal(result.body.shareId, shareId);
result = await api('/api/wishlist', { token: buyerA });
assert.equal(result.body.handles.length, 22);
ok('repeated case-insensitive additions are idempotent');

const buyerOnly = `makimoo-TEST-${run}-OTHER`;
result = await api('/api/wishlist', {
  method: 'POST',
  token: buyerB,
  ip: '198.51.100.22',
  body: { op: 'add', handle: buyerOnly },
});
assert.equal(result.status, 200, JSON.stringify(result.body));
for (let attempt = 0; attempt < 2; attempt += 1) {
  result = await api('/api/wishlist', {
    method: 'POST',
    token: buyerA,
    ip: '198.51.100.23',
    body: { op: 'remove', handle: productA },
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.op, 'remove');
  assert.equal(result.body.count, 21);
}
result = await api('/api/wishlist', { token: buyerA });
assert.equal(result.body.handles.length, 21);
assert.ok(!result.body.handles.includes(productA));
assert.ok(result.body.handles.includes(productB));
result = await api('/api/wishlist', { token: buyerB });
assert.deepEqual(result.body.handles, [buyerOnly]);
ok('incremental removals are idempotent and buyer accounts stay isolated');

result = await api('/api/wishlist', { method: 'POST', token: buyerA, body: { op: 'delete', handle: productB } });
assert.equal(result.status, 400);
result = await api('/api/wishlist', { method: 'POST', token: buyerA, body: { op: 'add', handle: productB, handles: [] } });
assert.equal(result.status, 400);
result = await api('/api/wishlist', { method: 'POST', token: buyerA, body: { op: 'add' } });
assert.equal(result.status, 400);
result = await api('/api/wishlist', { token: buyerA });
assert.equal(result.body.handles.length, 21);
ok('incremental input validation rejects invalid or mixed writes without mutation');

const maxHandles = Array.from({ length: 500 }, (_, index) => `p${index}`);
result = await api('/api/wishlist', {
  method: 'POST',
  token: 'local:buyer-c',
  ip: '198.51.100.24',
  body: { handles: maxHandles },
});
assert.equal(result.status, 200, JSON.stringify(result.body));
assert.equal(result.body.count, 500);
result = await api('/api/wishlist', {
  method: 'POST',
  token: 'local:buyer-c',
  ip: '198.51.100.24',
  body: { op: 'add', handle: 'p500' },
});
assert.equal(result.status, 400, JSON.stringify(result.body));
result = await api('/api/wishlist', {
  method: 'POST',
  token: 'local:buyer-c',
  ip: '198.51.100.24',
  body: { op: 'add', handle: 'p0' },
});
assert.equal(result.status, 200, JSON.stringify(result.body));
assert.equal(result.body.count, 500);
result = await api('/api/wishlist', { token: 'local:buyer-c' });
assert.equal(result.body.handles.length, 500);
assert.ok(!result.body.handles.includes('p500'));
ok('incremental additions enforce the 500-item limit while duplicate additions stay idempotent');

const reviewRequest = `review-${run}`;
result = await api('/api/reviews', {
  method: 'POST',
  body: { handle: productA, rating: 4.5, text: 'Invalid rating', requestId: `${reviewRequest}-invalid` },
});
assert.equal(result.status, 400);
const reviewResponses = await Promise.all(Array.from({ length: 20 }, () => api('/api/reviews', {
  method: 'POST',
  token: buyerA,
  body: {
    handle: productA,
    productTitle: 'Local test product',
    rating: 5,
    title: 'Reliable',
    text: 'Local D1 concurrent submission test.',
    author: 'Tester',
    requestId: reviewRequest,
  },
})));
assert.ok(reviewResponses.every((entry) => (entry.status === 200 || entry.status === 201) && entry.body.id), JSON.stringify(reviewResponses[0]));
assert.equal(new Set(reviewResponses.map((entry) => entry.body.id)).size, 1);
const reviewId = reviewResponses[0].body.id;
ok('20 concurrent review retries create one pending review');

result = await api('/api/admin/reviews');
assert.equal(result.status, 401);
result = await api('/api/admin/reviews', { admin: true });
assert.equal(result.status, 200);
const storedReviews = result.body.items.filter((item) => item.id === reviewId);
assert.equal(storedReviews.length, 1);
assert.equal(storedReviews[0].customerEmail, 'buyer-a@example.invalid');
result = await api('/api/admin/reviews', { method: 'PATCH', admin: true, body: { id: reviewId, action: 'approve', by: 'local-test' } });
assert.equal(result.body.review.status, 'approved');
assert.equal(result.body.couponGranted, false);
result = await api('/api/admin/reviews', { method: 'PUT', admin: true, body: { id: reviewId, couponFlag: true } });
assert.equal(result.body.review.couponFlag, true);
ok('protected admin review list, approval and coupon flag use D1');

const email = `buyer-${run}@example.invalid`;
const captureResponses = await Promise.all(Array.from({ length: 20 }, (_, index) => api('/api/wishlist-capture', {
  method: 'POST',
  body: { productId: productA, email, marketingConsent: true, requestId: `capture-${run}-${index}` },
})));
assert.ok(captureResponses.every((entry) => entry.status === 200 && entry.body.ok));
ok('20 concurrent wishlist captures remain idempotent');

const subscribeResponses = await Promise.all(Array.from({ length: 20 }, (_, index) => api('/api/subscribe', {
  method: 'POST',
  body: { handle: productA, email, marketingConsent: true, requestId: `subscribe-${run}-${index}` },
})));
assert.ok(subscribeResponses.every((entry) => entry.status === 200 && entry.body.ok && entry.body.granted === false));
const unsubscribeUrl = subscribeResponses[0].body.unsubscribeUrl;
assert.ok(unsubscribeUrl);
result = await api('/api/subscribe', {
  method: 'POST',
  body: { handle: productB, email, marketingConsent: true, requestId: `subscribe-${run}-second` },
});
assert.equal(result.status, 200);
result = await api('/api/admin/subscribe', { admin: true });
assert.equal(result.status, 200);
const matchingGroups = result.body.groups.filter((group) => group.handle === productA || group.handle === productB);
assert.equal(matchingGroups.reduce((sum, group) => sum + group.count, 0), 2);
ok('subscribe deduplicates by product/email and admin stats read D1');

const unsubscribe = new URL(unsubscribeUrl);
result = await api(`${unsubscribe.pathname}${unsubscribe.search}`, { method: 'POST', body: Object.fromEntries(unsubscribe.searchParams) });
assert.equal(result.status, 200);
result = await api('/api/admin/subscribe', { admin: true });
const remaining = result.body.groups.filter((group) => group.handle === productA || group.handle === productB);
assert.equal(remaining.length, 0);
result = await api('/api/admin/wishlist', { admin: true });
const captureGroup = result.body.captureGroups.find((group) => group.productId === productA);
assert.equal(captureGroup.emails.find((entry) => entry.email === email).status, 'unsubscribed');
ok('unsubscribe revokes product subscriptions and wishlist captures');

const legacy = {
  wishlists: [{ customerId: `legacy:${run}`, handles: [`legacy-${run}-a`, `legacy-${run}-b`], at: '2026-01-01T00:00:00Z' }],
  captures: [{ id: `legacy-capture-${run}`, productId: `legacy-${run}-a`, email: `legacy-${run}@example.invalid`, marketingConsent: true, at: '2026-01-02T00:00:00Z' }],
  reviews: [{ id: `legacy-review-${run}`, handle: `legacy-${run}-a`, text: 'Legacy review', rating: 4, status: 'approved', at: '2026-01-03T00:00:00Z' }],
  subscriptions: [{ id: `legacy-subscribe-${run}`, handle: `legacy-${run}-a`, email: `legacy-${run}@example.invalid`, at: '2026-01-04T00:00:00Z' }],
};
const migratedOnce = await api('/api/admin/buyer-migration', { method: 'POST', admin: true, body: legacy });
assert.equal(migratedOnce.status, 200, JSON.stringify(migratedOnce.body));
const migratedTwice = await api('/api/admin/buyer-migration', { method: 'POST', admin: true, body: legacy });
assert.equal(migratedTwice.status, 200, JSON.stringify(migratedTwice.body));
assert.deepEqual(migratedOnce.body.counts, migratedTwice.body.counts);
ok('legacy VPS/KV-shaped migration is repeatable without count growth');

result = await api('/api/admin/reviews', { method: 'DELETE', admin: true });
assert.equal(result.status, 400);
result = await api(`/api/admin/reviews?id=${encodeURIComponent(reviewId)}`, { method: 'DELETE', admin: true });
assert.equal(result.status, 200);
result = await api('/api/admin/reviews', { admin: true });
assert.equal(result.body.items.some((item) => item.id === reviewId), false);
ok('review deletion is a protected soft delete with audit retention');

result = await api('/api/admin/audit?limit=500', { admin: true });
assert.equal(result.status, 200);
assert.ok(result.body.items.some((item) => item.action === 'review.approve' && item.entityId === reviewId));
assert.ok(result.body.items.some((item) => item.action === 'migration.buyer_public_api'));
ok('public writes, moderation and migration have audit records');

result = await api('/api/social/points-admin', {
  method: 'POST',
  pointsAdmin: true,
  body: { op: 'log', uidOrEmail: 'gid://shopify/Customer/9001' },
});
assert.equal(result.status, 200, JSON.stringify(result.body));
assert.equal(result.body.uid, 'gid://shopify/Customer/9001');
ok('points admin ledger query accepts a unified Shopify customerId');

console.log(`All buyer API tests passed: ${passed}`);
