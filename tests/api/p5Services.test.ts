import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { seedAll } from '../../scripts/seed/index.js';
import { createKnex } from '../../server/db/knex.js';
import { createApp } from '../../server/index.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured for tests/api/p5Services.test.ts');

let db: Knex;
let baseUrl = '';
let server: http.Server;
const rateLimiter = new InMemoryRateLimiter();

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-p5-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-p5-otp-secret-key-at-least-32-chars-02',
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
  const app = createApp({ db, env: testEnv, otpProvider: new DevOtpProvider(testEnv), rateLimiter });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db.destroy();
});

test('P5: public service categories (20) & services list, plus customer request -> shopkeeper accept/complete', async () => {
  const catsRes = await reqJson('/api/public/service-categories');
  assert.equal(catsRes.status, 200);
  assert.equal(catsRes.json.data.categories.length, 20);

  const svcsRes = await reqJson('/api/public/services');
  assert.equal(svcsRes.status, 200);
  assert.ok(svcsRes.json.data.services.length >= 3);
  const firstSvc = svcsRes.json.data.services[0];

  const cust = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');
  const shop = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');

  // Shopkeeper creates a service
  const createSvc = await reqJson('/api/shop/services', {
    method: 'POST',
    token: shop.accessToken,
    body: { catId: catsRes.json.data.categories[0].id, title: 'Emergency Tap Fix', pricePaise: 15000, priceUnit: 'per visit' },
  });
  assert.equal(createSvc.status, 201);
  const ownedSvc = createSvc.json.data.service;

  // Customer creates a service request against shop_01's service
  const reqCreate = await reqJson('/api/me/service-requests', {
    method: 'POST',
    token: cust.accessToken,
    body: {
      shopId: ownedSvc.shopId,
      catId: ownedSvc.catId,
      serviceId: ownedSvc.id,
      noteText: 'Kitchen sink leaking',
      prefSlot: 'Tomorrow 10 AM',
      addrLine: 'Sector 12, Panipat',
    },
  });
  assert.equal(reqCreate.status, 201);
  const reqId = reqCreate.json.data.request.id;

  // Customer cannot transition to accepted (403/409)
  const badCust = await reqJson(`/api/shop/service-requests/${reqId}/transition`, {
    method: 'POST',
    token: cust.accessToken,
    body: { toState: 'accepted' },
  });
  assert.equal(badCust.status, 403);

  // Shopkeeper accepts & completes
  const acc = await reqJson(`/api/shop/service-requests/${reqId}/transition`, {
    method: 'POST',
    token: shop.accessToken,
    body: { toState: 'accepted', shopNote: 'Technician assigned' },
  });
  assert.equal(acc.status, 200);
  assert.equal(acc.json.data.request.reqState, 'accepted');

  const comp = await reqJson(`/api/shop/service-requests/${reqId}/transition`, {
    method: 'POST',
    token: shop.accessToken,
    body: { toState: 'completed' },
  });
  assert.equal(comp.status, 200);
  assert.equal(comp.json.data.request.reqState, 'completed');
});
