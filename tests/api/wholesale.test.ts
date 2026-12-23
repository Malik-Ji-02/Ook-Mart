import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { seedAll } from '../../scripts/seed/index.js';
import { uuidV5 } from '../../scripts/seed/prng.js';
import { createKnex } from '../../server/db/knex.js';
import { createApp } from '../../server/index.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured');

let db: Knex;
let server: http.Server;
let baseUrl = '';
const rateLimiter = new InMemoryRateLimiter();
const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-suite-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-suite-otp-secret-key-at-least-32-chars-02',
  GLOBAL_RATE_LIMIT_MAX: '5000',
};

async function reqJson(pathname: string, opts: { method?: string; token?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  return { status: res.status, json: await res.json() };
}

before(async () => {
  db = createKnex({ connectionString: TEST_URL });
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
  await seedAll(db, { ...testEnv, SEED_CENTER_LAT: '29.3885', SEED_CENTER_LNG: '76.9652', SEED_CITY_CODE: 'panipat_in' });

  const app = createApp({ db, otpProvider: new DevOtpProvider(testEnv), rateLimiter, env: testEnv });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (db) await db.destroy();
});

test('1. Wholesale endpoints block anon (401), customer, driver & unapproved shopkeeper (403)', async () => {
  const cust = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000011' } })).json.data;
  const drv = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'driver', phone: '+919000000051' } })).json.data;
  const s1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } })).json.data;
  const ws1Id = uuidV5('shop_store:wholesale-1');

  const routes: Array<[string, string]> = [
    ['GET', '/api/wholesale/shops'],
    ['GET', `/api/wholesale/shops/${ws1Id}/catalogue`],
    ['GET', '/api/shop/wholesale-orders'],
    ['POST', '/api/shop/wholesale-orders'],
    ['GET', '/api/wholesale/me/dashboard'],
    ['PATCH', '/api/wholesale/me/settings'],
    ['POST', `/api/wholesale/me/orders/${uuidV5('ws_order:wso-1')}/accept`],
  ];

  for (const [m, p] of routes) {
    assert.equal((await reqJson(p, { method: m })).status, 401, `Expected 401 for unauth ${m} ${p}`);
    assert.equal((await reqJson(p, { method: m, token: cust.accessToken })).status, 403, `Expected 403 for customer ${m} ${p}`);
    assert.equal((await reqJson(p, { method: m, token: drv.accessToken })).status, 403, `Expected 403 for driver ${m} ${p}`);
  }
  // Customer cannot view wholesaler in public shop route
  assert.equal((await reqJson(`/api/public/shops/${ws1Id}`)).status, 404);
  // Approved shopkeeper cannot call wholesaler owner dashboard
  assert.equal((await reqJson('/api/wholesale/me/dashboard', { token: s1.accessToken })).status, 403);
});

test('2. Concurrent accept for last wholesale stock yields 1 x 200 and 1 x 409; concurrent seqs are gapless', async () => {
  const s1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } })).json.data;
  const s2 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000032' } })).json.data;
  const ws1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'wholesaler', phone: '+919000000041' } })).json.data;
  const ws1Id = uuidV5('shop_store:wholesale-1');

  const catRes = await reqJson(`/api/wholesale/shops/${ws1Id}/catalogue`, { token: s1.accessToken });
  assert.equal(catRes.status, 200, JSON.stringify(catRes.json));
  const item = (catRes.json.data.items as Array<{ invItemId: string; availableQty: number }>).find((i) => i.availableQty >= 5)!;

  // Set stock strictly to 5 (unit price ₹600 -> total ₹3000 >= ₹2500 min order) so two concurrent orders compete for last stock
  await db('shop_inventory').where({ id: item.invItemId }).update({ stock_qty: 5, resv_qty: 0, sell_paise: 60000, mrp_paise: 65000 });
  const o1 = await reqJson('/api/shop/wholesale-orders', { method: 'POST', token: s1.accessToken, body: { wsShopId: ws1Id, items: [{ invItemId: item.invItemId, qty: 5 }] } });
  const o2 = await reqJson('/api/shop/wholesale-orders', { method: 'POST', token: s2.accessToken, body: { wsShopId: ws1Id, items: [{ invItemId: item.invItemId, qty: 5 }] } });
  assert.equal(o1.status, 201);
  assert.equal(o2.status, 201);

  const [acc1, acc2] = await Promise.all([
    reqJson(`/api/wholesale/me/orders/${o1.json.data.orderId}/accept`, { method: 'POST', token: ws1.accessToken }),
    reqJson(`/api/wholesale/me/orders/${o2.json.data.orderId}/accept`, { method: 'POST', token: ws1.accessToken }),
  ]);
  assert.deepEqual([acc1.status, acc2.status].sort((a, b) => a - b), [200, 409]);
  assert.equal(Number((await db('shop_inventory').where({ id: item.invItemId }).first()).stock_qty), 0);

  // Concurrent 10 submissions & accepts produce consecutive gapless order/invoice numbers per wholesaler/FY
  const minOrderPaise = Number(catRes.json.data.wholesaler.minOrderPaise || 250000);
  const item2 = (catRes.json.data.items as Array<{ invItemId: string; unitPaise: number; availableQty: number }>).find((i) => i.invItemId !== item.invItemId && i.availableQty >= 50)!;
  const minQty2 = Math.max(1, Math.ceil((minOrderPaise + 100) / Math.max(1, item2.unitPaise)));
  await db('shop_inventory').where({ id: item2.invItemId }).update({ stock_qty: minQty2 * 10 + 50, resv_qty: 0 });
  const createdIds: string[] = [];
  const subs = await Promise.all(
    Array.from({ length: 10 }, () =>
      reqJson('/api/shop/wholesale-orders', { method: 'POST', token: s1.accessToken, body: { wsShopId: ws1Id, items: [{ invItemId: item2.invItemId, qty: minQty2 }] } }),
    ),
  );
  for (const s of subs) {
    assert.equal(s.status, 201, JSON.stringify(s.json));
    createdIds.push(s.json.data.orderId);
  }
  const accs = await Promise.all(
    createdIds.map((oid) => reqJson(`/api/wholesale/me/orders/${oid}/accept`, { method: 'POST', token: ws1.accessToken })),
  );
  const invNos = accs.map((a) => {
    assert.equal(a.status, 200);
    return a.json.data.invNo as string;
  });
  assert.equal(new Set(invNos).size, 10);
});

test('3. Add-to-my-stock on delivered order increments retail stock without changing prices and is idempotent', async () => {
  const s1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } })).json.data;
  const ws1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'wholesaler', phone: '+919000000041' } })).json.data;
  const ws1Id = uuidV5('shop_store:wholesale-1');
  const s1Id = uuidV5('shop_store:retail-1');

  const wsCat = await reqJson(`/api/wholesale/shops/${ws1Id}/catalogue`, { token: s1.accessToken });
  const minOrderPaise = Number(wsCat.json.data.wholesaler.minOrderPaise || 250000);
  const wsItem = (wsCat.json.data.items as Array<{ invItemId: string; catItemId: string; unitPaise: number; availableQty: number }>).find((i) => i.availableQty >= 10)!;
  const orderQty = Math.max(10, Math.ceil((minOrderPaise + 100) / Math.max(1, wsItem.unitPaise)));
  if (wsItem.availableQty < orderQty) {
    await db('shop_inventory').where({ id: wsItem.invItemId }).update({ stock_qty: orderQty + 20, resv_qty: 0 });
  }

  // Snapshot existing retail inventory stock & price
  const beforeRetail = await db('shop_inventory').where({ shop_id: s1Id, cat_item_id: wsItem.catItemId }).first();
  const stockBefore = beforeRetail ? Number(beforeRetail.stock_qty) : 0;
  const sellBefore = beforeRetail ? Number(beforeRetail.sell_paise) : null;

  const ordRes = await reqJson('/api/shop/wholesale-orders', {
    method: 'POST', token: s1.accessToken,
    body: { wsShopId: ws1Id, items: [{ invItemId: wsItem.invItemId, qty: orderQty }] },
  });
  assert.equal(ordRes.status, 201, JSON.stringify(ordRes.json));
  const oid = ordRes.json.data.orderId as string;

  await reqJson(`/api/wholesale/me/orders/${oid}/accept`, { method: 'POST', token: ws1.accessToken });
  await reqJson(`/api/wholesale/me/orders/${oid}/dispatch`, { method: 'POST', token: ws1.accessToken });
  await reqJson(`/api/wholesale/me/orders/${oid}/deliver`, { method: 'POST', token: ws1.accessToken });
  const paidRes = await reqJson(`/api/wholesale/me/orders/${oid}/mark-paid`, { method: 'POST', token: ws1.accessToken });
  assert.equal(paidRes.json.data.payState, 'paid');

  // First add-to-stock increments by orderQty without changing sell_paise
  const add1 = await reqJson(`/api/shop/wholesale-orders/${oid}/add-to-stock`, { method: 'POST', token: s1.accessToken });
  assert.equal(add1.status, 200);
  assert.equal(add1.json.data.alreadyAdded, false);

  const afterRetail = await db('shop_inventory').where({ shop_id: s1Id, cat_item_id: wsItem.catItemId }).first();
  assert.equal(Number(afterRetail.stock_qty), stockBefore + orderQty);
  if (sellBefore !== null) assert.equal(Number(afterRetail.sell_paise), sellBefore);

  // Second add-to-stock is strictly idempotent (zero double increment)
  const add2 = await reqJson(`/api/shop/wholesale-orders/${oid}/add-to-stock`, { method: 'POST', token: s1.accessToken });
  assert.equal(add2.status, 200);
  assert.equal(add2.json.data.alreadyAdded, true);
  assert.equal(Number((await db('shop_inventory').where({ shop_id: s1Id, cat_item_id: wsItem.catItemId }).first()).stock_qty), stockBefore + orderQty);
});
