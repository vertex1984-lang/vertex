#!/usr/bin/env node
// 调试 debt/log 接口原始输出（一次性）
const BASE = 'http://127.0.0.1:8788';
const res = await fetch(`${BASE}/api/social/points-admin/debt?revenueBase=50`, { headers: { Origin: 'http://localhost:8788' } });
console.log('debt status:', res.status);
console.log((await res.text()).slice(0, 800));
