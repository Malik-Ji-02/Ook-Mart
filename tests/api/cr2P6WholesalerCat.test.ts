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

test('CR2-P6: Wholesaler catalogue edit (selling_unit, retail_units_per_unit, min_order_qty) & enrichment-status', async () => {
  const ws = await loginSeededUser(baseUrl, db, '+919000000041', 'wholesaler');
  const shop = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');

  const enrichRes = await api('/api/catalog/enrichment-status', {
    headers: { Authorization: `Bearer ${ws.accessToken}` },
  });
  assert.equal(enrichRes.status, 200);
  assert.equal(typeof enrichRes.json.data.completedCount, 'number');

  const dash = await api('/api/wholesale/me/dashboard', {
    headers: { Authorization: `Bearer ${ws.accessToken}` },
  });
  const item = dash.json.data.inventory[0];
  assert.ok(item?.id);

  // Update sellingUnit, retailUnitsPerUnit, minOrderQty
  const patchRes = await api(`/api/wholesale/me/catalogue/${item.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ws.accessToken}` },
    body: JSON.stringify({ sellingUnit: 'case', retailUnitsPerUnit: 12, minOrderQty: 2 }),
  });
  assert.equal(patchRes.status, 200);
  assert.equal(patchRes.json.data.sellingUnit, 'case');
  assert.equal(patchRes.json.data.retailUnitsPerUnit, 12);
  assert.equal(patchRes.json.data.minOrderQty, 2);

  // Retail shopkeeper trying qty < minOrderQty gets 400 MIN_ITEM_QTY_NOT_MET
  const wsId = dash.json.data.shop.id;
  const shopMe = await api('/api/shop/me', { headers: { Authorization: `Bearer ${shop.accessToken}` } });
  const badOrd = await api('/api/shop/wholesale-orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${shop.accessToken}` },
    body: JSON.stringify({
      wsShopId: wsId,
      buyerGstin: shopMe.json.data.shop.gstinCode || undefined,
      items: [{ invItemId: item.id, qty: 1 }],
    }),
  });
  assert.equal(badOrd.status, 400);
  assert.equal(badOrd.json.error.code, 'MIN_ITEM_QTY_NOT_MET');

  // Restore minOrderQty = 1 for smoke stability
  await api(`/api/wholesale/me/catalogue/${item.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ws.accessToken}` },
    body: JSON.stringify({ minOrderQty: 1 }),
  });
});
