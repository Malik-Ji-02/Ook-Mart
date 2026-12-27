import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { seedAll } from '../../scripts/seed/index.js';
import { createKnex } from '../../server/db/knex.js';
import { createApp } from '../../server/index.js';
import { pickCol } from '../../server/db/rowMapper.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { deriveSeedPassword } from '../../server/services/passwordService.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured for tests/api/cr2P1AuthAdmin.test.ts');

let db: Knex;
let baseUrl = '';
let server: http.Server;

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-cr2p1-jwt-secret-key-at-least-32-chars',
  OTP_HMAC_SECRET: 'test-cr2p1-otp-secret-key-at-least-32-chars',
  SEED_PASSWORD_SECRET: TEST_SEED_PASSWORD_SECRET,
  GLOBAL_RATE_LIMIT_MAX: '2000',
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
  await db('app_user').where({ phone_e164: '+919000000012' }).update({ sessions_valid_after: null, is_active: 1 });
  const c12 = await db('app_user').where({ phone_e164: '+919000000012' }).first();
  if (c12) {
    await db('user_credential').where({ user_id: pickCol(c12, 'id') }).update({ must_set_pw: 0, force_reset_utc: null, force_reset_by: null, locked_until_utc: null, failed_count: 0 });
  }
  const a1 = await db('app_user').where({ phone_e164: '+919000000001' }).first();
  if (a1) {
    await db('user_credential').where({ user_id: pickCol(a1, 'id') }).update({ reauth_until_utc: null, locked_until_utc: null, failed_count: 0 });
  }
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

test('CR2-P1: Admin force reset invalidates active access token, blocks old pw, shows Reset pending, supports Cancel & OTP reset', async () => {
  const adm = await loginSeededUser(baseUrl, db, '+919000000001', 'admin');
  const cust = await loginSeededUser(baseUrl, db, '+919000000012', 'customer');
  const admPw = deriveSeedPassword(adm.user.id, TEST_SEED_PASSWORD_SECRET);
  const custOldPw = deriveSeedPassword(cust.user.id, TEST_SEED_PASSWORD_SECRET);

  // Confirm customer token works before reset
  const meBefore = await reqJson('/api/me', { token: cust.accessToken });
  assert.equal(meBefore.status, 200);

  // Non-admin cannot force reset
  const nonAdm = await reqJson(`/api/admin/users/${cust.user.id}/force-reset`, {
    method: 'POST',
    token: cust.accessToken,
    body: { reason: 'Should fail' },
  });
  assert.equal(nonAdm.status, 403);

  // Admin without reauth gets 403
  const noReauth = await reqJson(`/api/admin/users/${cust.user.id}/force-reset`, {
    method: 'POST',
    token: adm.accessToken,
    body: { reason: 'No reauth yet' },
  });
  assert.equal(noReauth.status, 403);

  // Admin reauths & forces reset
  const reauth = await reqJson('/api/auth/reauth', { method: 'POST', token: adm.accessToken, body: { password: admPw } });
  assert.equal(reauth.status, 200);

  const forced = await reqJson(`/api/admin/users/${cust.user.id}/force-reset`, {
    method: 'POST',
    token: adm.accessToken,
    body: { reason: 'Compromised password check' },
  });
  assert.equal(forced.status, 200);
  assert.equal(forced.json.data.resetPending, true);

  // Existing customer access token is immediately rejected (401)
  const meAfter = await reqJson('/api/me', { token: cust.accessToken });
  assert.equal(meAfter.status, 401);

  // Old password is refused with generic 401
  const oldLogin = await reqJson('/api/auth/login', { method: 'POST', body: { phone: '+919000000012', password: custOldPw } });
  assert.equal(oldLogin.status, 401);

  // Admin detail shows mustSetPw + forceResetUtc
  const detail1 = await reqJson(`/api/admin/users/${cust.user.id}`, { token: adm.accessToken });
  assert.equal(detail1.status, 200);
  assert.equal(detail1.json.data.user.mustSetPw, true);
  assert.ok(detail1.json.data.user.forceResetUtc);

  // Cancel forced reset works & restores login with old password (since hash kept)
  const cancelRes = await reqJson(`/api/admin/users/${cust.user.id}/cancel-force-reset`, {
    method: 'POST',
    token: adm.accessToken,
    body: { reason: 'False alarm' },
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.json.data.resetPending, false);
  const loginRestored = await reqJson('/api/auth/login', { method: 'POST', body: { phone: '+919000000012', password: custOldPw } });
  assert.equal(loginRestored.status, 200);

  // Re-force reset and complete OTP reset flow
  await reqJson(`/api/admin/users/${cust.user.id}/force-reset`, {
    method: 'POST',
    token: adm.accessToken,
    body: { reason: 'Complete OTP reset test' },
  });
  const otpReq = await reqJson('/api/auth/otp/request', { method: 'POST', body: { phone: '+919000000012', purpose: 'reset' } });
  assert.equal(otpReq.status, 200);
  const otpVer = await reqJson('/api/auth/otp/verify', {
    method: 'POST',
    body: { phone: '+919000000012', code: '123456', purpose: 'reset' },
  });
  assert.equal(otpVer.status, 200);
  const newPw = 'FreshSafePw#9182';
  const resetRes = await reqJson('/api/auth/reset-password', {
    method: 'POST',
    body: { phone: '+919000000012', newPassword: newPw, proofToken: otpVer.json.data.proofToken },
  });
  assert.equal(resetRes.status, 200);

  const newLogin = await reqJson('/api/auth/login', { method: 'POST', body: { phone: '+919000000012', password: newPw } });
  assert.equal(newLogin.status, 200);
  const detail2 = await reqJson(`/api/admin/users/${cust.user.id}`, { token: adm.accessToken });
  assert.equal(detail2.json.data.user.mustSetPw, false);
  assert.equal(detail2.json.data.user.forceResetUtc, null);
});

test('CR2-P1: Admin shop detail inventory matches exact shop_inventory DB rows & counts, and reauth throttles after 5 failures', async () => {
  const adm = await loginSeededUser(baseUrl, db, '+919000000001', 'admin');
  const shopRow = await db('shop_store').where({ store_kind: 'retail' }).first();
  const shopId = String(pickCol(shopRow!, 'id'));

  const dbInv = await db('shop_inventory').where({ shop_id: shopId }).select('id');
  const detail = await reqJson(`/api/admin/shops/${shopId}/detail`, { token: adm.accessToken });
  assert.equal(detail.status, 200);
  assert.equal(detail.json.data.inventory.length, dbInv.length);
  assert.equal(detail.json.data.inventorySummary.total, dbInv.length);
  const apiIds = new Set(detail.json.data.inventory.map((x: { id: string }) => x.id));
  for (const r of dbInv) {
    assert.ok(apiIds.has(String(pickCol(r, 'id'))));
  }

  // Reauth throttle: 5 wrong attempts -> 429 REAUTH_LOCKED
  for (let i = 0; i < 4; i += 1) {
    const r = await reqJson('/api/auth/reauth', { method: 'POST', token: adm.accessToken, body: { password: 'WrongPassword!1' } });
    assert.equal(r.status, 401);
  }
  const locked = await reqJson('/api/auth/reauth', { method: 'POST', token: adm.accessToken, body: { password: 'WrongPassword!1' } });
  assert.equal(locked.status, 429);
  // Reset lock for subsequent tests
  await db('user_credential').where({ user_id: adm.user.id }).update({ locked_until_utc: null, failed_count: 0 });
});
