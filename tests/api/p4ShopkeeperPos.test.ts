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
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured for tests/api/p4ShopkeeperPos.test.ts');

let db: Knex;
let baseUrl = '';
let server: http.Server;
const rateLimiter = new InMemoryRateLimiter();

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-p4-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-p4-otp-secret-key-at-least-32-chars-02',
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
  return { status: res.status, text, json: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null };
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

test('P4: GET /api/shop/analytics returns server-computed KPIs and denies customer role', async () => {
  const shopAuth = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');
  const custAuth = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');

  const denied = await reqJson('/api/shop/analytics?range=7d', { token: custAuth.accessToken });
  assert.equal(denied.status, 403);

  for (const range of ['today', '7d', '30d'] as const) {
    const res = await reqJson(`/api/shop/analytics?range=${range}`, { token: shopAuth.accessToken });
    assert.equal(res.status, 200);
    const analytics = res.json.data.analytics;
    assert.equal(analytics.range, range);
    assert.equal(typeof analytics.paidSalesPaise, 'number');
    assert.equal(typeof analytics.billCount, 'number');
    assert.equal(typeof analytics.avgBillPaise, 'number');
    assert.equal(typeof analytics.pendingCount, 'number');
    assert.equal(typeof analytics.lowStockCount, 'number');
    assert.ok(Array.isArray(analytics.dailySeries));
    assert.ok(Array.isArray(analytics.topItems));
  }
});

test('P4: GET /api/shop/bills/export returns CSV, logs audit_event, and denies customer role', async () => {
  const shopAuth = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');
  const custAuth = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');

  const denied = await reqJson('/api/shop/bills/export', { token: custAuth.accessToken });
  assert.equal(denied.status, 403);

  const res = await reqJson('/api/shop/bills/export', { token: shopAuth.accessToken });
  assert.equal(res.status, 200);
  assert.ok(res.text.startsWith('bill_id,bill_no,bill_state,bill_cat'));

  const audits = await db('audit_event').where({ action_code: 'shop.bills_exported' }).select('id');
  assert.ok(audits.length >= 1, 'Expected shop.bills_exported audit_event');
});
