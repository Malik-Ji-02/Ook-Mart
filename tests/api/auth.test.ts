import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { seedAll } from '../../scripts/seed/index.js';
import { createKnex } from '../../server/db/knex.js';
import { newUuid } from '../../server/db/rowMapper.js';
import { createApp } from '../../server/index.js';
import { UserRepo } from '../../server/repositories/UserRepo.js';
import { inspectExpressRoutes } from '../../server/routes/routeInspector.js';
import { DevOtpProvider, ProductionOtpProvider } from '../../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured for tests/api/auth.test.ts');

let db: Knex;
let baseUrl = '';
let server: http.Server;
const rateLimiter = new InMemoryRateLimiter();
const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-suite-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-suite-otp-secret-key-at-least-32-chars-02',
  SEED_PASSWORD_SECRET: TEST_SEED_PASSWORD_SECRET,
  OTP_COOLDOWN_SEC: '60',
  OTP_DAILY_MAX: '5',
  OTP_IP_DAILY_MAX: '50',
  OTP_VERIFY_MAX_ATTEMPTS: '5',
  GLOBAL_RATE_LIMIT_MAX: '500',
};

async function apiReq(
  pathname: string,
  opts: {
    method?: string;
    token?: string;
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {},
) {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.cookie) headers.Cookie = opts.cookie;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${pathname}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, json, setCookie, headers: res.headers };
}

before(async () => {
  db = createKnex({ connectionString: TEST_URL });
  await db.migrate.latest();
  await seedAll(db, { ...testEnv, SEED_CENTER_LAT: '29.3885', SEED_CENTER_LNG: '76.9652', SEED_CITY_CODE: 'panipat_in' });

  const app = createApp({ db, otpProvider: new DevOtpProvider(testEnv), rateLimiter, env: testEnv });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (db) await db.destroy();
});

test('1. Route auth coverage: every route outside explicit allowlist requires requireAuth', () => {
  const app = createApp({ db, otpProvider: new DevOtpProvider(testEnv), rateLimiter, env: testEnv });
  const routes = inspectExpressRoutes(app);
  const allowlist = new Set([
    'GET /api/health',
    'GET /api/cities',
    'POST /api/cities/resolve',
    'GET /api/public/ping',
    'GET /api/public/config',
    'GET /api/public/shops',
    'GET /api/shops',
    'GET /api/public/shops/:shopId',
    'GET /api/shops/:shopId',
    'GET /api/public/shops/:shopId/inventory',
    'GET /api/shops/:shopId/inventory',
    'GET /api/public/search',
    'GET /api/products',
    'GET /api/public/catalog/lookup',
    'GET /api/public/catalog/:catItemId',
    'GET /api/media/products/:file',
    // Public, unguessable banner assets are needed by browser image/video elements.
    'GET /media/banners/:key',
    'GET /api/public/service-categories',
    'GET /api/public/services',
    'POST /api/auth/otp/request',
    'POST /api/auth/otp/verify',
    'POST /api/auth/signup',
    'POST /api/auth/login',
    'POST /api/auth/reset-password',
    'POST /api/auth/refresh',
    'POST /api/auth/logout',
  ]);
  assert.ok(routes.length >= 12, `Expected registered routes, got ${routes.length}`);
  for (const r of routes) {
    const key = `${r.method} ${r.path}`;
    if (!allowlist.has(key)) {
      assert.equal(r.hasRequireAuth, true, `Route "${key}" is missing requireAuth middleware`);
    }
  }
});

test('2. Unauthenticated callers get 401 and role boundaries enforce 403 + shop ownership', async () => {
  for (const ep of ['/api/me', '/api/me/qr-token', '/api/shop/me', '/api/driver/me', '/api/wholesale/me', '/api/admin/overview']) {
    const res = await apiReq(ep);
    assert.equal(res.status, 401, `Expected 401 for ${ep}`);
    assert.equal(res.json?.success, false);
  }

  const custLogin = await loginSeededUser(baseUrl, db, '+919000000011', 'customer');
  const custToken = custLogin.accessToken;
  assert.ok(custLogin.setCookie?.includes('ook_refresh='), 'Web login must set HttpOnly refresh cookie');

  // Customer blocked from shopkeeper, driver, wholesale, admin
  assert.equal((await apiReq('/api/shop/me', { token: custToken })).status, 403);
  assert.equal((await apiReq('/api/driver/me', { token: custToken })).status, 403);
  assert.equal((await apiReq('/api/wholesale/me', { token: custToken })).status, 403);
  assert.equal((await apiReq('/api/admin/overview', { token: custToken })).status, 403);

  // Shopkeeper1 can access own shop, blocked from shopkeeper2's shop
  const s1Login = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');
  const s2Login = await loginSeededUser(baseUrl, db, '+919000000032', 'shopkeeper');
  const s1Token = s1Login.accessToken;
  const s2Token = s2Login.accessToken;

  const s1Shop = await apiReq('/api/shop/me', { token: s1Token });
  const s2Shop = await apiReq('/api/shop/me', { token: s2Token });
  assert.equal(s1Shop.status, 200);
  assert.equal(s2Shop.status, 200);

  const s1ShopId = s1Shop.json.data.shop.id as string;
  const s2ShopId = s2Shop.json.data.shop.id as string;
  assert.equal((await apiReq(`/api/shops/${s1ShopId}/owner-check`, { token: s1Token })).status, 200);
  assert.equal((await apiReq(`/api/shops/${s2ShopId}/owner-check`, { token: s1Token })).status, 403);
});

test('3. OTP cooldown, daily cap, attempt limits, and new customer signup work cleanly', async () => {
  await rateLimiter.reset();
  const brandNewPhone = `+9198${String(Date.now()).slice(-8)}`;

  const req1 = await apiReq('/api/auth/otp/request', { method: 'POST', body: { phone: brandNewPhone } });
  assert.equal(req1.status, 200);
  const chId = req1.json.data.challengeId as string;

  // Immediate second request triggers 60s cooldown (429)
  const req2 = await apiReq('/api/auth/otp/request', { method: 'POST', body: { phone: brandNewPhone } });
  assert.equal(req2.status, 429);
  assert.equal(req2.json.error.code, 'OTP_COOLDOWN');

  // 5 bad attempts exhaust challenge (first 4 -> 401, 5th -> 429)
  for (let i = 1; i <= 4; i++) {
    const bad = await apiReq('/api/auth/otp/verify', {
      method: 'POST',
      body: { phone: brandNewPhone, code: '000000', challengeId: chId },
    });
    assert.equal(bad.status, 401);
  }
  const fifth = await apiReq('/api/auth/otp/verify', {
    method: 'POST',
    body: { phone: brandNewPhone, code: '000000', challengeId: chId },
  });
  assert.equal(fifth.status, 429);

  // Fresh phone tests daily cap (reset cooldown key between attempts) & successful customer creation
  const p2 = `+9197${String(Date.now()).slice(-8)}`;
  for (let n = 0; n < 5; n++) {
    await rateLimiter.reset(`otp:cd:${p2}`);
    const r = await apiReq('/api/auth/otp/request', { method: 'POST', body: { phone: p2 } });
    assert.equal(r.status, 200);
  }
  await rateLimiter.reset(`otp:cd:${p2}`);
  const capped = await apiReq('/api/auth/otp/request', { method: 'POST', body: { phone: p2 } });
  assert.equal(capped.status, 429);
  assert.equal(capped.json.error.code, 'RATE_LIMITED');

  // Verify OTP issues a signup proof token (does NOT log in), then POST /api/auth/signup creates customer
  const verify = await apiReq('/api/auth/otp/verify', {
    method: 'POST',
    body: { phone: p2, code: '123456', purpose: 'signup' },
  });
  assert.equal(verify.status, 200);
  assert.equal(verify.json.data.verified, true);
  assert.equal(verify.json.data.alreadyRegistered, false);
  const proofToken = verify.json.data.proofToken as string;
  assert.ok(proofToken);

  const signup = await apiReq('/api/auth/signup', {
    method: 'POST',
    body: { phone: p2, name: 'Fresh OTP Customer', password: 'StrongSignupPass!92', proofToken },
  });
  assert.equal(signup.status, 201);
  assert.equal(signup.json.data.activeRole, 'customer');
  assert.equal(signup.json.data.user.fullName, 'Fresh OTP Customer');
  const token = signup.json.data.accessToken as string;

  const cities = await apiReq('/api/cities');
  assert.equal(cities.status, 200);
  const cityCode = cities.json.data[0].code as string;
  assert.equal((await apiReq('/api/location', { method: 'PUT', token, body: { code: cityCode, source: 'manual' } })).status, 200);
  const initialPrefs = await apiReq('/api/me/preferences', { token });
  assert.equal(initialPrefs.status, 200);
  assert.equal(initialPrefs.json.data.mode, 'balanced');
  const savedPrefs = await apiReq('/api/me/preferences', { method: 'PUT', token,
    body: { mode: 'cheapest', fulfillment: 'pickup', verifiedQuality: false } });
  assert.equal(savedPrefs.status, 200);
  assert.deepEqual(savedPrefs.json.data, { mode: 'cheapest', fulfillment: 'pickup', verifiedQuality: false });
  assert.deepEqual((await apiReq('/api/me/preferences', { token })).json.data, savedPrefs.json.data);
  assert.equal((await apiReq('/api/me/preferences', { method: 'PUT', token, body: { mode: 'invalid' } })).status, 400);

  const renamed = await apiReq('/api/me', { method: 'PATCH', token, body: { fullName: 'Fresh OTP Customer Updated' } });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.json.data.user.fullName, 'Fresh OTP Customer Updated');
});

test('4. Refresh token rotation revokes entire family on reuse and logout revokes family', async () => {
  await rateLimiter.reset();
  // Use X-Ook-Client: native to assert raw token rotation cleanly + cookie compatibility
  const { deriveSeedPassword } = await import('../../server/services/passwordService.js');
  const u11 = await db('app_user').where({ phone_e164: '+919000000011' }).first();
  const login = await apiReq('/api/auth/login', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { phone: '+919000000011', password: deriveSeedPassword(String(u11.id), TEST_SEED_PASSWORD_SECRET) },
  });
  assert.equal(login.status, 200);
  const rt1 = login.json.data.refreshToken as string;
  assert.ok(rt1 && rt1.length >= 32);

  const rot1 = await apiReq('/api/auth/refresh', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { refreshToken: rt1 },
  });
  assert.equal(rot1.status, 200);
  const rt2 = rot1.json.data.refreshToken as string;
  assert.notEqual(rt2, rt1);

  // Reusing rt1 must fail AND revoke rt2 in the same family
  const reuse = await apiReq('/api/auth/refresh', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { refreshToken: rt1 },
  });
  assert.equal(reuse.status, 401);
  assert.equal(reuse.json.error.code, 'TOKEN_REUSE_DETECTED');

  const afterRevoke = await apiReq('/api/auth/refresh', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { refreshToken: rt2 },
  });
  assert.equal(afterRevoke.status, 401);

  // Logout revokes the entire session family cleanly
  const u12 = await db('app_user').where({ phone_e164: '+919000000012' }).first();
  const login2 = await apiReq('/api/auth/login', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { phone: '+919000000012', password: deriveSeedPassword(String(u12.id), TEST_SEED_PASSWORD_SECRET) },
  });
  const rtLogout = login2.json.data.refreshToken as string;
  const logoutRes = await apiReq('/api/auth/logout', {
    method: 'POST',
    body: { refreshToken: rtLogout },
  });
  assert.equal(logoutRes.status, 200);
  const refreshAfterLogout = await apiReq('/api/auth/refresh', {
    method: 'POST',
    headers: { 'X-Ook-Client': 'native' },
    body: { refreshToken: rtLogout },
  });
  assert.equal(refreshAfterLogout.status, 401);
});

test('5. Switch-role checks held roles, QR token issues lazily & rotates with >=128-bit randomness', async () => {
  const s1Login = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');
  const t1 = s1Login.accessToken;

  // Shopkeeper1 also holds 'customer', does not hold 'driver'
  const toCust = await apiReq('/api/auth/switch-role', { method: 'POST', token: t1, body: { role: 'customer' } });
  assert.equal(toCust.status, 200);
  assert.equal(toCust.json.data.activeRole, 'customer');

  const toDriver = await apiReq('/api/auth/switch-role', { method: 'POST', token: t1, body: { role: 'driver' } });
  assert.equal(toDriver.status, 403);

  // Lazy QR token creation for a customer user missing cust_qr_token row
  const userRepo = new UserRepo(db);
  const noQrUser = await userRepo.upsertUser({
    id: newUuid(),
    fullName: 'Lazy QR User',
    phoneE164: `+9196${String(Date.now()).slice(-8)}`,
    isActive: true,
  });
  await userRepo.grantRole(noQrUser.id, 'customer');
  await db('cust_qr_token').where({ user_id: noQrUser.id }).delete();

  await rateLimiter.reset();
  const lazyPhone = noQrUser.phoneE164;
  const reqQr = await apiReq('/api/auth/otp/request', { method: 'POST', body: { phone: lazyPhone, purpose: 'reset' } });
  assert.equal(reqQr.status, 200);
  const verQr = await apiReq('/api/auth/otp/verify', { method: 'POST', body: { phone: lazyPhone, code: '123456', purpose: 'reset' } });
  assert.equal(verQr.status, 200);
  const resetQr = await apiReq('/api/auth/reset-password', {
    method: 'POST',
    body: { phone: lazyPhone, newPassword: 'LazyQrUserPass!99', proofToken: verQr.json.data.proofToken },
  });
  assert.equal(resetQr.status, 200);
  const loginQr = await apiReq('/api/auth/login', {
    method: 'POST',
    body: { phone: lazyPhone, password: 'LazyQrUserPass!99' },
  });
  const lazyTok = loginQr.json.data.accessToken as string;

  const qr1 = await apiReq('/api/me/qr-token', { token: lazyTok });
  assert.equal(qr1.status, 200);
  const code1 = qr1.json.data.tokenCode as string;
  assert.match(code1, /^OOK-QR-[0-9a-f]{32}$/); // >= 128 bits randomness

  const qrRot = await apiReq('/api/me/qr-token/rotate', { method: 'POST', token: lazyTok });
  assert.equal(qrRot.status, 200);
  const code2 = qrRot.json.data.tokenCode as string;
  assert.match(code2, /^OOK-QR-[0-9a-f]{32}$/);
  assert.notEqual(code2, code1);
});

test('6. Expired JWT fails 401, ProductionOtpProvider blocks seed phones, and dev login is 404 in prod', async () => {
  // ProductionOtpProvider blocks synthetic seed phone numbers
  const prodOtp = new ProductionOtpProvider();
  await assert.rejects(() => prodOtp.sendOtp('+919000000011', '123456'), /synthetic seeded/);
  await assert.rejects(() => prodOtp.sendOtp('+919876543210', '123456'), /SMS provider not configured/);

  // Short TTL token expiry check (1s)
  const shortEnv: NodeJS.ProcessEnv = { ...testEnv, ACCESS_TOKEN_TTL_SEC: '1' };
  const shortApp = createApp({ db, otpProvider: new DevOtpProvider(shortEnv), rateLimiter: new InMemoryRateLimiter(), env: shortEnv });
  const shortSrv = http.createServer(shortApp);
  await new Promise<void>((resolve) => shortSrv.listen(0, '127.0.0.1', () => resolve()));
  try {
    const shortUrl = `http://127.0.0.1:${(shortSrv.address() as AddressInfo).port}`;
    const u11Short = await db('app_user').where({ phone_e164: '+919000000011' }).first();
    const { deriveSeedPassword } = await import('../../server/services/passwordService.js');
    const loginRes = await fetch(`${shortUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919000000011', password: deriveSeedPassword(String(u11Short.id), TEST_SEED_PASSWORD_SECRET) }),
    });
    const loginJson = (await loginRes.json()) as { data: { accessToken: string } };
    await new Promise((r) => setTimeout(r, 1200));
    const meRes = await fetch(`${shortUrl}/api/me`, {
      headers: { Authorization: `Bearer ${loginJson.data.accessToken}` },
    });
    assert.equal(meRes.status, 401);
  } finally {
    await new Promise<void>((resolve) => shortSrv.close(() => resolve()));
  }

  // Dev login returns 404 when ALLOW_DEV_AUTH=false
  const noDevEnv: NodeJS.ProcessEnv = { ...testEnv, ALLOW_DEV_AUTH: 'false' };
  const noDevApp = createApp({ db, otpProvider: new ProductionOtpProvider(), rateLimiter: new InMemoryRateLimiter(), env: noDevEnv });
  const noDevSrv = http.createServer(noDevApp);
  await new Promise<void>((resolve) => noDevSrv.listen(0, '127.0.0.1', () => resolve()));
  try {
    const noDevUrl = `http://127.0.0.1:${(noDevSrv.address() as AddressInfo).port}`;
    const res = await fetch(`${noDevUrl}/api/dev/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'customer' }),
    });
    assert.equal(res.status, 404);
  } finally {
    await new Promise<void>((resolve) => noDevSrv.close(() => resolve()));
  }

  // Production env (clean unseeded env check + dev/login & legacy SQLite route return 404)
  const prodCleanEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in',
    JWT_SECRET: 'prod-suite-jwt-secret-key-at-least-32-chars-01',
    OTP_HMAC_SECRET: 'prod-suite-otp-secret-key-at-least-32-chars-02',
    ALLOW_DEV_AUTH: 'false',
    ALLOW_DEV_SEED: 'false',
  };
  const prodApp = createApp({ db, otpProvider: new ProductionOtpProvider(), rateLimiter: new InMemoryRateLimiter(), env: prodCleanEnv });
  const prodSrv = http.createServer(prodApp);
  await new Promise<void>((resolve) => prodSrv.listen(0, '127.0.0.1', () => resolve()));
  try {
    const prodUrl = `http://127.0.0.1:${(prodSrv.address() as AddressInfo).port}`;
    const devRes = await fetch(`${prodUrl}/api/dev/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'customer' }),
    });
    assert.equal(devRes.status, 404);

    const legacyRes = await fetch(`${prodUrl}/api/orders`);
    assert.equal(legacyRes.status, 404);

    const legacyQualityRes = await fetch(`${prodUrl}/api/quality`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test' }),
    });
    assert.equal(legacyQualityRes.status, 404);

    const legacyAddRes = await fetch(`${prodUrl}/api/shopkeeper/add-product`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test' }),
    });
    assert.equal(legacyAddRes.status, 404);

    const pubShopsRes = await fetch(`${prodUrl}/api/shops`);
    assert.equal(pubShopsRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => prodSrv.close(() => resolve()));
  }

  // Dev login must return 404 outside development even if ALLOW_DEV_AUTH=true (e.g. NODE_ENV=staging)
  const stagingEnv: NodeJS.ProcessEnv = { ...testEnv, NODE_ENV: 'staging', ALLOW_DEV_AUTH: 'true' };
  const stagingApp = createApp({ db, otpProvider: new ProductionOtpProvider(), rateLimiter: new InMemoryRateLimiter(), env: stagingEnv });
  const stagingSrv = http.createServer(stagingApp);
  await new Promise<void>((resolve) => stagingSrv.listen(0, '127.0.0.1', () => resolve()));
  try {
    const stagingUrl = `http://127.0.0.1:${(stagingSrv.address() as AddressInfo).port}`;
    const stagingRes = await fetch(`${stagingUrl}/api/dev/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'customer' }),
    });
    assert.equal(stagingRes.status, 404);
  } finally {
    await new Promise<void>((resolve) => stagingSrv.close(() => resolve()));
  }
});
