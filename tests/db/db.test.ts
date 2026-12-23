import 'dotenv/config';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test, { after, before } from 'node:test';
import type { Knex } from 'knex';
import { createKnex, withTransaction } from '../../server/db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  newUuid,
  parseDbTimestampToUtcIso,
  toDbString,
} from '../../server/db/rowMapper.js';
import { ShopRepo } from '../../server/repositories/ShopRepo.js';
import { UserRepo } from '../../server/repositories/UserRepo.js';
import { runSchemaLint } from './schemaLint.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured in .env before running tests/db/db.test.ts');

let db: Knex;

before(async () => {
  db = createKnex({ connectionString: TEST_URL });
});

after(async () => {
  if (db) await db.destroy();
});

test('1. Migrations run cleanly up -> down -> up again on ookmart_test', async () => {
  await db.migrate.latest();
  const [downBatch, downLog] = await db.migrate.rollback(undefined, true);
  assert.ok(downBatch >= 0);
  assert.ok(downLog.length >= 14, `Expected >= 14 migrations rolled back, got ${downLog.length}`);

  const [upBatch, upLog] = await db.migrate.latest();
  assert.ok(upBatch >= 1);
  assert.equal(upLog.length, 14, `Expected 14 domain migrations re-applied cleanly, got ${upLog.length}`);

  // Confirm Knex migration tables exist and no custom schema_migr table exists
  const hasKnexMigr = await db.schema.hasTable('knex_migrations');
  const hasSchemaMigr = await db.schema.hasTable('schema_migr');
  assert.equal(hasKnexMigr, true);
  assert.equal(hasSchemaMigr, false);
});

test('2. Schema lint passes all Oracle-portability, FK index, CHAR length, and helper rules', async () => {
  const result = await runSchemaLint(db);
  assert.ok(result.tablesChecked >= 19, `Expected all domain tables, found ${result.tablesChecked}`);
  assert.deepEqual(result.violations, [], `Schema lint violations:\n${result.violations.join('\n')}`);
});

test('3. Database constraints reject sell > mrp, negative stock, duplicate (shop_id, tier_code), wrong CHAR length, and duplicate bill_no_key', async () => {
  const userRepo = new UserRepo(db);
  const shopRepo = new ShopRepo(db);
  const suffix = String(Date.now()).slice(-8);

  const owner = await userRepo.upsertUser({
    id: newUuid(),
    fullName: 'Constraint Shopkeeper',
    phoneE164: `+9198${suffix}`,
  });

  const shop = await shopRepo.upsertShop({
    id: newUuid(),
    ownerUserId: owner.id,
    storeName: 'Constraint Test Store',
    storeKind: 'retail',
    billCat: 'gst',
    gstinCode: '06AAAAA0000A1Z5',
    stateCode: '06',
    latDec: 29.3885,
    lngDec: 76.9652,
  });

  const catId = newUuid();
  await db('global_catalog').insert({
    id: catId,
    barcode_ean: `890${suffix}`,
    item_name: `Test Milk ${suffix}`,
    brand_name: 'Vita',
    pack_qty: '500',
    pack_unit: 'ml',
    norm_name: `test milk ${suffix}`,
    norm_brand: 'vita',
    norm_qty: '500',
    norm_unit: 'ml',
    verify_state: 'shopkeeper_confirmed',
    gst_bps: 0,
  });

  // 3a. DB rejects sell_paise > mrp_paise
  await assert.rejects(
    () =>
      db('shop_inventory').insert({
        id: newUuid(),
        shop_id: shop.id,
        cat_item_id: catId,
        mrp_paise: 5000,
        sell_paise: 5500,
        stock_qty: 10,
        resv_qty: 0,
        low_thresh: 2,
        hsn_conf: 1,
        is_active: 1,
      }),
    /ck_inv_sell/i,
  );

  // 3b. DB rejects negative stock_qty
  await assert.rejects(
    () =>
      db('shop_inventory').insert({
        id: newUuid(),
        shop_id: shop.id,
        cat_item_id: catId,
        mrp_paise: 5000,
        sell_paise: 4500,
        stock_qty: -1,
        resv_qty: 0,
        low_thresh: 2,
        hsn_conf: 1,
        is_active: 1,
      }),
    /ck_inv_stock/i,
  );

  // 3c. DB rejects duplicate (shop_id, tier_code)
  await db('shop_tier_cfg').insert({
    id: newUuid(),
    shop_id: shop.id,
    tier_code: 'gold',
    tier_rank: 3,
    min_spend_paise: 250000,
    disc_bps: 300,
  });
  await assert.rejects(
    () =>
      db('shop_tier_cfg').insert({
        id: newUuid(),
        shop_id: shop.id,
        tier_code: 'gold',
        tier_rank: 3,
        min_spend_paise: 300000,
        disc_bps: 400,
      }),
    /uq_shop_tier|duplicate key/i,
  );

  // 3d. Bill bill_no_key behavior: allows multiple NULL bill_no_key drafts in same shop (for Oracle parity),
  //     and rejects duplicate non-null bill_no_key once paid.
  const draft1 = newUuid();
  const draft2 = newUuid();
  await db('bill_doc').insert([
    {
      id: draft1,
      bill_no: null,
      bill_no_key: null,
      shop_id: shop.id,
      bill_cat: 'gst',
      bill_state: 'draft',
    },
    {
      id: draft2,
      bill_no: null,
      bill_no_key: null,
      shop_id: shop.id,
      bill_cat: 'gst',
      bill_state: 'draft',
    },
  ]);

  const paidBillId = newUuid();
  const paidKey = `${shop.id}_VK2627/000001`;
  await db('bill_doc').insert({
    id: paidBillId,
    bill_no: 'VK2627/000001',
    bill_no_key: paidKey,
    shop_id: shop.id,
    bill_cat: 'gst',
    bill_state: 'paid',
    is_immutable: 1,
  });
  await assert.rejects(
    () =>
      db('bill_doc').insert({
        id: newUuid(),
        bill_no: 'VK2627/000001',
        bill_no_key: paidKey,
        shop_id: shop.id,
        bill_cat: 'gst',
        bill_state: 'paid',
        is_immutable: 1,
      }),
    /uq_bill_no_key|duplicate key|ORA-00001/i,
  );

  // 3f. Database guards reject transitioning paid/closed bills to cancelled and make cancelled terminal
  await assert.rejects(
    () => db('bill_doc').where({ id: paidBillId }).update({ bill_state: 'cancelled' }),
    /cancelled|immutable|ck_bill_immut_st|ORA-20002|ORA-02290/i,
  );
  await assert.rejects(
    () => db('bill_doc').where({ id: paidBillId }).update({ bill_state: 'cancelled', is_immutable: 0 }),
    /immutable|cancelled|ORA-20002/i,
  );
  await assert.rejects(
    () => db('bill_doc').where({ id: paidBillId }).update({ total_paise: 99999 }),
    /immutable|cannot be modified|ORA-20004/i,
  );
  await db('bill_doc').where({ id: draft1 }).update({ bill_state: 'cancelled' });
  await assert.rejects(
    () => db('bill_doc').where({ id: draft1 }).update({ bill_state: 'verified' }),
    /cancelled bill is terminal|ORA-20001/i,
  );

  // 3e. CHAR length check rejects non-36 char id and non-2 char state_code
  await assert.rejects(
    () =>
      db('app_user').insert({
        id: 'short-id',
        full_name: 'Bad ID',
        phone_e164: '+919000000000',
        is_active: 1,
      }),
    /ck_usr_id_len/i,
  );
  await assert.rejects(
    () =>
      db('shop_store').insert({
        id: newUuid(),
        owner_user_id: owner.id,
        store_name: 'Bad State Code Store',
        store_kind: 'retail',
        bill_cat: 'gst',
        state_code: '6',
        verify_state: 'pending',
        lat_dec: 29.38,
        lng_dec: 76.96,
      }),
    /ck_shp_state_code_len/i,
  );

  // Clean up test records
  await db('bill_doc').where({ shop_id: shop.id }).delete();
  await db('shop_tier_cfg').where({ shop_id: shop.id }).delete();
  await db('global_catalog').where({ id: catId }).delete();
  await db('shop_store').where({ id: shop.id }).delete();
  await db('app_user').where({ id: owner.id }).delete();
});

test('4. withTransaction rolls back all writes when error is thrown', async () => {
  const userRepo = new UserRepo(db);
  const phone = `+9197${String(Date.now()).slice(-8)}`;
  const uid = newUuid();

  await assert.rejects(
    () =>
      withTransaction(db, async (trx) => {
        await userRepo.upsertUser({ id: uid, fullName: 'Rollback User', phoneE164: phone }, trx);
        await userRepo.grantRole(uid, 'customer', trx);
        throw new Error('FORCE_ROLLBACK');
      }),
    /FORCE_ROLLBACK/,
  );

  const afterRollback = await userRepo.findByPhone(phone);
  assert.equal(afterRollback, null);
});

test('5. Row mapper normalizes empty strings -> NULL, flags -> boolean, money safety bounds, and UserRepo/ShopRepo work end-to-end', async () => {
  const bigRes = await db.raw<{ rows: Array<{ v: unknown }> }>('SELECT 9007199254740992::bigint AS v');
  assert.throws(() => mapMoney(bigRes.rows[0].v, 'total_paise'), RangeError);
  assert.throws(() => mapMoney('9007199254740992', 'total_paise'), RangeError);
  assert.throws(() => assertUuid36('not-a-uuid', 'id'));
  assert.equal(toDbString(''), null);
  assert.equal(mapOptionalString(''), null);
  assert.equal(mapFlag(1), true);
  assert.equal(mapFlag(0), false);
  assert.equal(mapNumber('29.388500', 'lat_dec'), 29.3885);
  assert.equal(parseDbTimestampToUtcIso('2026-12-07 09:15:30'), '2026-12-07T09:15:30.000Z');

  const userRepo = new UserRepo(db);
  const shopRepo = new ShopRepo(db);
  const phone = `+9196${String(Date.now()).slice(-8)}`;

  const u = await userRepo.upsertUser({
    fullName: 'Repo Test Owner',
    phoneE164: phone,
    emailAddr: '',
    cityCode: 'panipat',
  });
  assert.equal(u.emailAddr, null);
  const rawUser = await db('app_user').where({ id: u.id }).first();
  assert.equal(rawUser.email_addr, null);

  await userRepo.grantRole(u.id, 'customer');
  await userRepo.grantRole(u.id, 'shopkeeper');
  const roles = await userRepo.listRoles(u.id);
  assert.deepEqual(
    roles.map((r) => r.roleCode),
    ['customer', 'shopkeeper'],
  );

  const retailShop = await shopRepo.upsertShop({
    ownerUserId: u.id,
    storeName: 'Repo Retail Shop',
    storeKind: 'retail',
    billCat: 'local',
    verifyState: 'verified',
    appState: 'approved',
    minDelivFeePaise: 1500,
    minOrderPaise: 19900,
    latDec: 29.3885,
    lngDec: 76.9652,
  });
  assert.equal(typeof retailShop.isOpen, 'boolean');
  assert.equal(typeof retailShop.minDelivFeePaise, 'number');
  assert.equal(retailShop.minOrderPaise, 19900);

  const bbox = await shopRepo.findRetailInBoundingBox({
    minLat: 29.35,
    maxLat: 29.42,
    minLng: 76.93,
    maxLng: 77.0,
    openOnly: true,
  });
  assert.ok(bbox.some((s) => s.id === retailShop.id));

  await db('shop_store').where({ id: retailShop.id }).delete();
  await db('user_role_link').where({ user_id: u.id }).delete();
  await db('app_user').where({ id: u.id }).delete();
});

test('6. UTC timestamp read/write parity holds under both TZ=UTC and TZ=Asia/Kolkata', () => {
  const workerPath = 'tests/db/tzWorker.ts';
  const runWithTz = (tz: string) => {
    const out = execFileSync('npx', ['tsx', workerPath], {
      env: { ...process.env, TZ: tz },
      encoding: 'utf8',
    });
    const lastLine = out.trim().split('\n').pop()!;
    return JSON.parse(lastLine) as { tz: string; sessionTz: string; createdUtc: string; noTzIso: string };
  };

  const utcRes = runWithTz('UTC');
  const istRes = runWithTz('Asia/Kolkata');
  assert.equal(utcRes.sessionTz, 'UTC');
  assert.equal(istRes.sessionTz, 'UTC');
  assert.equal(utcRes.createdUtc, '2026-12-07T09:15:30.000Z');
  assert.equal(istRes.createdUtc, '2026-12-07T09:15:30.000Z');
  assert.equal(utcRes.noTzIso, '2026-12-07T09:15:30.000Z');
  assert.equal(istRes.noTzIso, '2026-12-07T09:15:30.000Z');
});
