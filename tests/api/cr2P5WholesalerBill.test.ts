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

test('CR2-P5: Business QR buyer lookup, counter bill syncs to buyer purchases, and raw bill stays isolated', async () => {
  const ws = await loginSeededUser(baseUrl, db, '+919000000041', 'wholesaler');
  const shop = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');

  // 1. Shopkeeper fetches QR token -> wholesaler looks up buyer via OOKBIZ:<token>
  const qrRes = await api('/api/me/qr-token', {
    headers: { Authorization: `Bearer ${shop.accessToken}` },
  });
  assert.equal(qrRes.status, 200);
  const qrPayload = `OOKBIZ:${qrRes.json.data.tokenCode}`;

  const lookupRes = await api('/api/wholesale/buyer-lookup', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ws.accessToken}` },
    body: JSON.stringify({ qrToken: qrPayload }),
  });
  assert.equal(lookupRes.status, 200);
  const buyerShopId = lookupRes.json.data.buyerShopId as string;
  assert.ok(buyerShopId);

  const wsDash = await api('/api/wholesale/me/dashboard', {
    headers: { Authorization: `Bearer ${ws.accessToken}` },
  });
  const wsItem = wsDash.json.data.inventory[0];
  assert.ok(wsItem?.id);

  // 2. Create Counter Tax Bill -> visible in buyer's /api/shop/wholesale-orders
  const counterRes = await api('/api/wholesale/me/counter-bills', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ws.accessToken}` },
    body: JSON.stringify({
      buyerShopId,
      orderKind: 'counter',
      paymentMethod: 'upi',
      items: [{ invItemId: wsItem.id, qty: 2 }],
    }),
  });
  assert.equal(counterRes.status, 201);
  assert.equal(counterRes.json.data.orderKind, 'counter');
  assert.equal(counterRes.json.data.payState, 'paid');
  assert.ok(counterRes.json.data.invNo);

  // 3. Create Raw Memo (even with buyerShopId attached!) -> MUST NOT leak into buyer's purchases
  const rawRes = await api('/api/wholesale/me/counter-bills', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ws.accessToken}` },
    body: JSON.stringify({
      buyerShopId,
      rawBuyerName: 'Walk-in Kirana Cash',
      orderKind: 'raw',
      paymentMethod: 'cash',
      items: [{ invItemId: wsItem.id, qty: 1 }],
    }),
  });
  assert.equal(rawRes.status, 201);
  assert.equal(rawRes.json.data.orderKind, 'raw');
  assert.equal(rawRes.json.data.invNo, null);

  const buyerOrdersRes = await api('/api/shop/wholesale-orders', {
    headers: { Authorization: `Bearer ${shop.accessToken}` },
  });
  assert.equal(buyerOrdersRes.status, 200);
  const buyerOrderIds = new Set(buyerOrdersRes.json.data.orders.map((o: any) => o.id));
  assert.equal(buyerOrderIds.has(counterRes.json.data.orderId), true, 'Counter tax bill must appear in buyer purchases');
  assert.equal(buyerOrderIds.has(rawRes.json.data.orderId), false, 'Raw memo must be isolated from buyer purchases');
});
