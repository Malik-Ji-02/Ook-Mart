import 'dotenv/config';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test, { after, before } from 'node:test';
import type { Knex } from 'knex';
import {
  assertProdSafeStartup,
  assertSeedAllowed,
  DEV_DEFAULT_JWT_SECRET,
  DEV_DEFAULT_OTP_SECRET,
  hasSeedMarkersInDb,
  validateEnvFlags,
} from '../../server/config/envGuard.js';
import { createKnex } from '../../server/db/knex.js';
import { mapNumber, pickCol } from '../../server/db/rowMapper.js';
import { seedAll } from '../../scripts/seed/index.js';
import { SeedCalculator } from '../../scripts/seed/gstCalculator.js';
import { isSyntheticTestGstin, isValidEan13, isValidGstinChecksum, makeSyntheticEan13, makeSyntheticGstin } from '../../scripts/seed/validators.js';
import { verifySeedInvariants } from '../../scripts/seed-verify.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured before running tests/db/seed.test.ts');

let db: Knex;

before(async () => {
  db = createKnex({ connectionString: TEST_URL });
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
});

after(async () => {
  if (db) await db.destroy();
});

test('1. envGuard rejects dev flags, missing CORS, and seeded DB rows in production', async () => {
  assert.throws(
    () => validateEnvFlags({ NODE_ENV: 'production', ALLOW_DEV_AUTH: 'true', CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in' }),
    /ALLOW_DEV_AUTH=true/,
  );
  assert.throws(
    () => validateEnvFlags({ NODE_ENV: 'production', ALLOW_DEV_SEED: 'true', CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in' }),
    /ALLOW_DEV_SEED=true/,
  );
  assert.throws(
    () => validateEnvFlags({ NODE_ENV: 'production', SEED_PASSWORD_SECRET: 'some-secret', CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in' }),
    /SEED_PASSWORD_SECRET/,
  );
  assert.throws(
    () => validateEnvFlags({ NODE_ENV: 'production', CORS_ALLOWED_ORIGINS: '' }),
    /CORS_ALLOWED_ORIGINS/,
  );
  assert.throws(
    () => validateEnvFlags({ NODE_ENV: 'production', CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in' }),
    /JWT_SECRET/,
  );
  assert.throws(
    () =>
      validateEnvFlags({
        NODE_ENV: 'production',
        CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in',
        JWT_SECRET: DEV_DEFAULT_JWT_SECRET,
        OTP_HMAC_SECRET: 'test-prod-otp-secret-value-at-least-32-chars-02',
      }),
    /JWT_SECRET/,
  );
  assert.throws(
    () =>
      validateEnvFlags({
        NODE_ENV: 'production',
        CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in',
        JWT_SECRET: 'test-prod-jwt-secret-value-at-least-32-chars-01',
      }),
    /OTP_HMAC_SECRET/,
  );
  assert.throws(
    () =>
      validateEnvFlags({
        NODE_ENV: 'production',
        CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in',
        JWT_SECRET: 'test-prod-jwt-secret-value-at-least-32-chars-01',
        OTP_HMAC_SECRET: DEV_DEFAULT_OTP_SECRET,
      }),
    /OTP_HMAC_SECRET/,
  );
  assert.doesNotThrow(() =>
    validateEnvFlags({
      NODE_ENV: 'production',
      CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in',
      JWT_SECRET: 'test-prod-jwt-secret-value-at-least-32-chars-01',
      OTP_HMAC_SECRET: 'test-prod-otp-secret-value-at-least-32-chars-02',
    }),
  );

  assert.throws(() => assertSeedAllowed({ NODE_ENV: 'production', ALLOW_DEV_SEED: 'true' }), /production/);
  assert.throws(() => assertSeedAllowed({ NODE_ENV: 'development', ALLOW_DEV_SEED: 'false' }), /ALLOW_DEV_SEED/);
  assert.throws(() => assertSeedAllowed({ NODE_ENV: 'development', ALLOW_DEV_SEED: 'true', DATABASE_URL: 'postgres://127.0.0.1/ookmart_test' }), /SEED_PASSWORD_SECRET/);
  assert.throws(() => assertSeedAllowed({ NODE_ENV: 'staging', ALLOW_DEV_SEED: 'true' }, { requireDevNodeEnv: true }), /development/);
});

test('2. Validators produce valid-checksum synthetic GSTINs (4th char X) and prefix-2 EAN-13s', () => {
  const gstin = makeSyntheticGstin('06', '1042');
  assert.equal(gstin.length, 15);
  assert.equal(gstin[5], 'X'); // 4th PAN character (index 5 of GSTIN) is non-real 'X'
  assert.ok(isValidGstinChecksum(gstin));
  assert.ok(isSyntheticTestGstin(gstin));
  assert.equal(isValidGstinChecksum(`${gstin.slice(0, 14)}${gstin[14] === '0' ? '1' : '0'}`), false);

  for (let i = 1; i <= 25; i++) {
    const ean = makeSyntheticEan13(i);
    assert.ok(ean.startsWith('2'));
    assert.ok(isValidEan13(ean));
  }
});

test('3. SeedCalculator computes exact integer-paise pre-tax discounts, intra/inter-state GST, local, and wholesale', () => {
  // Intra-state retail GST (inclusive back-calculation + proportional discount remainder)
  const intra = SeedCalculator.calculateRetailBill({
    billCat: 'gst',
    shopStateCode: '06',
    posStateCode: '06',
    lines: [
      { invItemId: 'a', itemTitle: 'Oil', packLabel: '1 L', hsnCode: '1515', qty: 2, unitMrpPaise: 19000, unitSellPaise: 18000, gstBps: 500 },
      { invItemId: 'b', itemTitle: 'Soap', packLabel: '100 g', hsnCode: '3401', qty: 1, unitMrpPaise: 11000, unitSellPaise: 10000, gstBps: 1800 },
    ],
    discPaise: 700,
    tierDiscPaise: 300, // 1000 total discount across 46000 gross
    delivFeePaise: 2500,
  });
  assert.equal(intra.subtotalPaise, 46000);
  assert.equal(intra.discPaise + intra.tierDiscPaise, 1000);
  assert.equal(intra.lines.reduce((a, l) => a + l.lineDiscPaise, 0), 1000);
  assert.equal(intra.igstPaise, 0);
  assert.equal(intra.taxablePaise + intra.cgstPaise + intra.sgstPaise, 45000);
  assert.equal(intra.totalPaise, 45000 + 2500);

  // Inter-state retail GST (IGST only)
  const inter = SeedCalculator.calculateRetailBill({
    billCat: 'gst',
    shopStateCode: '07',
    posStateCode: '06',
    lines: [
      { invItemId: 'c', itemTitle: 'Butter', packLabel: '500 g', hsnCode: '0405', qty: 1, unitMrpPaise: 28000, unitSellPaise: 22400, gstBps: 1200 },
    ],
  });
  assert.equal(inter.cgstPaise, 0);
  assert.equal(inter.sgstPaise, 0);
  assert.equal(inter.taxablePaise, 20000);
  assert.equal(inter.igstPaise, 2400);

  // Local unregistered shop (0 tax)
  const local = SeedCalculator.calculateRetailBill({
    billCat: 'local',
    shopStateCode: '06',
    posStateCode: '06',
    lines: [
      { invItemId: 'd', itemTitle: 'Detergent', packLabel: '1 kg', hsnCode: '3402', qty: 1, unitMrpPaise: 15000, unitSellPaise: 14000, gstBps: 1800 },
    ],
  });
  assert.equal(local.cgstPaise + local.sgstPaise + local.igstPaise, 0);
  assert.equal(local.taxablePaise, 14000);

  // Wholesale mixed price_incl_tax = true & false
  const ws = SeedCalculator.calculateWholesaleOrder([
    { invItemId: 'w1', itemTitle: 'Bulk Rice (Incl)', qty: 2, unitPaise: 105000, priceInclTax: true, gstBps: 500 },
    { invItemId: 'w2', itemTitle: 'Bulk Gel (Excl)', qty: 1, unitPaise: 100000, priceInclTax: false, gstBps: 1800 },
  ]);
  assert.equal(ws.lines[0].taxPaise, 10000);
  assert.equal(ws.lines[0].lineTotPaise, 210000);
  assert.equal(ws.lines[1].taxPaise, 18000);
  assert.equal(ws.lines[1].lineTotPaise, 118000);
  assert.equal(ws.totalPaise, 328000);
});

test('4. seedAll is idempotent across consecutive runs, passes all invariants, and blocks prod startup when seeded', async () => {
  const seedEnv = {
    ...process.env,
    SEED_CENTER_LAT: '29.3885',
    SEED_CENTER_LNG: '76.9652',
    SEED_CITY_CODE: 'panipat_in',
    SEED_PASSWORD_SECRET: process.env.SEED_PASSWORD_SECRET || 'test-seed-password-secret-at-least-32-chars',
  };
  await seedAll(db, seedEnv);
  const countsAfterRun1 = await db('bill_doc').count({ cnt: '*' }).first();
  const invAfterRun1 = await db('shop_inventory').count({ cnt: '*' }).first();

  await seedAll(db, seedEnv);
  const countsAfterRun2 = await db('bill_doc').count({ cnt: '*' }).first();
  const invAfterRun2 = await db('shop_inventory').count({ cnt: '*' }).first();

  assert.equal(
    mapNumber(pickCol(countsAfterRun1 as Record<string, unknown>, 'cnt'), 'cnt'),
    mapNumber(pickCol(countsAfterRun2 as Record<string, unknown>, 'cnt'), 'cnt'),
  );
  assert.equal(
    mapNumber(pickCol(invAfterRun1 as Record<string, unknown>, 'cnt'), 'cnt'),
    mapNumber(pickCol(invAfterRun2 as Record<string, unknown>, 'cnt'), 'cnt'),
  );

  await verifySeedInvariants(db);
  const userCnt = mapNumber(pickCol((await db('app_user').count({ cnt: '*' }).first()) as Record<string, unknown>, 'cnt'), 'cnt');
  const credCnt = mapNumber(pickCol((await db('user_credential').count({ cnt: '*' }).first()) as Record<string, unknown>, 'cnt'), 'cnt');
  assert.equal(credCnt, userCnt, 'Every seeded app_user must have a user_credential row');

  // Confirm DB guard detects seeded rows under NODE_ENV=production
  assert.equal(await hasSeedMarkersInDb(db), true);
  await assert.rejects(
    () =>
      assertProdSafeStartup(
        {
          NODE_ENV: 'production',
          CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in',
          JWT_SECRET: 'unit-test-'.repeat(4),
          OTP_HMAC_SECRET: 'unit-hmac-'.repeat(4),
        },
        db,
      ),
    /Dev seed data markers detected/,
  );
});

test('5. Server entrypoint refuses startup in production when ALLOW_DEV_SEED=true', () => {
  assert.throws(
    () =>
      execFileSync('npx', ['tsx', 'server/index.ts'], {
        env: {
          ...process.env,
          NODE_ENV: 'production',
          ALLOW_DEV_SEED: 'true',
          CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in',
        },
        stdio: 'pipe',
      }),
    /ALLOW_DEV_SEED=true|Command failed/,
  );
});
