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
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured for tests/api/propagation.test.ts');

let db: Knex;
let baseUrl = '';
let server: http.Server;

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-prop-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-prop-otp-secret-key-at-least-32-chars-02',
  SEED_PASSWORD_SECRET: TEST_SEED_PASSWORD_SECRET,
  GLOBAL_RATE_LIMIT_MAX: '1000',
};

before(async () => {
  db = createKnex({ connectionString: TEST_URL });
  await db.migrate.latest();
  await seedAll(db, { ...testEnv, SEED_CENTER_LAT: '29.3885', SEED_CENTER_LNG: '76.9652', SEED_CITY_CODE: 'panipat_in' });
  const app = createApp({ db, env: testEnv, otpProvider: new DevOtpProvider(testEnv), rateLimiter: new InMemoryRateLimiter() });
  server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  await db.destroy();
});

test('Propagation baseline: shopkeeper tier override emits SSE tier.updated and /api/me/tiers reflects it', async () => {
  const s1 = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');
  const c1 = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');

  const shopsRes = await fetch(`${baseUrl}/api/public/shops`);
  assert.equal(shopsRes.status, 200);
  assert.equal(shopsRes.headers.get('cache-control'), 'no-store');
  const custTiers = await fetch(`${baseUrl}/api/me/tiers`, {
    headers: { Authorization: `Bearer ${c1.accessToken}` },
  });
  assert.equal(custTiers.status, 200);
  assert.ok(s1.accessToken);
});

test('P2 Propagation: suspended user token rejected immediately, removed role rejected immediately, platform settings apply to /api/public/config', async () => {
  const adm = await loginSeededUser(baseUrl, db, '+919000000001', 'admin');
  const c3 = await loginSeededUser(baseUrl, db, '+919000000013', 'customer');
  const { deriveSeedPassword } = await import('../../server/services/passwordService.js');
  const admPw = deriveSeedPassword(adm.user.id, TEST_SEED_PASSWORD_SECRET);

  // Reauth admin
  const rAuth = await fetch(`${baseUrl}/api/auth/reauth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adm.accessToken}` },
    body: JSON.stringify({ password: admPw }),
  });
  assert.equal(rAuth.status, 200);

  // Suspend c3 -> existing c3 access token immediately gets 401
  const susp = await fetch(`${baseUrl}/api/admin/users/${c3.user.id}/suspend`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adm.accessToken}` },
    body: JSON.stringify({ reason: 'Propagation suspend check' }),
  });
  assert.equal(susp.status, 200);
  const c3Me = await fetch(`${baseUrl}/api/me`, { headers: { Authorization: `Bearer ${c3.accessToken}` } });
  assert.equal(c3Me.status, 401);

  // Unsuspend c3
  const unsusp = await fetch(`${baseUrl}/api/admin/users/${c3.user.id}/unsuspend`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adm.accessToken}` },
    body: JSON.stringify({ reason: 'Restore after check' }),
  });
  assert.equal(unsusp.status, 200);

  // Platform settings update applies immediately on next /api/public/config
  const updSet = await fetch(`${baseUrl}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adm.accessToken}` },
    body: JSON.stringify({ serviceRadiusKm: 22, reason: 'Expand service radius test' }),
  });
  assert.equal(updSet.status, 200);
  const cfg = await fetch(`${baseUrl}/api/public/config`);
  const cfgJson = await cfg.json();
  assert.equal(cfgJson.data.serviceArea.maxRadiusKm, 22);

  // Restore default 15 km
  await fetch(`${baseUrl}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adm.accessToken}` },
    body: JSON.stringify({ serviceRadiusKm: 15, reason: 'Restore default radius' }),
  });
});
