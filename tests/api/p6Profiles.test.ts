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
import { deriveSeedPassword } from '../../server/services/passwordService.js';
import { pickCol } from '../../server/db/rowMapper.js';
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured for tests/api/p6Profiles.test.ts');

let db: Knex;
let baseUrl = '';
let server: http.Server;
const rateLimiter = new InMemoryRateLimiter();

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-p6-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-p6-otp-secret-key-at-least-32-chars-02',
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
  await db('audit_event').where({ action_code: 'shop.location_updated' }).delete();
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

test('P6: customer, shopkeeper (3/day location audit limit), admin override, and driver profile updates', async () => {
  const cust = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');
  const shop = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');
  const drv = await loginSeededUser(baseUrl, db, '+919000000051', 'driver');
  const adm = await loginSeededUser(baseUrl, db, '+919000000001', 'admin');

  // 1. Customer profile update
  const cGet = await reqJson('/api/me/profile', { token: cust.accessToken });
  assert.equal(cGet.status, 200);
  const cPatch = await reqJson('/api/me/profile', {
    method: 'PATCH',
    token: cust.accessToken,
    body: { fullName: 'Ananya Updated Testuser', email: 'ananya.updated@ookmart.example.test' },
  });
  assert.equal(cPatch.status, 200);
  assert.equal(cPatch.json.data.profile.fullName, 'Ananya Updated Testuser');

  // 2. Shopkeeper profile & 3/day location limit
  const sGet = await reqJson('/api/shop/profile', { token: shop.accessToken });
  assert.equal(sGet.status, 200);
  const shopId = sGet.json.data.profile.id;

  const sPatch = await reqJson('/api/shop/profile', {
    method: 'PATCH',
    token: shop.accessToken,
    body: { delivRadM: 6500 },
  });
  assert.equal(sPatch.status, 200);
  assert.equal(sPatch.json.data.profile.delivRadM, 6500);

  for (let i = 1; i <= 3; i += 1) {
    const loc = await reqJson('/api/shop/location', {
      method: 'PATCH',
      token: shop.accessToken,
      body: { latDec: 29.3885 + i * 0.0001, lngDec: 76.9652 + i * 0.0001 },
    });
    assert.equal(loc.status, 200);
    assert.equal(loc.json.data.profile.locChangesToday, i);
  }
  const loc4 = await reqJson('/api/shop/location', {
    method: 'PATCH',
    token: shop.accessToken,
    body: { latDec: 29.3899, lngDec: 76.9666 },
  });
  assert.equal(loc4.status, 429);

  // 3. Admin override bypasses 3/day limit after reauth
  const admRow = await db('app_user').where({ phone_e164: '+919000000001' }).first();
  const admPw = deriveSeedPassword(String(pickCol(admRow!, 'id')), TEST_SEED_PASSWORD_SECRET);
  const reauth = await reqJson('/api/auth/reauth', {
    method: 'POST',
    token: adm.accessToken,
    body: { password: admPw },
  });
  assert.equal(reauth.status, 200);

  const admLoc = await reqJson(`/api/admin/shops/${shopId}/location`, {
    method: 'PATCH',
    token: adm.accessToken,
    body: { latDec: 29.3905, lngDec: 76.9675, reason: 'Verified pin correction' },
  });
  assert.equal(admLoc.status, 200);
  assert.equal(admLoc.json.data.profile.latDec, 29.3905);

  // 4. Driver profile update & customer 403
  const dDenied = await reqJson('/api/driver/profile', { token: cust.accessToken });
  assert.equal(dDenied.status, 403);
  const dPatch = await reqJson('/api/driver/profile', {
    method: 'PATCH',
    token: drv.accessToken,
    body: { vehicleKind: 'three_wheeler', vehicleReg: 'HR06XY9988' },
  });
  assert.equal(dPatch.status, 200);
  assert.equal(dPatch.json.data.profile.vehicleKind, 'three_wheeler');
  assert.equal(dPatch.json.data.profile.vehicleReg, 'HR06XY9988');
});
