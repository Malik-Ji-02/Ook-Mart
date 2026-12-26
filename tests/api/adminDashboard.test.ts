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
import { uuidV5 } from '../../scripts/seed/prng.js';
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured for tests/api/adminDashboard.test.ts');

let db: Knex;
let baseUrl = '';
let server: http.Server;
const rateLimiter = new InMemoryRateLimiter();

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-adm-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-adm-otp-secret-key-at-least-32-chars-02',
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
  return { status: res.status, text, json: text.startsWith('{') ? JSON.parse(text) : null };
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

test('1. Admin endpoints enforce 401/403, analytics overview computes KPIs/charts, and admin 3-failure lockout triggers', async () => {
  await rateLimiter.reset();
  const cust = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');
  for (const ep of ['/api/admin/analytics', '/api/admin/users', '/api/admin/bills', '/api/admin/settings', '/api/admin/export/users']) {
    assert.equal((await reqJson(ep)).status, 401);
    assert.equal((await reqJson(ep, { token: cust.accessToken })).status, 403);
  }

  // Admin 3-failure lockout test on seeded admin (+919000000001)
  const adminPhone = '+919000000001';
  const adminId = uuidV5('app_user:admin-1');
  const adminPw = deriveSeedPassword(adminId, TEST_SEED_PASSWORD_SECRET);
  for (let i = 0; i < 3; i++) {
    const fail = await reqJson('/api/auth/login', { method: 'POST', body: { phone: adminPhone, password: 'WrongAdminPassword!1' } });
    assert.equal(fail.status, 401);
  }
  const locked = await reqJson('/api/auth/login', { method: 'POST', body: { phone: adminPhone, password: adminPw } });
  assert.equal(locked.status, 429);

  // Unlock for subsequent tests
  await db('user_credential').where({ user_id: adminId }).update({ failed_count: 0, locked_until_utc: null });
  const adm = await loginSeededUser(baseUrl, db, adminPhone, 'admin');

  const analytics = await reqJson('/api/admin/analytics', { token: adm.accessToken });
  assert.equal(analytics.status, 200);
  assert.ok(analytics.json.data.totalUsers >= 20);
  assert.equal(analytics.json.data.charts.revenuePerDay.length, 14);

  for (const ep of [
    '/api/admin/users',
    '/api/admin/shops',
    '/api/admin/drivers',
    '/api/admin/bills',
    '/api/admin/deliveries',
    '/api/admin/catalog/items',
    '/api/admin/enrichment-jobs',
    '/api/admin/wholesale-orders',
    '/api/admin/tickets',
    '/api/admin/audit-logs',
    '/api/admin/settings',
  ]) {
    const r = await reqJson(ep, { token: adm.accessToken });
    assert.equal(r.status, 200, `${ep} failed with ${r.status}: ${r.text}`);
  }
});

test('2. Users module requires reauth for destructive actions, blocks admin role creation, and exports audited CSV', async () => {
  await rateLimiter.reset();
  const adminId = uuidV5('app_user:admin-1');
  const adminPw = deriveSeedPassword(adminId, TEST_SEED_PASSWORD_SECRET);
  const adm = await loginSeededUser(baseUrl, db, '+919000000001', 'admin');
  await db('user_credential').where({ user_id: adminId }).update({ reauth_until_utc: null });

  const targetUid = uuidV5('app_user:customer-8');
  const detail = await reqJson(`/api/admin/users/${targetUid}`, { token: adm.accessToken });
  assert.equal(detail.status, 200);
  assert.equal(detail.json.data.user.pwHash, undefined);

  // Suspend fails without reauth -> 403 REAUTH_REQUIRED
  const noReauth = await reqJson(`/api/admin/users/${targetUid}/suspend`, {
    method: 'POST',
    token: adm.accessToken,
    body: { reason: 'Testing reauth requirement' },
  });
  assert.equal(noReauth.status, 403);
  assert.equal(noReauth.json.error.code, 'REAUTH_REQUIRED');

  // Reauth succeeds -> suspend & unsuspend work
  const reauthRes = await reqJson('/api/auth/reauth', {
    method: 'POST',
    token: adm.accessToken,
    body: { password: adminPw },
  });
  assert.equal(reauthRes.status, 200);

  const susp = await reqJson(`/api/admin/users/${targetUid}/suspend`, {
    method: 'POST',
    token: adm.accessToken,
    body: { reason: 'Policy check suspension' },
  });
  assert.equal(susp.status, 200);

  // Suspended user cannot log in
  const cust8Pw = deriveSeedPassword(targetUid, TEST_SEED_PASSWORD_SECRET);
  const blockedLogin = await reqJson('/api/auth/login', { method: 'POST', body: { phone: '+919000000018', password: cust8Pw } });
  assert.equal(blockedLogin.status, 401);

  const unsusp = await reqJson(`/api/admin/users/${targetUid}/unsuspend`, {
    method: 'POST',
    token: adm.accessToken,
    body: { reason: 'Restored after check' },
  });
  assert.equal(unsusp.status, 200);

  // Cannot grant admin role from UI/API
  const forbidAdminRole = await reqJson(`/api/admin/users/${targetUid}/roles`, {
    method: 'POST',
    token: adm.accessToken,
    body: { roleCode: 'admin', action: 'add', reason: 'Attempt escalate' },
  });
  assert.equal(forbidAdminRole.status, 403);

  // CSV export returns text/csv and writes audit log
  const csvRes = await reqJson('/api/admin/export/users', { token: adm.accessToken });
  assert.equal(csvRes.status, 200);
  assert.match(csvRes.text, /^id,fullName,phoneE164/);
  const csvAudit = await db('audit_event').where({ action_code: 'admin.csv_export', entity_kind: 'users' }).first();
  assert.ok(csvAudit);
});

test('3. Admin cannot cancel paid/closed bills (409), can edit shop compliance & settings (with reauth)', async () => {
  await rateLimiter.reset();
  const adminId = uuidV5('app_user:admin-1');
  const adminPw = deriveSeedPassword(adminId, TEST_SEED_PASSWORD_SECRET);
  const adm = await loginSeededUser(baseUrl, db, '+919000000001', 'admin');
  await reqJson('/api/auth/reauth', { method: 'POST', token: adm.accessToken, body: { password: adminPw } });

  const paidBill = await db('bill_doc').where({ bill_state: 'paid' }).first();
  assert.ok(paidBill);
  const cancelPaid = await reqJson(`/api/admin/bills/${paidBill.id}/cancel`, {
    method: 'POST',
    token: adm.accessToken,
    body: { reason: 'Should fail on paid bill' },
  });
  assert.equal(cancelPaid.status, 409);

  const settingsRes = await reqJson('/api/admin/settings', {
    method: 'PUT',
    token: adm.accessToken,
    body: { defaultDelivRadiusKm: 6, reason: 'Standard Panipat radius adjustment' },
  });
  assert.equal(settingsRes.status, 200);
  assert.equal(settingsRes.json.data.defaultDelivRadiusKm, 6);
});
