import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../../server/index.js';
import { createKnex } from '../../server/db/knex.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  DATABASE_URL: process.env.TEST_DATABASE_URL || process.env.DATABASE_URL,
  SEED_PASSWORD_SECRET: process.env.SEED_PASSWORD_SECRET || TEST_SEED_PASSWORD_SECRET,
  JWT_SECRET: process.env.JWT_SECRET || 'test-jwt-secret-for-suite',
  OTP_HMAC_SECRET: process.env.OTP_HMAC_SECRET || 'test-otp-secret-for-suite',
};

const db = createKnex(testEnv);
const rateLimiter = new InMemoryRateLimiter();
const app = createApp({ db, otpProvider: new DevOtpProvider(testEnv), rateLimiter, env: testEnv });

let server: http.Server;
let baseUrl = '';

async function api(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* raw */ }
  return { status: res.status, headers: res.headers, json, text };
}

test.before(async () => {
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db.destroy();
});

test('CR2-P7: Counter bill auto-stocks qty * retail_units_per_unit and creates new SKUs as inactive (needs_price)', async () => {
  const ws = await loginSeededUser(baseUrl, db, '+919000000041', 'wholesaler');
  const shop = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');

  const shopMe = await api('/api/shop/me', { headers: { Authorization: `Bearer ${shop.accessToken}` } });
  const buyerShopId = shopMe.json.data.shop.id as string;

  const wsDash = await api('/api/wholesale/me/dashboard', { headers: { Authorization: `Bearer ${ws.accessToken}` } });
  const wsItem = wsDash.json.data.inventory[0];
  assert.ok(wsItem?.id);

  // Set retail_units_per_unit = 6 on wsItem and delete any existing retail row for that SKU so we test new inactive SKU creation
  await api(`/api/wholesale/me/catalogue/${wsItem.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ws.accessToken}` },
    body: JSON.stringify({ retailUnitsPerUnit: 6, stockQty: Math.max(20, wsItem.stockQty) }),
  });
  const existingRetail = await db('shop_inventory').where({ shop_id: buyerShopId, cat_item_id: wsItem.catItemId }).first();
  if (existingRetail) {
    // Use another SKU if this SKU already has bill lines; otherwise clear or assert increment
    const qtyBefore = Number(existingRetail.stock_qty);
    const counterRes = await api('/api/wholesale/me/counter-bills', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ws.accessToken}` },
      body: JSON.stringify({ buyerShopId, orderKind: 'counter', paymentMethod: 'cash', items: [{ invItemId: wsItem.id, qty: 2 }] }),
    });
    assert.equal(counterRes.status, 201);
    const afterRetail = await db('shop_inventory').where({ shop_id: buyerShopId, cat_item_id: wsItem.catItemId }).first();
    assert.equal(Number(afterRetail.stock_qty), qtyBefore + 12);
  }

  // Test fresh SKU without retail row -> created with is_active = 0 (needs_price)
  const retailCatSet = new Set(
    (await db('shop_inventory').where({ shop_id: buyerShopId }).select('cat_item_id')).map((r) => String(r.cat_item_id)),
  );
  const unstockedWsItem = wsDash.json.data.inventory.find((x: any) => !retailCatSet.has(x.catItemId));
  if (unstockedWsItem) {
    await api(`/api/wholesale/me/catalogue/${unstockedWsItem.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${ws.accessToken}` },
      body: JSON.stringify({ retailUnitsPerUnit: 5, stockQty: Math.max(10, unstockedWsItem.stockQty) }),
    });
    const resNew = await api('/api/wholesale/me/counter-bills', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ws.accessToken}` },
      body: JSON.stringify({ buyerShopId, orderKind: 'counter', paymentMethod: 'cash', items: [{ invItemId: unstockedWsItem.id, qty: 3 }] }),
    });
    assert.equal(resNew.status, 201);
    const newRow = await db('shop_inventory').where({ shop_id: buyerShopId, cat_item_id: unstockedWsItem.catItemId }).first();
    assert.ok(newRow);
    assert.equal(Number(newRow.stock_qty), 15);
    assert.equal(Number(newRow.is_active), 0, 'New auto-stocked SKU must start inactive (needs_price)');
  }

  // Restore retailUnitsPerUnit = 1 on wsItem for smoke stability
  await api(`/api/wholesale/me/catalogue/${wsItem.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ws.accessToken}` },
    body: JSON.stringify({ retailUnitsPerUnit: 1 }),
  });
});
