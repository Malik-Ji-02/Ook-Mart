import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { seedAll } from '../../scripts/seed/index.js';
import { runAdminBootstrap } from '../../scripts/admin-create.js';
import { createKnex } from '../../server/db/knex.js';
import { pickCol } from '../../server/db/rowMapper.js';
import { createApp } from '../../server/index.js';
import type { IOtpProvider } from '../../server/services/otpProvider.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { deriveSeedPassword, validatePasswordPolicy } from '../../server/services/passwordService.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';
import { TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured for tests/api/passwordAuth.test.ts');

let db: Knex;
let baseUrl = '';
let server: http.Server;
const sentOtpPhones: string[] = [];
const rateLimiter = new InMemoryRateLimiter();

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-pw-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-pw-otp-secret-key-at-least-32-chars-02',
  SEED_PASSWORD_SECRET: TEST_SEED_PASSWORD_SECRET,
  OTP_COOLDOWN_SEC: '60',
  OTP_DAILY_MAX: '20',
  OTP_IP_DAILY_MAX: '200',
  OTP_VERIFY_MAX_ATTEMPTS: '5',
  GLOBAL_RATE_LIMIT_MAX: '1000',
};

class TrackingDevOtpProvider extends DevOtpProvider implements IOtpProvider {
  async sendOtp(phoneE164: string, code: string): Promise<void> {
    sentOtpPhones.push(phoneE164);
    await super.sendOtp(phoneE164, code);
  }
}

async function apiReq(pathname: string, opts: { method?: string; token?: string; headers?: Record<string, string>; body?: unknown } = {}) {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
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
  const app = createApp({ db, otpProvider: new TrackingDevOtpProvider(testEnv), rateLimiter, env: testEnv });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (db) await db.destroy();
});

test('1. Password policy rejects short, common, phone-matching, name-matching, and <12 admin passwords', () => {
  assert.equal(validatePasswordPolicy('short', { isAdmin: false }).valid, false);
  assert.equal(validatePasswordPolicy('password123', { isAdmin: false }).valid, false); // common list
  assert.equal(validatePasswordPolicy('9876543210', { phone: '+919876543210', isAdmin: false }).valid, false);
  assert.equal(validatePasswordPolicy('Ananya Sharma', { name: 'Ananya Sharma', isAdmin: false }).valid, false);
  assert.equal(validatePasswordPolicy('ValidUser99!', { isAdmin: false }).valid, true);
  assert.equal(validatePasswordPolicy('ValidUser99', { isAdmin: true }).valid, false); // 11 chars < 12
  assert.equal(validatePasswordPolicy('ValidAdminPass!99', { isAdmin: true }).valid, true);
});

test('2. OTP purpose binding, alreadyRegistered check, and zero-enumeration forgot-password', async () => {
  await rateLimiter.reset();
  sentOtpPhones.length = 0;

  // Unknown phone for reset: returns 200 identical shape and sends NO SMS
  const unknownPhone = `+9195${String(Date.now()).slice(-8)}`;
  const unkResetReq = await apiReq('/api/auth/otp/request', {
    method: 'POST',
    body: { phone: unknownPhone, purpose: 'reset' },
  });
  assert.equal(unkResetReq.status, 200);
  assert.ok(unkResetReq.json.data.challengeId);
  assert.equal(sentOtpPhones.includes(unknownPhone), false, 'Reset OTP must NOT send SMS for unknown phone');

  // Known phone for signup: verify returns alreadyRegistered: true and blocks signup
  await rateLimiter.reset();
  const regReq = await apiReq('/api/auth/otp/request', {
    method: 'POST',
    body: { phone: '+919000000011', purpose: 'signup' },
  });
  assert.equal(regReq.status, 200);
  const regVer = await apiReq('/api/auth/otp/verify', {
    method: 'POST',
    body: { phone: '+919000000011', code: '123456', purpose: 'signup' },
  });
  assert.equal(regVer.status, 200);
  assert.equal(regVer.json.data.alreadyRegistered, true);

  // Reset proof cannot be used for signup & signup proof cannot be used for reset
  const freshPhone = `+9194${String(Date.now()).slice(-8)}`;
  await rateLimiter.reset();
  await apiReq('/api/auth/otp/request', { method: 'POST', body: { phone: freshPhone, purpose: 'signup' } });
  const sigVer = await apiReq('/api/auth/otp/verify', {
    method: 'POST',
    body: { phone: freshPhone, code: '123456', purpose: 'signup' },
  });
  const signupProof = sigVer.json.data.proofToken as string;

  const crossReset = await apiReq('/api/auth/reset-password', {
    method: 'POST',
    body: { phone: freshPhone, newPassword: 'CrossPurposePass!99', proofToken: signupProof },
  });
  assert.equal(crossReset.status, 401);

  const realSignup = await apiReq('/api/auth/signup', {
    method: 'POST',
    body: { phone: freshPhone, name: 'Purpose Bound User', password: 'ValidSignupPass!99', proofToken: signupProof },
  });
  assert.equal(realSignup.status, 201);

  // Proof is single-use
  const replay = await apiReq('/api/auth/signup', {
    method: 'POST',
    body: { phone: freshPhone, name: 'Replay User', password: 'ValidSignupPass!99', proofToken: signupProof },
  });
  assert.equal(replay.status, 401);
});

test('3. Login lockout after 5 failures, zero user enumeration, reset revokes all tokens, change-password revokes others, reauth works', async () => {
  await rateLimiter.reset();
  const phone = `+9193${String(Date.now()).slice(-8)}`;
  await apiReq('/api/auth/otp/request', { method: 'POST', body: { phone, purpose: 'signup' } });
  const ver = await apiReq('/api/auth/otp/verify', { method: 'POST', body: { phone, code: '123456', purpose: 'signup' } });
  const su = await apiReq('/api/auth/signup', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { phone, name: 'Lockout Test', password: 'InitialPassword!99', proofToken: ver.json.data.proofToken },
  });
  assert.equal(su.status, 201);
  const rt1 = su.json.data.refreshToken as string;

  // Unknown user vs wrong password return identical status and error message/shape
  const unkLogin = await apiReq('/api/auth/login', {
    method: 'POST',
    body: { phone: '+919999999999', password: 'WrongPassword!11' },
  });
  const wrongLogin = await apiReq('/api/auth/login', {
    method: 'POST',
    body: { phone, password: 'WrongPassword!11' },
  });
  assert.equal(unkLogin.status, 401);
  assert.equal(wrongLogin.status, 401);
  assert.equal(unkLogin.json.error.message, 'Incorrect phone number or password.');
  assert.equal(wrongLogin.json.error.message, 'Incorrect phone number or password.');

  // 4 more failures -> 5th locks the account (still returns 401 or 429; 6th attempt stays locked even with right password)
  for (let i = 0; i < 4; i++) {
    await apiReq('/api/auth/login', { method: 'POST', body: { phone, password: 'WrongPassword!11' } });
  }
  const whileLocked = await apiReq('/api/auth/login', {
    method: 'POST',
    body: { phone, password: 'InitialPassword!99' },
  });
  assert.equal(whileLocked.status, 429);

  // Reset password unlocks and revokes rt1
  await rateLimiter.reset();
  await apiReq('/api/auth/otp/request', { method: 'POST', body: { phone, purpose: 'reset' } });
  const rVer = await apiReq('/api/auth/otp/verify', { method: 'POST', body: { phone, code: '123456', purpose: 'reset' } });
  const rRes = await apiReq('/api/auth/reset-password', {
    method: 'POST',
    body: { phone, newPassword: 'ResetPassword!99', proofToken: rVer.json.data.proofToken },
  });
  assert.equal(rRes.status, 200);

  const rt1AfterReset = await apiReq('/api/auth/refresh', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { refreshToken: rt1 },
  });
  assert.equal(rt1AfterReset.status, 401);

  // Two sessions after reset; change-password revokes the other session
  const sA = await apiReq('/api/auth/login', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { phone, password: 'ResetPassword!99' },
  });
  const sB = await apiReq('/api/auth/login', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { phone, password: 'ResetPassword!99' },
  });
  assert.equal(sA.status, 200);
  assert.equal(sB.status, 200);

  const chg = await apiReq('/api/auth/change-password', {
    method: 'POST',
    token: sA.json.data.accessToken,
    body: { currentPassword: 'ResetPassword!99', newPassword: 'ChangedPassword!99', currentRefreshToken: sA.json.data.refreshToken },
  });
  assert.equal(chg.status, 200);

  const sBAfter = await apiReq('/api/auth/refresh', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { refreshToken: sB.json.data.refreshToken },
  });
  assert.equal(sBAfter.status, 401);

  // Reauth checks current password
  const badReauth = await apiReq('/api/auth/reauth', {
    method: 'POST',
    token: sA.json.data.accessToken,
    body: { password: 'WrongPassword!11' },
  });
  assert.equal(badReauth.status, 401);
  const okReauth = await apiReq('/api/auth/reauth', {
    method: 'POST',
    token: sA.json.data.accessToken,
    body: { password: 'ChangedPassword!99' },
  });
  assert.equal(okReauth.status, 200);
  assert.ok(okReauth.json.data.reauthUntilUtc);
});

test('4. Every seeded user can log in with its derived password, /api/dev/login is 404, and admin:create validates >=12 char password', async () => {
  await rateLimiter.reset();
  const devRes = await apiReq('/api/dev/login', { method: 'POST', body: { role: 'customer' } });
  assert.equal(devRes.status, 404);

  const users = await db('app_user').where('email_addr', 'like', '%@ookmart.example.test').select('id', 'phone_e164');
  assert.ok(users.length >= 20);
  for (const row of users) {
    const id = String(pickCol(row, 'id'));
    const phone = String(pickCol(row, 'phone_e164'));
    const pw = deriveSeedPassword(id, TEST_SEED_PASSWORD_SECRET);
    const res = await apiReq('/api/auth/login', { method: 'POST', body: { phone, password: pw } });
    assert.equal(res.status, 200, `Seeded user ${phone} failed password login`);
  }

  // admin:create CLI rejects --password flag and <12-char admin passwords
  await assert.rejects(
    () =>
      runAdminBootstrap(['--confirm', '--phone', '+919800000001', '--name', 'CLI Admin', '--password', 'TooShortPass12'], testEnv),
    /CLI arguments/,
  );
  await assert.rejects(
    () =>
      runAdminBootstrap(
        ['--confirm'],
        { ...testEnv, ADMIN_PHONE: '+919800000001', ADMIN_NAME: 'CLI Admin' },
        async () => ({ password: 'Short12345', confirm: 'Short12345' }),
      ),
    /at least 12 characters/,
  );
});
