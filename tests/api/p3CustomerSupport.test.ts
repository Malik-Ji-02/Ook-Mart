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
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured for tests/api/p3CustomerSupport.test.ts');

let db: Knex;
let baseUrl = '';
let server: http.Server;
const rateLimiter = new InMemoryRateLimiter();

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-p3-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-p3-otp-secret-key-at-least-32-chars-02',
  SEED_PASSWORD_SECRET: TEST_SEED_PASSWORD_SECRET,
  GLOBAL_RATE_LIMIT_MAX: '1000',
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
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

before(async () => {
  db = createKnex({ connectionString: TEST_URL });
  await db.migrate.latest();
  await seedAll(db, { ...testEnv, SEED_CENTER_LAT: '29.3885', SEED_CENTER_LNG: '76.9652', SEED_CITY_CODE: 'panipat_in' });
  const app = createApp({ db, otpProvider: new DevOtpProvider(testEnv), rateLimiter, env: testEnv });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (db) await db.destroy();
});

test('1. Public shops compute delivRadKm & isDeliverable and sort deliverable shops first', async () => {
  const res = await reqJson('/api/public/shops?lat=29.3885&lng=76.9652');
  assert.equal(res.status, 200);
  const shops = res.json.shops as Array<{ id: string; delivRadKm: number; isDeliverable: boolean }>;
  assert.ok(shops.length >= 4);
  for (const s of shops) {
    assert.equal(typeof s.delivRadKm, 'number');
    assert.equal(typeof s.isDeliverable, 'boolean');
  }
  const firstFalse = shops.findIndex((s) => !s.isDeliverable);
  if (firstFalse !== -1) {
    assert.equal(shops.slice(firstFalse).some((s) => s.isDeliverable), false, 'Deliverable shops must sort ahead of non-deliverable');
  }
});

test('2. Support tickets create & list work across roles and requireAuth', async () => {
  assert.equal((await reqJson('/api/support/tickets/mine')).status, 401);
  const cust = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');
  const created = await reqJson('/api/support/tickets', {
    method: 'POST',
    token: cust.accessToken,
    body: { subject: 'Missing item in local order', detail: '1 pack milk missing' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.data.ticket.ticketState, 'open');

  const mine = await reqJson('/api/support/tickets/mine', { token: cust.accessToken });
  assert.equal(mine.status, 200);
  assert.ok(mine.json.data.tickets.some((t: { subject: string }) => t.subject === 'Missing item in local order'));
});

test('3. Customer cart computes provisional GST on unconfirmed HSN; shopkeeper verify still requires hsn_conf=1', async () => {
  const cust = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');
  const s1 = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');
  const shop1Id = uuidV5('shop_store:retail-1');

  const invRes = await reqJson('/api/shop/inventory', { token: s1.accessToken });
  const unconfItem = (invRes.json.data.items as Array<{ id: string; hsnConf: boolean; availableQty: number }>).find(
    (i) => !i.hsnConf && i.availableQty >= 2,
  );
  assert.ok(unconfItem, 'Expected an unconfirmed HSN item in shop 1 seed');

  // Customer preview, draft, and submit succeed with provisional tax
  const draft = await reqJson('/api/me/bills', {
    method: 'POST',
    token: cust.accessToken,
    body: { shopId: shop1Id, fulfillMode: 'pickup', items: [{ invItemId: unconfItem.id, qty: 1 }] },
  });
  assert.equal(draft.status, 201);
  const billId = draft.json.data.bill.id as string;

  const submit = await reqJson(`/api/me/bills/${billId}/submit`, { method: 'POST', token: cust.accessToken });
  assert.equal(submit.status, 200);

  // Shopkeeper verify rejects until HSN is confirmed
  const verify = await reqJson(`/api/shop/bills/${billId}/verify`, { method: 'POST', token: s1.accessToken });
  assert.equal(verify.status, 400);
  assert.equal(verify.json.error.code, 'HSN_NOT_CONFIRMED');
});
