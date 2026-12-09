import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { seedAll } from '../../scripts/seed/index.js';
import { uuidV5 } from '../../scripts/seed/prng.js';
import { createKnex } from '../../server/db/knex.js';
import { newUuid } from '../../server/db/rowMapper.js';
import { createApp } from '../../server/index.js';
import { assertDeliveryTransition } from '../../server/services/delivery/deliveryStateMachine.js';
import { DispatchService } from '../../server/services/delivery/dispatchService.js';
import { sweepDispatchRingsAndFailures } from '../../server/services/delivery/dispatchSweeper.js';
import { computeRuleBasedEta, RuleBasedEtaEstimator } from '../../server/services/delivery/etaEstimator.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';
import { SseHub } from '../../server/services/sseHub.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured');

let db: Knex;
let server: http.Server;
let baseUrl = '';
const sseHub = new SseHub();
const rateLimiter = new InMemoryRateLimiter();
const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-suite-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-suite-otp-secret-key-at-least-32-chars-02',
  GLOBAL_RATE_LIMIT_MAX: '5000',
  DISPATCH_RINGS_KM: '2,4,8',
  DISPATCH_RING_TOP_N: '2',
  DISPATCH_OFFER_TTL_SEC: '120',
  DRIVER_PING_STALE_MIN: '60',
  DRIVER_FEE_SHARE_BPS: '8000',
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
  return { status: res.status, json: await res.json() };
}

before(async () => {
  db = createKnex({ connectionString: TEST_URL });
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
  await seedAll(db, { ...testEnv, SEED_CENTER_LAT: '29.3885', SEED_CENTER_LNG: '76.9652', SEED_CITY_CODE: 'panipat_in' });

  const app = createApp({ db, otpProvider: new DevOtpProvider(testEnv), rateLimiter, env: testEnv, sseHub });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  baseUrl = `http://127.0.0.1:${server.address() ? (server.address() as AddressInfo).port : 0}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (db) await db.destroy();
});

test('1. ETA estimator unit vectors & calibration threshold', async () => {
  const calc1 = computeRuleBasedEta({ distanceKm: 3.3, speedKmph: 22, prepMins: 8, bufferMins: 5 });
  assert.equal(calc1.minMins, 17); // ceil(3.3/22*60)=9 + 8
  assert.equal(calc1.maxMins, 22);
  assert.equal(calc1.label, '17–22 mins');

  const noDb = new RuleBasedEtaEstimator(null, testEnv);
  const resThin = await noDb.estimate({ distanceKm: 2, vehKind: 'three_wheeler' });
  assert.equal(resThin.source, 'rule_based');
  assert.equal(resThin.sampleCount, 0);

  const dbEst = new RuleBasedEtaEstimator(db, testEnv);
  const resSeed = await dbEst.estimate({ distanceKm: 2.5, vehKind: 'two_wheeler' });
  assert.equal(resSeed.source, 'rule_based');
  assert.ok(resSeed.sampleCount < 30);

  // Insert 30 completed dispatch events to activate calibrated history
  const jobId = uuidV5(`delivery_job:${uuidV5('bill_doc:b6-paid-intra')}`);
  const now = new Date();
  for (let i = 0; i < 30; i++) {
    await db('dispatch_event').insert({
      id: newUuid(),
      job_id: jobId,
      driver_id: uuidV5('driver_profile:1'),
      event_kind: 'job_delivered',
      ring_idx: 0,
      eta_est_min: 20,
      actual_min: 18,
      meta_json: null,
      created_utc: now,
    });
  }
  const calibrated = await dbEst.estimate({ distanceKm: 2.5, vehKind: 'two_wheeler', atUtc: now });
  assert.equal(calibrated.source, 'calibrated_history');
  assert.ok(calibrated.sampleCount >= 30);
});

test('2. Delivery state machine enforces allowed & forbidden role transitions', () => {
  assertDeliveryTransition({ from: 'requested', to: 'broadcasting', actor: 'shopkeeper', mode: 'platform' });
  assertDeliveryTransition({ from: 'broadcasting', to: 'assigned', actor: 'driver', mode: 'platform' });
  assertDeliveryTransition({ from: 'assigned', to: 'picked_up', actor: 'driver', mode: 'platform' });
  assertDeliveryTransition({ from: 'picked_up', to: 'delivered', actor: 'driver', mode: 'platform' });
  assertDeliveryTransition({ from: 'requested', to: 'picked_up', actor: 'shopkeeper', mode: 'own' });
  assertDeliveryTransition({ from: 'broadcasting', to: 'failed', actor: 'system', mode: 'platform' });

  assert.throws(() => assertDeliveryTransition({ from: 'broadcasting', to: 'assigned', actor: 'shopkeeper', mode: 'platform' }), { status: 403 });
  assert.throws(() => assertDeliveryTransition({ from: 'assigned', to: 'delivered', actor: 'driver', mode: 'platform' }), { status: 409 });
  assert.throws(() => assertDeliveryTransition({ from: 'delivered', to: 'cancelled', actor: 'shopkeeper', mode: 'own' }), { status: 409 });
  assert.throws(() => assertDeliveryTransition({ from: 'requested', to: 'broadcasting', actor: 'driver', mode: 'platform' }), { status: 403 });
});

test('3. Paid prepaid delivery bill creates job, COD rejected, nearest-first offers exclude ineligible & concurrent accept yields one 200 and one 409', async () => {
  const c1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000011' } })).json.data;
  const s1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } })).json.data;
  const drv0 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'driver', phone: '+919000000051' } })).json.data;

  // Create extra eligible driver near shop 1 to test nearest-first + concurrency
  const drvExtraUid = newUuid();
  const drvExtraId = newUuid();
  await db('app_user').insert({ id: drvExtraUid, phone_e164: '+919000000059', full_name: 'Fast Testuser', email_addr: 'fast@ookmart.example.test', is_active: 1 });
  await db('user_role_link').insert({ id: newUuid(), user_id: drvExtraUid, role_code: 'driver', is_active: 1 });
  const futureExp = new Date(Date.now() + 86400_000 * 30);
  const shop1 = await db('shop_store').where({ id: uuidV5('shop_store:retail-1') }).first();
  await db('driver_profile').insert({
    id: drvExtraId, user_id: drvExtraUid, veh_kind: 'two_wheeler', veh_reg_no: 'HR06AB9999',
    kyc_state: 'approved', app_state: 'approved', dl_num: 'HR06-2024-9999', city_code: 'panipat_in',
    is_approved: 1, is_online: 1, is_susp: 0, last_lat: Number(shop1.lat_dec) + 0.001, last_lng: Number(shop1.lng_dec),
    last_ping_utc: new Date(),
  });
  for (const kind of ['dl', 'rc', 'insurance']) {
    await db('driver_doc').insert({
      id: newUuid(), driver_id: drvExtraId, doc_kind: kind, masked_ref: 'TEST-123',
      obj_key: 'seed/x.png', mime_type: 'image/png', byte_size: 64,
      verify_state: 'approved', expires_utc: futureExp, uploaded_utc: new Date(),
    });
  }
  const drvExtra = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'driver', phone: '+919000000059' } })).json.data;

  // Update drv0 (driver_profile:1, user +919000000071) ping fresh and near shop1 (further than drvExtra)
  await db('driver_profile').where({ id: uuidV5('driver_profile:1') }).update({
    is_approved: 1, is_online: 1, is_susp: 0, last_lat: Number(shop1.lat_dec) + 0.01, last_lng: Number(shop1.lng_dec),
    last_ping_utc: new Date(),
  });

  // Customer creates delivery bill, shopkeeper verifies
  const inv = (await reqJson('/api/shop/inventory', { token: s1.accessToken })).json.data.items as Array<{ id: string; hsnConf: boolean; availableQty: number }>;
  const item = inv.find((i) => i.hsnConf && i.availableQty >= 5)!;
  const draftRes = await reqJson('/api/me/bills', {
    method: 'POST', token: c1.accessToken,
    body: { shopId: shop1.id, fulfillMode: 'delivery', dropAddr: 'Sector 11 Panipat', items: [{ invItemId: item.id, qty: 2 }] },
  });
  assert.equal(draftRes.status, 201);
  const billId = draftRes.json.data.bill.id as string;
  await reqJson(`/api/me/bills/${billId}/submit`, { method: 'POST', token: c1.accessToken });
  await reqJson(`/api/shop/bills/${billId}/verify`, { method: 'POST', token: s1.accessToken });

  // COD rejected on verified customer delivery bill
  const codTry = await reqJson(`/api/shop/bills/${billId}/confirm-payment`, {
    method: 'POST', token: s1.accessToken, body: { method: 'cash', amountPaise: draftRes.json.data.bill.totalPaise },
  });
  assert.equal(codTry.status, 400);
  assert.equal(codTry.json.error.code, 'COD_DISABLED_IN_V1');

  // Prepaid QR + confirm creates delivery_job
  await reqJson(`/api/shop/bills/${billId}/payment-qr`, { method: 'POST', token: s1.accessToken });
  const paidRes = await reqJson(`/api/shop/bills/${billId}/confirm-payment`, {
    method: 'POST', token: s1.accessToken, body: { method: 'upi_qr', amountPaise: draftRes.json.data.bill.totalPaise, utrRef: 'UTR123456' },
  });
  assert.equal(paidRes.status, 200);

  const shopDeliv = await reqJson('/api/shop/deliveries', { token: s1.accessToken });
  const job = (shopDeliv.json.data.jobs as Array<{ id: string; billId: string }>).find((j) => j.billId === billId)!;
  assert.ok(job);

  // Customer sees "Within 1 day" before accept (PIN hidden until assigned); cross-customer forbidden
  const custView = await reqJson(`/api/me/deliveries/${billId}`, { token: c1.accessToken });
  assert.equal(custView.status, 200);
  assert.equal(custView.json.data.etaLabel, 'Within 1 day');
  assert.equal(custView.json.data.deliveryPin, null);
  const c2 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000012' } })).json.data;
  assert.equal((await reqJson(`/api/me/deliveries/${billId}`, { token: c2.accessToken })).status, 404);

  // SSE scoping test during broadcast + accept
  const acDrv0 = new AbortController();
  const acOtherCust = new AbortController();
  const sDrv0 = await fetch(`${baseUrl}/api/events/stream`, { headers: { Authorization: `Bearer ${drv0.accessToken}` }, signal: acDrv0.signal });
  const sOther = await fetch(`${baseUrl}/api/events/stream`, {
    headers: { Authorization: `Bearer ${(await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000012' } })).json.data.accessToken}` },
    signal: acOtherCust.signal,
  });

  try {
    const bcRes = await reqJson(`/api/shop/deliveries/${job.id}/broadcast`, { method: 'POST', token: s1.accessToken, body: { ringIdx: 0 } });
    assert.equal(bcRes.status, 200);
    assert.equal(bcRes.json.data.offersCreated, 2);

    // Check offers sorted nearest-first (drvExtra closer than drv0) & offline/expired drivers excluded
    const offers = await db('dispatch_offer').where({ job_id: job.id }).orderBy('dist_meters', 'asc');
    assert.equal(offers[0].driver_id, drvExtraId);
    assert.equal(offers.some((o) => o.driver_id === uuidV5('driver_profile:2')), false); // offline excluded
    assert.equal(offers.some((o) => o.driver_id === uuidV5('driver_profile:3')), false); // expired DL excluded
    assert.equal(offers.some((o) => o.driver_id === uuidV5('driver_profile:7')), false); // suspended excluded

    // Verify SSE delivered offer to drv0 & NOT unrelated customer
    const dec = new TextDecoder();
    const rDrv0 = sDrv0.body!.getReader();
    let drvTxt = '';
    for (let i = 0; i < 4; i++) {
      const ch = await Promise.race([rDrv0.read(), new Promise<{ done: true; value: undefined }>((r) => setTimeout(() => r({ done: true, value: undefined }), 300))]);
      if (ch.value) drvTxt += dec.decode(ch.value);
      if (drvTxt.includes('delivery:offer')) break;
    }
    assert.ok(drvTxt.includes('delivery:offer'));

    const rOther = sOther.body!.getReader();
    let otherTxt = '';
    const chO = await Promise.race([rOther.read(), new Promise<{ done: true; value: undefined }>((r) => setTimeout(() => r({ done: true, value: undefined }), 250))]);
    if (chO.value) otherTxt += dec.decode(chO.value);
    assert.equal(otherTxt.includes('delivery:offer'), false);
  } finally {
    acDrv0.abort();
    acOtherCust.abort();
  }

  // Concurrent accept: one wins 200, loser gets 409
  const [accA, accB] = await Promise.all([
    reqJson(`/api/driver/offers/${job.id}/accept`, { method: 'POST', token: drv0.accessToken }),
    reqJson(`/api/driver/offers/${job.id}/accept`, { method: 'POST', token: drvExtra.accessToken }),
  ]);
  const statuses = [accA.status, accB.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 409]);

  const winnerToken = accA.status === 200 ? drv0.accessToken : drvExtra.accessToken;
  const loserToken = accA.status === 200 ? drvExtra.accessToken : drv0.accessToken;

  // After accept, customer sees 4-digit PIN and estimated ETA range
  const custAssignedView = await reqJson(`/api/me/deliveries/${billId}`, { token: c1.accessToken });
  assert.equal(custAssignedView.status, 200);
  assert.match(custAssignedView.json.data.deliveryPin, /^\d{4}$/);
  assert.notEqual(custAssignedView.json.data.etaLabel, 'Within 1 day');

  // Loser no longer sees offer
  const loserFeed = await reqJson('/api/driver/dispatch', { token: loserToken });
  assert.equal((loserFeed.json.data.offers as Array<{ jobId: string }>).some((o) => o.jobId === job.id), false);

  // Pickup + 4-digit PIN lock + shopkeeper override + 80% DRIVER_FEE_SHARE_BPS ledger & settle
  assert.equal((await reqJson(`/api/driver/jobs/${job.id}/pickup`, { method: 'POST', token: winnerToken })).status, 200);
  for (let i = 0; i < 4; i++) {
    const bad = await reqJson(`/api/driver/jobs/${job.id}/deliver`, { method: 'POST', token: winnerToken, body: { code: '0000' } });
    assert.equal(bad.status, 400);
  }
  const fifth = await reqJson(`/api/driver/jobs/${job.id}/deliver`, { method: 'POST', token: winnerToken, body: { code: '0000' } });
  assert.equal(fifth.status, 423);

  // Shopkeeper completes locked job -> bill closed -> ledger owed at 8000 bps -> shopkeeper settles
  const ovrd = await reqJson(`/api/shop/deliveries/${job.id}/complete`, { method: 'POST', token: s1.accessToken });
  assert.equal(ovrd.status, 200);
  assert.equal(ovrd.json.data.delivState, 'delivered');

  const ledgerRow = await db('driver_ledger').where({ job_id: job.id }).first();
  assert.ok(ledgerRow);
  const fee = Number((await db('delivery_job').where({ id: job.id }).first()).fee_paise);
  assert.equal(Number(ledgerRow.amount_paise), Math.round((fee * 8000) / 10000));
  assert.equal(ledgerRow.ledger_state, 'owed');

  const settled = await reqJson(`/api/shop/driver-ledger/${ledgerRow.id}/settle`, {
    method: 'POST', token: s1.accessToken, body: { note: 'Paid cash at counter' },
  });
  assert.equal(settled.status, 200);
  assert.equal(settled.json.data.ledgerState, 'settled');
});

test('4. Ring widening, 24h timeout failure sweep, valid PIN completion, and cancel w/ refund note', async () => {
  const s1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } })).json.data;
  const drv0 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'driver', phone: '+919000000051' } })).json.data;
  const c1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000011' } })).json.data;

  // Test sweeper ring widening + 24h timeout on shop1 broadcasting job (b6-paid-intra)
  const shop1Id = uuidV5('shop_store:retail-1');
  const timeoutJobId = uuidV5(`delivery_job:${uuidV5('bill_doc:b6-paid-intra')}`);
  await db('delivery_job').where({ id: timeoutJobId }).update({
    deliv_mode: 'platform', deliv_state: 'broadcasting', ring_level: 0,
    ring_exp_utc: new Date(Date.now() - 10_000), max_due_utc: new Date(Date.now() + 3600_000),
  });
  const dispatchSvc = new DispatchService(db, sseHub, testEnv);
  const widenRes = await sweepDispatchRingsAndFailures(db, dispatchSvc, sseHub, new Date(), testEnv);
  assert.ok(widenRes.widened >= 1);
  const afterWiden = await db('delivery_job').where({ id: timeoutJobId }).first();
  assert.equal(Number(afterWiden.ring_level), 1);

  await db('delivery_job').where({ id: timeoutJobId }).update({ max_due_utc: new Date(Date.now() - 1000) });
  const failRes = await sweepDispatchRingsAndFailures(db, dispatchSvc, sseHub, new Date(), testEnv);
  assert.ok(failRes.failed >= 1);
  assert.equal((await db('delivery_job').where({ id: timeoutJobId }).first()).deliv_state, 'failed');

  // Cancel requires refundNote on paid delivery bill (use b10-paid-own-deliv)
  const s2 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000032' } })).json.data;
  const cancelTarget = uuidV5(`delivery_job:${uuidV5('bill_doc:b10-paid-own-deliv')}`);
  const badCancel = await reqJson(`/api/shop/deliveries/${cancelTarget}/cancel`, {
    method: 'POST', token: s2.accessToken, body: { reason: 'No drivers available', refundNote: '' },
  });
  assert.equal(badCancel.status, 400);
  const goodCancel = await reqJson(`/api/shop/deliveries/${cancelTarget}/cancel`, {
    method: 'POST', token: s2.accessToken, body: { reason: 'Customer called to cancel', refundNote: 'UPI manual refund issued ref #9988' },
  });
  assert.equal(goodCancel.status, 200);
  const cancelledRow = await db('delivery_job').where({ id: cancelTarget }).first();
  assert.equal(cancelledRow.deliv_state, 'cancelled');
  assert.match(cancelledRow.refund_note, /9988/);

  // Valid PIN completion by driver on fresh order closes bill & creates ledger
  const inv = (await reqJson('/api/shop/inventory', { token: s1.accessToken })).json.data.items as Array<{ id: string; hsnConf: boolean; availableQty: number }>;
  const item = inv.find((i) => i.hsnConf && i.availableQty >= 3)!;
  const d2 = await reqJson('/api/me/bills', { method: 'POST', token: c1.accessToken, body: { shopId: shop1Id, fulfillMode: 'delivery', dropAddr: 'Sector 12', items: [{ invItemId: item.id, qty: 1 }] } });
  const bill2Id = d2.json.data.bill.id as string;
  await reqJson(`/api/me/bills/${bill2Id}/submit`, { method: 'POST', token: c1.accessToken });
  await reqJson(`/api/shop/bills/${bill2Id}/verify`, { method: 'POST', token: s1.accessToken });
  await reqJson(`/api/shop/bills/${bill2Id}/payment-qr`, { method: 'POST', token: s1.accessToken });
  await reqJson(`/api/shop/bills/${bill2Id}/confirm-payment`, { method: 'POST', token: s1.accessToken, body: { method: 'upi_qr', amountPaise: d2.json.data.bill.totalPaise } });

  await db('driver_profile').where({ phone_e164: '+919000000059' }).update({ is_online: 0 }).catch(() => {});
  await db('driver_profile').where({ id: uuidV5('driver_profile:1') }).update({ is_online: 1, last_ping_utc: new Date() });
  const job2 = ((await reqJson('/api/shop/deliveries', { token: s1.accessToken })).json.data.jobs as Array<{ id: string; billId: string }>).find((j) => j.billId === bill2Id)!;
  const bc2 = await reqJson(`/api/shop/deliveries/${job2.id}/broadcast`, { method: 'POST', token: s1.accessToken, body: { ringIdx: 0 } });
  assert.equal(bc2.status, 200);
  // Find whichever eligible offered driver received job2, or accept with drv0
  const offeredDrvRows = await db('dispatch_offer as o')
    .join('driver_profile as d', 'o.driver_id', 'd.id')
    .join('app_user as u', 'd.user_id', 'u.id')
    .select('u.phone_e164')
    .where({ 'o.job_id': job2.id, 'o.offer_state': 'offered' });
  assert.ok(offeredDrvRows.length >= 1);
  const offeredDrv = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'driver', phone: offeredDrvRows[0].phone_e164 } })).json.data;
  const acc2 = await reqJson(`/api/driver/offers/${job2.id}/accept`, { method: 'POST', token: offeredDrv.accessToken });
  assert.equal(acc2.status, 200);
  const pin = (await reqJson(`/api/me/deliveries/${bill2Id}`, { token: c1.accessToken })).json.data.deliveryPin as string;
  assert.match(pin, /^\d{4}$/);
  assert.equal((await reqJson(`/api/driver/jobs/${job2.id}/pickup`, { method: 'POST', token: offeredDrv.accessToken })).status, 200);
  const doneRes = await reqJson(`/api/driver/jobs/${job2.id}/deliver`, { method: 'POST', token: offeredDrv.accessToken, body: { code: pin } });
  assert.equal(doneRes.status, 200);
  assert.equal((await db('bill_doc').where({ id: bill2Id }).first()).bill_state, 'closed');
});
