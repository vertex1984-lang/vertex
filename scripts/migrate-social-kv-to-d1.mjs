#!/usr/bin/env node
import fs from 'node:fs';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const inputIndex = args.indexOf('--input');
const inputPath = inputIndex >= 0 ? args[inputIndex + 1] : '';
const baseIndex = args.indexOf('--base');
const baseUrl = baseIndex >= 0 ? args[baseIndex + 1] : process.env.MIGRATION_BASE_URL || 'http://127.0.0.1:8788';
const adminSecret = process.env.POINTS_ADMIN_SECRET || '';
const expiryMonths = Number(process.env.MIGRATION_EXPIRY_MONTHS || 12);
if (!Number.isInteger(expiryMonths) || expiryMonths < 1) throw new Error('MIGRATION_EXPIRY_MONTHS must be a positive integer');

function addMonths(timestamp, months) {
  const date = new Date(timestamp);
  const day = date.getUTCDate();
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.getTime();
}

function monthOf(timestamp) {
  const date = new Date(timestamp);
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function cloudflare(path, env, options = {}) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, ...(options.headers || {}) },
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || json.success === false) throw new Error(`Cloudflare API ${response.status}: ${JSON.stringify(json.errors || json).slice(0, 300)}`);
  return json;
}

async function cloudflareValue(path, env) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}` },
  });
  if (!response.ok) throw new Error(`Cloudflare KV value ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return response.text();
}

async function readRemoteKv() {
  const env = process.env;
  for (const key of ['CF_ACCOUNT_ID', 'CF_API_TOKEN', 'CF_KV_SOCIAL_ID']) {
    if (!env[key]) throw new Error(`${key} is required for remote KV export`);
  }
  const root = `/accounts/${env.CF_ACCOUNT_ID}/storage/kv/namespaces/${env.CF_KV_SOCIAL_ID}`;
  const records = [];
  for (const prefix of ['pointslog:', 'ent:']) {
    let cursor = '';
    do {
      const query = new URLSearchParams({ prefix, limit: '1000', ...(cursor ? { cursor } : {}) });
      const page = await cloudflare(`${root}/keys?${query}`, env);
      for (const item of page.result || []) {
        const value = await cloudflareValue(`${root}/values/${encodeURIComponent(item.name)}`, env);
        records.push({ key: item.name, value });
      }
      cursor = page.result_info?.next_cursor || '';
    } while (cursor);
  }
  return records;
}

function readInput(path) {
  if (!path) return null;
  const json = JSON.parse(fs.readFileSync(path, 'utf8'));
  if (Array.isArray(json)) return json;
  return Object.entries(json).map(([key, value]) => ({ key, value }));
}

function parseEntry(value) {
  const record = typeof value === 'string' ? JSON.parse(value) : value;
  if (!record || !Number.isInteger(record.delta) || record.delta === 0 || !Number.isFinite(record.ts)) {
    throw new Error('Invalid pointslog record');
  }
  return record;
}

function buildCustomer(customerId, entries) {
  entries.sort((a, b) => a.record.ts - b.record.ts || a.entryId.localeCompare(b.entryId));
  const lots = [];
  const ledger = [];
  const consumptions = [];
  const monthly = new Map();
  const anomalies = [];

  for (const { record, entryId } of entries) {
    const isAdmin = String(record.source || '').startsWith('admin:') || String(record.reason || '').startsWith('[admin:');
    const isRefund = /^Refund:/i.test(String(record.reason || ''));
    const kind = isAdmin ? 'admin_adjust' : record.delta > 0 ? (isRefund ? 'refund' : 'earn') : 'redeem';
    const ledgerId = `legacy:${customerId}:${entryId}`;
    ledger.push({
      id: ledgerId,
      kind,
      delta: record.delta,
      reason: String(record.reason || 'Legacy points'),
      action: record.action || kind,
      sourceId: entryId,
      referenceId: ledgerId,
      idempotencyKey: `legacy:${entryId}`,
      createdAt: record.ts,
    });
    const month = monthOf(record.ts);
    const usage = monthly.get(month) || { monthKey: month, earnedPoints: 0, redeemedCount: 0 };
    if (kind === 'earn') usage.earnedPoints += record.delta;
    if (kind === 'redeem') usage.redeemedCount += 1;
    monthly.set(month, usage);

    if (record.delta > 0) {
      lots.push({
        id: `lot:legacy:${customerId}:${entryId}`,
        action: record.action || (isAdmin ? 'admin_adjust' : isRefund ? 'refund' : 'legacy_earn'),
        sourceId: entryId,
        scopeId: record.scope || 'once',
        originalAmount: record.delta,
        remainingAmount: record.delta,
        earnedAt: record.ts,
        expiresAt: addMonths(record.ts, expiryMonths),
        _ledgerId: ledgerId,
      });
      continue;
    }
    if (isAdmin) continue;
    if (kind !== 'redeem') {
      anomalies.push(`${customerId.slice(0, 8)}: unsupported negative entry ${entryId}`);
      continue;
    }

    let needed = -record.delta;
    const available = lots
      .filter((lot) => lot.expiresAt > record.ts && lot.remainingAmount > 0)
      .sort((a, b) => a.expiresAt - b.expiresAt || a.earnedAt - b.earnedAt || a.id.localeCompare(b.id));
    for (const lot of available) {
      if (needed === 0) break;
      const amount = Math.min(needed, lot.remainingAmount);
      lot.remainingAmount -= amount;
      needed -= amount;
      consumptions.push({
        id: `consume:${lot.id}:${ledgerId}`,
        lotId: lot.id,
        ledgerEntryId: ledgerId,
        amount,
        createdAt: record.ts,
      });
    }
    if (needed > 0) anomalies.push(`${customerId.slice(0, 8)}: ${entryId} exceeds available lots by ${needed}`);
  }

  const now = Date.now();
  const adminDebt = ledger.filter((entry) => entry.kind === 'admin_adjust' && entry.delta < 0).reduce((sum, entry) => sum + entry.delta, 0);
  const balance = lots.filter((lot) => lot.expiresAt > now).reduce((sum, lot) => sum + lot.remainingAmount, 0) + adminDebt;
  return {
    customerId,
    lots: lots.map(({ _ledgerId, ...lot }) => lot),
    ledger,
    consumptions,
    monthly: [...monthly.values()],
    balance,
    anomalies,
  };
}

async function postBatch(customerId, patch) {
  const response = await fetch(`${baseUrl}/api/social/points-migration`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(adminSecret ? { 'x-points-admin-secret': adminSecret } : {}) },
    body: JSON.stringify({ customerId, lots: [], ledger: [], consumptions: [], monthly: [], ...patch }),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || json.ok !== true) throw new Error(`Migration API ${response.status}: ${json.error || 'unknown error'}`);
  return json;
}

async function importCustomer(customer) {
  let finalBalance = 0;
  for (const field of ['lots', 'ledger', 'consumptions', 'monthly']) {
    const records = customer[field];
    for (let offset = 0; offset < records.length; offset += 500) {
      const result = await postBatch(customer.customerId, { [field]: records.slice(offset, offset + 500) });
      finalBalance = result.balance;
    }
  }
  if (finalBalance !== customer.balance) {
    throw new Error(`${customer.customerId.slice(0, 8)} balance mismatch: expected ${customer.balance}, got ${finalBalance}`);
  }
  return finalBalance;
}

const input = readInput(inputPath);
const records = input || await readRemoteKv();
const byCustomer = new Map();
let skippedEntitlements = 0;
for (const item of records) {
  if (item.key.startsWith('ent:')) {
    skippedEntitlements += 1;
    continue;
  }
  const match = /^pointslog:([^:]+):(.+)$/.exec(item.key);
  if (!match) continue;
  const [, customerId, entryId] = match;
  const list = byCustomer.get(customerId) || [];
  list.push({ entryId, record: parseEntry(item.value) });
  byCustomer.set(customerId, list);
}

const customers = [...byCustomer.entries()].map(([customerId, entries]) => buildCustomer(customerId, entries));
const anomalies = customers.flatMap((customer) => customer.anomalies);
const report = {
  mode: apply ? 'apply' : 'dry-run',
  accounts: customers.length,
  pointsRecords: customers.reduce((sum, customer) => sum + customer.ledger.length, 0),
  lots: customers.reduce((sum, customer) => sum + customer.lots.length, 0),
  activePoints: customers.reduce((sum, customer) => sum + Math.max(0, customer.balance), 0),
  skippedEntitlements,
  anomalies,
};
console.log(JSON.stringify(report, null, 2));
for (const customer of customers) {
  console.log(`[${customer.anomalies.length ? 'REVIEW' : 'OK'}] ${customer.customerId.slice(0, 8)} balance=${customer.balance} lots=${customer.lots.length} ledger=${customer.ledger.length}`);
}

if (apply) {
  if (anomalies.length > 0) throw new Error('Resolve migration anomalies before --apply');
  for (const customer of customers) {
    const balance = await importCustomer(customer);
    console.log(`[IMPORTED] ${customer.customerId.slice(0, 8)} balance=${balance}`);
  }
  console.log('Migration completed with per-account balance verification.');
} else {
  console.log('Dry-run only. Re-run with --apply and MIGRATION_ENABLED=1 on the target Pages service to write D1.');
}
