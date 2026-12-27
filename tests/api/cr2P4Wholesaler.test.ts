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

test('CR2-P4: Wholesaler analytics, order detail + buyerHistory, pickup-only edit rule (409 on delivery), and CSV export', async () => {
  const cust = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');
  const ws = await loginSeededUser(baseUrl, db, '+919000000041', 'wholesaler');
  const shop = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');

  // Role check on analytics
  const denyCust = await api('/api/wholesale/analytics?range=7d', {
    headers: { Authorization: `Bearer ${cust.accessToken}` },
  });
  assert.equal(denyCust.status, 403);

  for (const r of ['today', '7d', '30d', '90d'] as const) {
    const aRes = await api(`/api/wholesale/analytics?range=${r}`, {
      headers: { Authorization: `Bearer ${ws.accessToken}` },
    });
    assert.equal(aRes.status, 200);
    assert.equal(aRes.json.data.range, r);
    assert.ok(typeof aRes.json.data.revenuePaise === 'number');
    assert.ok(typeof aRes.json.data.aovPaise === 'number');
  }

  // Create a submitted online delivery order from shopkeeper -> wholesaler
  const shopMe = await api('/api/shop/me', {
    headers: { Authorization: `Bearer ${shop.accessToken}` },
  });
  const wsDash = await api('/api/wholesale/me/dashboard', {
    headers: { Authorization: `Bearer ${ws.accessToken}` },
  });
  const wsShopId = wsDash.json.data.shop.id;
  const minOrderPaise = Number(wsDash.json.data.shop.minOrderPaise || 0);
  const wsCatItem = wsDash.json.data.inventory[0];
  assert.ok(wsCatItem?.id, 'Need wholesale inventory item');
  const orderQty = Math.max(2, Math.ceil((minOrderPaise + 1000) / Math.max(1, wsCatItem.unitPaise)));

  const createRes = await api('/api/shop/wholesale-orders', {
    method: 'POST',
    headers: { Authorization: `Bearer ${shop.accessToken}` },
    body: JSON.stringify({
      wsShopId,
      buyerGstin: shopMe.json.data.shop.gstinCode || undefined,
      items: [{ invItemId: wsCatItem.id, qty: orderQty }],
    }),
  });
  assert.equal(createRes.status, 201, JSON.stringify(createRes.json));
  const orderId = (createRes.json.data.orderId || createRes.json.data.order?.id || createRes.json.data.id) as string;

  // Order detail includes buyerHistory
  const detailRes = await api(`/api/wholesale/me/orders/${orderId}`, {
    headers: { Authorization: `Bearer ${ws.accessToken}` },
  });
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.json.data.order.fulfillMode, 'delivery');
  assert.ok(detailRes.json.data.buyerHistory.totalOrders >= 1);

  // Delivery order line edit -> 409 WS_DELIVERY_EDIT_FORBIDDEN
  const lineId = detailRes.json.data.order.lines[0].id;
  const denyEdit = await api(`/api/wholesale/me/orders/${orderId}/lines`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ws.accessToken}` },
    body: JSON.stringify({ lines: [{ lineId, qty: 3 }] }),
  });
  assert.equal(denyEdit.status, 409);
  assert.equal(denyEdit.json.error.code, 'WS_DELIVERY_EDIT_FORBIDDEN');

  // Switch order to pickup (simulating pickup/counter order) -> line edit succeeds and updates totals
  await db('ws_order').where({ id: orderId }).update({ fulfill_mode: 'pickup' });
  const okEdit = await api(`/api/wholesale/me/orders/${orderId}/lines`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${ws.accessToken}` },
    body: JSON.stringify({ lines: [{ lineId, qty: orderQty + 2 }] }),
  });
  assert.equal(okEdit.status, 200);
  assert.ok(okEdit.json.data.totalPaise > detailRes.json.data.order.totalPaise);

  // CSV export returns text/csv and logs audit_event
  const csvRes = await api('/api/wholesale/orders/export', {
    headers: { Authorization: `Bearer ${ws.accessToken}` },
  });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.headers.get('content-type') || '', /text\/csv/);
  assert.match(csvRes.text, /order_no,inv_no,buyer_name/);
});
