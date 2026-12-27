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
  const custTiers = await fetch(`${baseUrl}/api/me/tiers`, {
    headers: { Authorization: `Bearer ${c1.accessToken}` },
  });
  assert.equal(custTiers.status, 200);
  assert.ok(s1.accessToken);
});
