import 'dotenv/config';
import assert from 'node:assert/strict';
import type { Knex } from 'knex';
import { SEED_EMAIL_SUFFIX, SEED_PHONE_PREFIX } from '../server/config/envGuard.js';
import { createKnex } from '../server/db/knex.js';
import { mapMoney, mapNumber, mapString, pickCol } from '../server/db/rowMapper.js';
import { isSyntheticTestGstin, isValidEan13 } from './seed/validators.js';

async function countRows(db: Knex, table: string, where?: Record<string, unknown>): Promise<number> {
  const q = db(table).count({ cnt: '*' });
  if (where) q.where(where);
  const row = await q.first();
  return mapNumber(pickCol(row as Record<string, unknown>, 'cnt'), `${table}.count`, { isInteger: true });
}

export async function verifySeedInvariants(db: Knex): Promise<void> {
  assert.equal(await countRows(db, 'app_user'), 33, 'Expected 33 seeded users (1 admin + 12 cust + 10 retail + 3 ws + 7 drv)');
  assert.equal(await countRows(db, 'shop_store', { store_kind: 'retail' }), 10, 'Expected 10 retail shops');
  assert.equal(await countRows(db, 'shop_store', { store_kind: 'wholesale' }), 3, 'Expected 3 wholesalers');
  assert.equal(await countRows(db, 'driver_profile'), 7, 'Expected 7 drivers');
  assert.equal(await countRows(db, 'global_catalog'), 150, 'Expected 150 catalog products');
  assert.ok((await countRows(db, 'shop_doc')) >= 10, 'Expected seeded shop_doc placeholder files');
  assert.equal(await countRows(db, 'driver_doc', { doc_kind: 'aadhaar_mask' }), 0, 'Aadhaar documents must never exist in v1');
  assert.ok((await countRows(db, 'shop_store', { app_state: 'rejected' })) >= 1, 'Expected seeded rejected shop');
  assert.ok((await countRows(db, 'shop_store', { is_susp: 1 })) >= 1, 'Expected seeded suspended shop');
  assert.ok((await countRows(db, 'driver_profile', { is_susp: 1 })) >= 1, 'Expected seeded suspended driver');
  assert.ok((await countRows(db, 'cust_address')) >= 12, 'Expected default seeded cust_address rows');

  // Every user holding the customer role has an active cust_qr_token
  const custRoleUsers = await db('user_role_link').select('user_id').where({ role_code: 'customer', is_active: 1 });
  for (const cru of custRoleUsers) {
    const uid = mapString(pickCol(cru, 'user_id'), 'user_id');
    const qrRow = await db('cust_qr_token').select('token_code', 'is_active').where({ user_id: uid }).first();
    assert.ok(qrRow, `Missing cust_qr_token for customer role user ${uid}`);
    assert.equal(Number(pickCol(qrRow, 'is_active')), 1, `Expected active cust_qr_token for ${uid}`);
  }

  // Verify synthetic PII only
  const users = await db('app_user').select('phone_e164', 'email_addr');
  for (const u of users) {
    const phone = mapString(pickCol(u, 'phone_e164'), 'phone_e164');
    const email = pickCol<string | null>(u, 'email_addr');
    assert.ok(phone.startsWith(SEED_PHONE_PREFIX), `Unexpected non-synthetic phone: ${phone}`);
    if (email) {
      assert.ok(email.endsWith(SEED_EMAIL_SUFFIX), `Unexpected non-synthetic email: ${email}`);
    }
  }

  // Verify synthetic GSTIN checksums + 4th char 'X'
  const shops = await db('shop_store').select('store_name', 'bill_cat', 'gstin_code');
  for (const s of shops) {
    const gstin = pickCol<string | null>(s, 'gstin_code');
    if (gstin) {
      assert.ok(isSyntheticTestGstin(gstin), `Invalid/non-synthetic GSTIN on ${pickCol(s, 'store_name')}: ${gstin}`);
    }
  }

  // Verify EAN-13 prefix-2 barcodes & null ground_html
  const catRows = await db('global_catalog').select('barcode_ean', 'ground_html');
  for (const c of catRows) {
    const ean = mapString(pickCol(c, 'barcode_ean'), 'barcode_ean');
    assert.ok(ean.startsWith('2'), `Expected GS1 prefix 2x barcode, got ${ean}`);
    assert.ok(isValidEan13(ean), `Invalid EAN-13 check digit: ${ean}`);
    assert.equal(pickCol(c, 'ground_html'), null, 'ground_html must remain NULL until terms verified');
  }

  // Verify inventory pricing & reservation sum parity
  const invRows = await db('shop_inventory').select('id', 'mrp_paise', 'sell_paise', 'stock_qty', 'resv_qty');
  const activeResvRows = await db('stock_resv').select('inv_item_id', 'resv_qty').where({ resv_state: 'active' });
  const resvSumByInv = new Map<string, number>();
  for (const r of activeResvRows) {
    const invId = mapString(pickCol(r, 'inv_item_id'), 'inv_item_id');
    const qty = mapNumber(pickCol(r, 'resv_qty'), 'resv_qty', { isInteger: true });
    resvSumByInv.set(invId, (resvSumByInv.get(invId) ?? 0) + qty);
  }
  for (const inv of invRows) {
    const invId = mapString(pickCol(inv, 'id'), 'id');
    const mrp = mapMoney(pickCol(inv, 'mrp_paise'), 'mrp_paise');
    const sell = mapMoney(pickCol(inv, 'sell_paise'), 'sell_paise');
    const stock = mapNumber(pickCol(inv, 'stock_qty'), 'stock_qty', { isInteger: true });
    const resv = mapNumber(pickCol(inv, 'resv_qty'), 'resv_qty', { isInteger: true });
    assert.ok(sell > 0 && sell <= mrp, `Invalid sell <= mrp invariant on ${invId}`);
    assert.ok(stock >= 0 && resv >= 0, `Negative stock/resv on ${invId}`);
    assert.equal(resv, resvSumByInv.get(invId) ?? 0, `resv_qty mismatch on ${invId}`);
  }

  // Verify bills cover all 7 states, both categories, and exact algebraic/tax sums
  const bills = await db('bill_doc').select('*');
  const seenStates = new Set<string>();
  let hasIntrastateCgstSgst = false;
  let hasInterstateIgst = false;
  for (const b of bills) {
    const billId = mapString(pickCol(b, 'id'), 'id');
    const cat = mapString(pickCol(b, 'bill_cat'), 'bill_cat');
    const state = mapString(pickCol(b, 'bill_state'), 'bill_state');
    seenStates.add(state);

    const lines = await db('bill_line').where({ bill_id: billId });
    const sumLineTot = lines.reduce((a, l) => a + mapMoney(pickCol(l, 'line_tot_paise'), 'line_tot_paise'), 0);
    const sumTaxable = lines.reduce((a, l) => a + mapMoney(pickCol(l, 'taxable_paise'), 'taxable_paise'), 0);
    const sumCgst = lines.reduce((a, l) => a + mapMoney(pickCol(l, 'cgst_paise'), 'cgst_paise'), 0);
    const sumSgst = lines.reduce((a, l) => a + mapMoney(pickCol(l, 'sgst_paise'), 'sgst_paise'), 0);
    const sumIgst = lines.reduce((a, l) => a + mapMoney(pickCol(l, 'igst_paise'), 'igst_paise'), 0);

    assert.equal(mapMoney(pickCol(b, 'taxable_paise'), 'taxable_paise'), sumTaxable);
    assert.equal(mapMoney(pickCol(b, 'cgst_paise'), 'cgst_paise'), sumCgst);
    assert.equal(mapMoney(pickCol(b, 'sgst_paise'), 'sgst_paise'), sumSgst);
    assert.equal(mapMoney(pickCol(b, 'igst_paise'), 'igst_paise'), sumIgst);

    const delivFee = mapMoney(pickCol(b, 'deliv_fee_paise'), 'deliv_fee_paise');
    const total = mapMoney(pickCol(b, 'total_paise'), 'total_paise');
    assert.equal(total, sumLineTot + delivFee, `Bill ${billId} total != lines + deliveryFee`);

    if (cat === 'local') {
      assert.equal(sumCgst + sumSgst + sumIgst, 0, `Local bill ${billId} must have 0 GST`);
    }
    if (sumCgst > 0 && sumSgst > 0) {
      hasIntrastateCgstSgst = true;
      assert.equal(sumIgst, 0, `Intra-state bill ${billId} must have IGST = 0`);
    }
    if (sumIgst > 0) {
      hasInterstateIgst = true;
      assert.equal(sumCgst + sumSgst, 0, `Inter-state bill ${billId} must not add CGST/SGST`);
    }
    if (state === 'paid' || state === 'closed') {
      assert.equal(Number(pickCol(b, 'is_immutable')), 1, `Paid/closed bill ${billId} must be immutable`);
      assert.ok(pickCol(b, 'bill_no_key'), `Paid/closed bill ${billId} must have unique bill_no_key`);
    } else {
      assert.equal(Number(pickCol(b, 'is_immutable')), 0, `Pre-paid/cancelled bill ${billId} must have is_immutable = 0`);
    }
    if (state === 'cancelled') {
      const activeForCancelled = await db('stock_resv').where({ bill_id: billId, resv_state: 'active' }).first();
      assert.equal(activeForCancelled, undefined, `Cancelled bill ${billId} must not keep any active stock_resv`);
    }
  }
  for (const reqState of ['draft', 'submitted', 'verified', 'payment_pending', 'paid', 'closed', 'cancelled']) {
    assert.ok(seenStates.has(reqState), `Missing seeded bill in state "${reqState}"`);
  }
  assert.ok(hasIntrastateCgstSgst, 'Expected at least one seeded intra-state GST bill with CGST+SGST > 0');
  assert.ok(hasInterstateIgst, 'Expected at least one seeded inter-state GST bill with IGST > 0');

  // Verify deliveries cover all 6 states + expired driver doc exists + stock-discrepancy audit exists
  const delivRows = await db('delivery_job').select('deliv_state');
  const seenDelivStates = new Set(delivRows.map((d) => mapString(pickCol(d, 'deliv_state'), 'deliv_state')));
  for (const ds of ['requested', 'broadcasting', 'assigned', 'picked_up', 'delivered', 'cancelled']) {
    assert.ok(seenDelivStates.has(ds), `Missing seeded delivery_job in state "${ds}"`);
  }
  const expiredDlCount = await db('driver_doc')
    .where({ doc_kind: 'dl' })
    .andWhere('expires_utc', '<', new Date())
    .count({ cnt: '*' })
    .first();
  assert.ok(
    mapNumber(pickCol(expiredDlCount as Record<string, unknown>, 'cnt'), 'expired_dl_cnt', { isInteger: true }) >= 1,
    'Expected at least one approved driver with an expired DL document for request-time check',
  );
  assert.ok(
    (await countRows(db, 'audit_event', { action_code: 'stock-discrepancy' })) >= 1,
    'Expected stock-discrepancy audit_event for walk-in 0-stock sale',
  );
}

const isEntrypoint = process.argv[1]?.endsWith('seed-verify.ts') || process.argv[1]?.endsWith('seed-verify.js');
if (isEntrypoint) {
  const useTestDb = process.argv.includes('--test');
  const db = createKnex({ connectionString: useTestDb ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL });
  verifySeedInvariants(db)
    .then(() => console.log('[db:seed:verify] All seed invariants PASSED.'))
    .finally(() => db.destroy())
    .catch((err) => {
      console.error('[db:seed:verify] FAILED:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
