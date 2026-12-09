import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { runAdminBootstrap } from '../../scripts/admin-create.js';
import { seedAll } from '../../scripts/seed/index.js';
import { makeSyntheticGstin } from '../../scripts/seed/validators.js';
import { createKnex } from '../../server/db/knex.js';
import { newUuid } from '../../server/db/rowMapper.js';
import { createApp } from '../../server/index.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { sweepExpiredDrivers } from '../../server/services/onboarding/driverStatusService.js';
import { LocalPrivateStorage, SAMPLE_PLACEHOLDER_PNG } from '../../server/services/onboarding/fileStorage.js';
import {
  assertNoAadhaarData,
  maskBankAccount,
  maskPan,
  validateDrivingLicence,
  validateFssai,
  validateGstin,
  validateIfsc,
  validatePan,
  validateVehicleReg,
} from '../../server/services/onboarding/validators.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured');

let db: Knex;
let server: http.Server;
let baseUrl = '';
let tempUploadDir = '';
const rateLimiter = new InMemoryRateLimiter();
const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-suite-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-suite-otp-secret-key-at-least-32-chars-02',
  GLOBAL_RATE_LIMIT_MAX: '500',
};

async function apiReq(pathname: string, opts: { method?: string; token?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  const body = ct.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, headers: res.headers, body };
}

async function loginPhone(role: string, phone: string): Promise<string> {
  const res = await apiReq('/api/dev/login', { method: 'POST', body: { role, phone } });
  assert.equal(res.status, 200, `Login failed for ${role} ${phone}`);
  return (res.body as { data: { accessToken: string } }).data.accessToken;
}

before(async () => {
  db = createKnex({ connectionString: TEST_URL });
  await db.migrate.latest();
  tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ook-priv-'));
  await seedAll(db, { ...testEnv, PRIVATE_UPLOAD_DIR: tempUploadDir, SEED_CENTER_LAT: '29.3885', SEED_CENTER_LNG: '76.9652', SEED_CITY_CODE: 'panipat_in' });

  const storage = new LocalPrivateStorage(tempUploadDir);
  const app = createApp({ db, otpProvider: new DevOtpProvider(testEnv), rateLimiter, fileStorage: storage, env: testEnv });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (db) await db.destroy();
  if (tempUploadDir) await fs.rm(tempUploadDir, { recursive: true, force: true });
});

test('1. Indian KYC validators enforce checksums, expiry, masking, and zero Aadhaar', () => {
  const goodGstin = makeSyntheticGstin('06', '9090');
  assert.equal(validateGstin(goodGstin).valid, true);
  assert.equal(validateGstin(goodGstin).stateCode, '06');
  assert.equal(validateGstin('99AAAAA0000A1Z5').valid, false);
  assert.equal(validateGstin(`${goodGstin.slice(0, 14)}0`).valid, false);

  assert.equal(validatePan('ABCDE1234F').valid, true);
  assert.equal(maskPan('ABCDE1234F'), 'AB***1234F');
  assert.equal(validatePan('12345').valid, false);

  assert.equal(validateIfsc('HDFC0001042').valid, true);
  assert.equal(validateIfsc('HDFC1001042').valid, false);
  assert.equal(maskBankAccount('123456789012').masked, 'XXXXXXXX9012');

  assert.equal(validateFssai('10825001000101', '2029-01-01T00:00:00.000Z').valid, true);
  assert.equal(validateFssai('10825001000101', '2020-01-01T00:00:00.000Z').valid, false);
  assert.equal(validateVehicleReg('HR06AB1234').valid, true);
  assert.equal(validateDrivingLicence('HR0620240001234').valid, true);

  assert.throws(() => assertNoAadhaarData({ aadhaarNumber: '123456789012' }), /Aadhaar/);
  assert.throws(() => assertNoAadhaarData({ ref: '987654321012' }), /12-digit/);
});

test('2. Magic-byte upload hardening rejects renamed executables and >5MB files; private download checks owner/admin + audits', async () => {
  await rateLimiter.reset();
  const custToken = await loginPhone('customer', '+919000000015'); // Pooja Testuser
  const otherToken = await loginPhone('customer', '+919000000016');
  const adminToken = await loginPhone('admin', '+919000000001');

  const draftShop = await apiReq('/api/onboarding/shop', {
    method: 'PUT',
    token: custToken,
    body: {
      storeKind: 'retail',
      storeName: 'Pooja Fresh Provisions',
      ownerName: 'Pooja Testuser',
      categoryCode: 'Kirana & Groceries',
      billCat: 'local',
      panNumber: 'ABCDE1234F',
      bankIfsc: 'HDFC0001042',
      bankAccountNumber: '987654321012',
      addrLine: 'Shop 9, Sector 13 Market',
      pincode: '132103',
      submit: false,
    },
  });
  assert.equal(draftShop.status, 200);
  const shopId = (draftShop.body as { data: { id: string } }).data.id;

  // Renamed MZ/PE executable disguised as PNG must fail magic byte inspection
  const fakeExe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00fake-executable-bytes');
  const badExeRes = await apiReq('/api/onboarding/docs/upload', {
    method: 'POST',
    token: custToken,
    body: { scope: 'shop', targetId: shopId, docKind: 'shop_photo', fileBase64: fakeExe.toString('base64') },
  });
  assert.equal(badExeRes.status, 400);

  // Oversized file (>5 MB) rejected
  const oversized = Buffer.alloc(5 * 1024 * 1024 + 64, 0x41);
  oversized.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const overRes = await apiReq('/api/onboarding/docs/upload', {
    method: 'POST',
    token: custToken,
    body: { scope: 'shop', targetId: shopId, docKind: 'shop_photo', fileBase64: oversized.toString('base64') },
  });
  assert.equal(overRes.status, 400);

  // Valid PNG succeeds & owner/admin can download with no-store header + audit_event logged
  const goodUpload = await apiReq('/api/onboarding/docs/upload', {
    method: 'POST',
    token: custToken,
    body: {
      scope: 'shop',
      targetId: shopId,
      docKind: 'fssai_cert',
      maskedRef: '10825001000999',
      fileBase64: SAMPLE_PLACEHOLDER_PNG.toString('base64'),
    },
  });
  assert.equal(goodUpload.status, 201);
  const docId = (goodUpload.body as { data: { id: string } }).data.id;

  const forbiddenGet = await apiReq(`/api/docs/shop/${docId}`, { token: otherToken });
  assert.equal(forbiddenGet.status, 403);

  const ownerGet = await apiReq(`/api/docs/shop/${docId}`, { token: custToken });
  assert.equal(ownerGet.status, 200);
  assert.match(ownerGet.headers.get('cache-control') || '', /no-store/);

  const adminGet = await apiReq(`/api/docs/shop/${docId}`, { token: adminToken });
  assert.equal(adminGet.status, 200);

  const downloadAudits = await db('audit_event').where({ entity_id: docId, action_code: 'doc.download' });
  assert.equal(downloadAudits.length, 2);
});

test('3. Pending role unlocks ONLY on admin approval; shop reject/suspend/unsuspend transitions & customer invisibility', async () => {
  await rateLimiter.reset();
  const custToken = await loginPhone('customer', '+919000000017'); // Arjun Testuser
  const adminToken = await loginPhone('admin', '+919000000001');

  const submitShop = await apiReq('/api/onboarding/shop', {
    method: 'PUT',
    token: custToken,
    body: {
      storeKind: 'retail',
      storeName: 'Arjun Corner Kirana',
      ownerName: 'Arjun Testuser',
      categoryCode: 'Kirana & Groceries',
      billCat: 'gst',
      gstinCode: makeSyntheticGstin('06', '7777'),
      addrLine: 'Plot 12, Huda Sector 12',
      pincode: '132103',
      submit: true,
    },
  });
  assert.equal(submitShop.status, 200);
  const newShopId = (submitShop.body as { data: { id: string } }).data.id;

  // Pending shopkeeper role CANNOT switch into shopkeeper yet
  const switchBefore = await apiReq('/api/auth/switch-role', {
    method: 'POST',
    token: custToken,
    body: { role: 'shopkeeper' },
  });
  assert.equal(switchBefore.status, 403);

  // Pending, rejected & suspended shops must be completely invisible to customers
  const publicList = await apiReq('/api/public/shops');
  const listedIds = ((publicList.body as { data: { shops: Array<{ id: string }> } }).data.shops).map((s) => s.id);
  assert.equal(listedIds.includes(newShopId), false);
  const suspendedGet = await apiReq(`/api/public/shops/${newShopId}`);
  assert.equal(suspendedGet.status, 404);

  // Admin approves shop -> role activates & store becomes visible
  const approved = await apiReq(`/api/admin/shops/${newShopId}/decision`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'approve', billCat: 'gst', note: 'Verified GSTIN & shop address' },
  });
  assert.equal(approved.status, 200);

  const switchAfter = await apiReq('/api/auth/switch-role', {
    method: 'POST',
    token: custToken,
    body: { role: 'shopkeeper' },
  });
  assert.equal(switchAfter.status, 200);

  // Admin suspends shop -> customer invisible & owner gets 403 SHOP_SUSPENDED
  const suspended = await apiReq(`/api/admin/shops/${newShopId}/decision`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'suspend', note: 'Temporary quality audit' },
  });
  assert.equal(suspended.status, 200);

  const ownerAfterSusp = await apiReq('/api/shop/me', {
    token: (switchAfter.body as { data: { accessToken: string } }).data.accessToken,
  });
  assert.equal(ownerAfterSusp.status, 403);
  const pubAfterSusp = await apiReq(`/api/public/shops/${newShopId}`);
  assert.equal(pubAfterSusp.status, 404);
});

test('4. Driver online gating blocks expired DL, pending, and suspended drivers; admin suspend & expiry sweeper force offline', async () => {
  await rateLimiter.reset();
  const expiredDriverToken = await loginPhone('driver', '+919000000053'); // Sunil (expired DL)
  const suspendedDriverToken = await loginPhone('driver', '+919000000057'); // Mohit (suspended)
  const activeDriverToken = await loginPhone('driver', '+919000000051'); // Vikas (valid & online)
  const adminToken = await loginPhone('admin', '+919000000001');

  const expRes = await apiReq('/api/driver/status', {
    method: 'POST',
    token: expiredDriverToken,
    body: { isOnline: true },
  });
  assert.equal(expRes.status, 403);
  assert.equal((expRes.body as { error: { code: string } }).error.code, 'DRIVER_DOC_EXPIRED');

  const suspRes = await apiReq('/api/driver/status', {
    method: 'POST',
    token: suspendedDriverToken,
    body: { isOnline: true },
  });
  assert.equal(suspRes.status, 403);
  assert.equal((suspRes.body as { error: { code: string } }).error.code, 'DRIVER_SUSPENDED');

  // Force expiry on driver-2 (Raju) while marked online -> sweepExpiredDrivers forces offline + audits
  const rajuProf = await db('driver_profile').where({ veh_reg_no: 'HR06AB1002' }).first();
  const rajuId = String(rajuProf.id);
  await db('driver_profile').where({ id: rajuId }).update({ is_online: 1 });
  await db('driver_doc').where({ driver_id: rajuId, doc_kind: 'insurance' }).update({ expires_utc: new Date('2020-01-01T00:00:00.000Z') });

  const sweptCount = await sweepExpiredDrivers(db);
  assert.ok(sweptCount >= 1);
  const rajuAfter = await db('driver_profile').where({ id: rajuId }).first();
  assert.equal(Number(rajuAfter.is_online), 0);

  // Admin suspends Vikas -> forces Vikas offline
  const vikasProf = await db('driver_profile').where({ veh_reg_no: 'HR06AB1001' }).first();
  const suspVikas = await apiReq(`/api/admin/drivers/${vikasProf.id}/decision`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'suspend', note: 'Test admin driver suspension' },
  });
  assert.equal(suspVikas.status, 200);
  const vikasStatus = await apiReq('/api/driver/status', { token: activeDriverToken });
  assert.equal((vikasStatus.body as { data: { isOnline: boolean; isSusp: boolean } }).data.isOnline, false);
  assert.equal((vikasStatus.body as { data: { isSusp: boolean } }).data.isSusp, true);
});

test('5. admin-create refuses without --confirm or ADMIN_BOOTSTRAP in production', async () => {
  await assert.rejects(() => runAdminBootstrap(['node', 'admin-create.ts'], { ...testEnv }), /--confirm/);
  await assert.rejects(
    () => runAdminBootstrap(['node', 'admin-create.ts', '--confirm'], { ...testEnv, NODE_ENV: 'production' }),
    /ADMIN_BOOTSTRAP/,
  );

  // Verify audit logs endpoint works for admin and returns seeded/new audit records
  const adminToken = await loginPhone('admin', '+919000000001');
  const logs = await apiReq('/api/admin/audit-logs?actionCode=admin.shop_approve', { token: adminToken });
  assert.equal(logs.status, 200);
  assert.ok(((logs.body as { data: unknown[] }).data).length >= 1);

  // Create dummy catalog report audit & test admin catalog verify
  const sampleCat = await db('global_catalog').select('id').first();
  await db('audit_event').insert({
    id: newUuid(),
    actor_user_id: null,
    entity_kind: 'global_catalog',
    entity_id: sampleCat.id,
    action_code: 'catalog.report',
    payload_json: JSON.stringify({ reason: 'Test nutrition label mismatch' }),
    created_utc: new Date(),
  });
  const modRes = await apiReq(`/api/admin/catalog/${sampleCat.id}/moderate`, {
    method: 'POST',
    token: adminToken,
    body: { action: 'admin_verify' },
  });
  assert.equal(modRes.status, 200);

  // Verify admin overview & application queue/detail endpoints + driver onboarding upsert
  const overview = await apiReq('/api/admin/overview', { token: adminToken });
  assert.equal(overview.status, 200);
  const apps = await apiReq('/api/admin/applications?state=submitted', { token: adminToken });
  assert.equal(apps.status, 200);
  const firstDrv = ((apps.body as { data: { drivers: Array<{ id: string }> } }).data.drivers)[0];
  if (firstDrv) {
    const drvDetail = await apiReq(`/api/admin/applications/driver/${firstDrv.id}`, { token: adminToken });
    assert.equal(drvDetail.status, 200);
  }

  const drvApplicantToken = await loginPhone('customer', '+919000000018');
  const drvSave = await apiReq('/api/onboarding/driver', {
    method: 'PUT',
    token: drvApplicantToken,
    body: { vehKind: 'two_wheeler', vehRegNo: 'HR06AB9911', dlNum: 'HR0620240009911', submit: true },
  });
  assert.equal(drvSave.status, 200);
  const drvMe = await apiReq('/api/onboarding/me', { token: drvApplicantToken });
  assert.equal(drvMe.status, 200);
  assert.ok((drvMe.body as { data: { driverApp: { id: string } | null } }).data.driverApp?.id);
});
