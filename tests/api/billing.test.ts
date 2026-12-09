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
import { sweepExpiredReservations } from '../../server/services/billing/stockReservation.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured');

let db: Knex;
let server: http.Server;
let baseUrl = '';
const rateLimiter = new InMemoryRateLimiter();
const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-suite-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-suite-otp-secret-key-at-least-32-chars-02',
  GLOBAL_RATE_LIMIT_MAX: '5000',
  PAYMENT_QR_TTL_MIN: '15',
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

  const app = createApp({ db, otpProvider: new DevOtpProvider(testEnv), rateLimiter, env: testEnv });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (db) await db.destroy();
});

test('1. Preview matches persisted totals, ignores tampered client totals, and enforces RBAC & DB immutability', async () => {
  const c1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000011' } })).json.data;
  const c2 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000012' } })).json.data;
  const s1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } })).json.data;
  const s2 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000032' } })).json.data;

  const s1Inv = (await reqJson('/api/shop/inventory', { token: s1.accessToken })).json.data.items as Array<{ id: string; availableQty: number; sellPaise: number; hsnConf: boolean }>;
  const item = s1Inv.find((it) => it.availableQty >= 5 && it.hsnConf)!;
  const shop1Id = uuidV5('shop_store:retail-1');

  // Preview vs created bill must be identical even with tampered client totals
  const prevRes = await reqJson('/api/bills/preview', {
    method: 'POST',
    token: c1.accessToken,
    body: { shopId: shop1Id, fulfillMode: 'pickup', totalPaise: 1, discPaise: 999999, items: [{ invItemId: item.id, qty: 2 }] },
  });
  assert.equal(prevRes.status, 200);

  const draftRes = await reqJson('/api/me/bills', {
    method: 'POST',
    token: c1.accessToken,
    body: { shopId: shop1Id, fulfillMode: 'pickup', totalPaise: 1, discPaise: 999999, items: [{ invItemId: item.id, qty: 2 }] },
  });
  assert.equal(draftRes.status, 201);
  const bill = draftRes.json.data.bill;
  assert.equal(bill.totalPaise, prevRes.json.data.preview.totalPaise);
  assert.ok(bill.totalPaise > 100);

  // c2 cannot edit/read c1's bill; c1 cannot view shop queue or touch s2; s2 cannot touch s1's bill; c1 cannot confirm payment; closed shop blocked
  assert.equal((await reqJson(`/api/me/bills/${bill.id}`, { token: c2.accessToken })).status, 403);
  assert.equal((await reqJson('/api/shop/bills', { token: c1.accessToken })).status, 403);
  assert.equal((await reqJson(`/api/shop/bills/${bill.id}`, { token: s2.accessToken })).status, 403);
  assert.equal((await reqJson(`/api/shop/bills/${bill.id}/confirm-payment`, { method: 'POST', token: c1.accessToken })).status, 403);
  const closedShopId = uuidV5('shop_store:retail-5');
  assert.equal(
    (await reqJson('/api/me/bills', { method: 'POST', token: c1.accessToken, body: { shopId: closedShopId, items: [{ invItemId: item.id, qty: 1 }] } })).status,
    409,
  );

  assert.equal((await reqJson(`/api/me/bills/${bill.id}/submit`, { method: 'POST', token: c1.accessToken })).status, 200);
  assert.equal((await reqJson(`/api/shop/bills/${bill.id}/verify`, { method: 'POST', token: s1.accessToken })).status, 200);
  const qrRes = await reqJson(`/api/shop/bills/${bill.id}/payment-qr`, { method: 'POST', token: s1.accessToken });
  assert.equal(qrRes.status, 200);
  assert.ok(qrRes.json.data.bill.activePayment.qrPayload.startsWith('upi://pay?'));

  // Customer cannot cancel once payment_pending
  assert.equal((await reqJson(`/api/me/bills/${bill.id}/cancel`, { method: 'POST', token: c1.accessToken })).status, 403);

  // Amount mismatch rejected on confirm
  const badAmt = await reqJson(`/api/shop/bills/${bill.id}/confirm-payment`, {
    method: 'POST',
    token: s1.accessToken,
    body: { amountPaise: 10 },
  });
  assert.equal(badAmt.status, 400);

  // Concurrent confirm calls -> stock decrements strictly ONCE & same invoice returned
  const stockBefore = (await db('shop_inventory').where({ id: item.id }).first()).stock_qty as number;
  const [conf1, conf2] = await Promise.all([
    reqJson(`/api/shop/bills/${bill.id}/confirm-payment`, { method: 'POST', token: s1.accessToken, body: { utrRef: 'UTR123456' } }),
    reqJson(`/api/shop/bills/${bill.id}/confirm-payment`, { method: 'POST', token: s1.accessToken, body: { utrRef: 'UTR123456' } }),
  ]);
  assert.equal(conf1.status, 200);
  assert.equal(conf2.status, 200);
  assert.equal(conf1.json.data.bill.billNo, conf2.json.data.bill.billNo);
  const stockAfter = (await db('shop_inventory').where({ id: item.id }).first()).stock_qty as number;
  assert.equal(stockBefore - stockAfter, 2, 'Stock must decrement strictly once across concurrent confirms');

  // Editing paid bill returns 409; direct SQL mutation blocked by trigger
  const editPaid = await reqJson(`/api/shop/bills/${bill.id}`, {
    method: 'PATCH',
    token: s1.accessToken,
    body: { items: [{ invItemId: item.id, qty: 1 }] },
  });
  assert.equal(editPaid.status, 409);
  await assert.rejects(() => db('bill_doc').where({ id: bill.id }).update({ total_paise: 1 }), /immutable/i);
  await assert.rejects(() => db('bill_line').where({ bill_id: bill.id }).update({ qty: 99 }), /immutable/i);
});

test('2. Last-unit stock race, reservation expiry release, walk-in clamp w/ audit & phone OTP linking', async () => {
  const c1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000013' } })).json.data;
  const c2 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000014' } })).json.data;
  const s3 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000033' } })).json.data;

  const s3Inv = (await reqJson('/api/shop/inventory', { token: s3.accessToken })).json.data.items as Array<{ id: string }>;
  const targetInvId = s3Inv[0].id;
  await reqJson(`/api/shop/inventory/${targetInvId}`, { method: 'PATCH', token: s3.accessToken, body: { stockQty: 1 } });
  const shop3Id = uuidV5('shop_store:retail-3');

  // Both customers create & verify carts for qty 1
  const b1 = (await reqJson('/api/me/bills', { method: 'POST', token: c1.accessToken, body: { shopId: shop3Id, items: [{ invItemId: targetInvId, qty: 1 }] } })).json.data.bill;
  const b2 = (await reqJson('/api/me/bills', { method: 'POST', token: c2.accessToken, body: { shopId: shop3Id, items: [{ invItemId: targetInvId, qty: 1 }] } })).json.data.bill;
  await reqJson(`/api/me/bills/${b1.id}/submit`, { method: 'POST', token: c1.accessToken });
  await reqJson(`/api/me/bills/${b2.id}/submit`, { method: 'POST', token: c2.accessToken });
  await reqJson(`/api/shop/bills/${b1.id}/verify`, { method: 'POST', token: s3.accessToken });
  await reqJson(`/api/shop/bills/${b2.id}/verify`, { method: 'POST', token: s3.accessToken });

  const [qr1, qr2] = await Promise.all([
    reqJson(`/api/shop/bills/${b1.id}/payment-qr`, { method: 'POST', token: s3.accessToken }),
    reqJson(`/api/shop/bills/${b2.id}/payment-qr`, { method: 'POST', token: s3.accessToken }),
  ]);
  const statuses = [qr1.status, qr2.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [200, 409], 'One reservation succeeds, second gets 409 INSUFFICIENT_STOCK');

  const winnerId = qr1.status === 200 ? b1.id : b2.id;
  const loserId = qr1.status === 200 ? b2.id : b1.id;

  // Force reservation expiry and sweep -> bill returns to verified & loser can reserve!
  await db('stock_resv').where({ bill_id: winnerId }).update({ expires_utc: new Date(Date.now() - 60_000) });
  const swept = await sweepExpiredReservations(db);
  assert.ok(swept >= 1);
  const expiredBill = (await reqJson(`/api/shop/bills/${winnerId}`, { token: s3.accessToken })).json.data.bill;
  assert.equal(expiredBill.billState, 'verified');

  const loserQr = await reqJson(`/api/shop/bills/${loserId}/payment-qr`, { method: 'POST', token: s3.accessToken });
  assert.equal(loserQr.status, 200);

  // Walk-in bill when stock=0 still succeeds and logs stock-discrepancy + links to fresh OTP customer phone
  await db('shop_inventory').where({ id: targetInvId }).update({ stock_qty: 0, resv_qty: 0 });
  const freshPhone = `+9199${String(Date.now()).slice(-8)}`;
  const walkIn = await reqJson('/api/shop/bills', {
    method: 'POST',
    token: s3.accessToken,
    body: { custPhone: freshPhone, items: [{ invItemId: targetInvId, qty: 2 }], verifyNow: true },
  });
  assert.equal(walkIn.status, 201);
  assert.equal(walkIn.json.data.bill.custUserId, null);

  const cashPaid = await reqJson(`/api/shop/bills/${walkIn.json.data.bill.id}/confirm-payment`, {
    method: 'POST',
    token: s3.accessToken,
    body: { method: 'cash' },
  });
  assert.equal(cashPaid.status, 200, JSON.stringify(cashPaid.json));
  assert.equal(cashPaid.json.data.bill.billState, 'paid');
  const invRow = await db('shop_inventory').where({ id: targetInvId }).first();
  assert.equal(invRow.stock_qty, 0);
  const discAudit = await db('audit_event').where({ entity_id: targetInvId, action_code: 'stock-discrepancy' }).first();
  assert.ok(discAudit, 'Expected stock-discrepancy audit event on clamped walk-in');

  // Verify OTP for freshPhone -> previously unlinked walk-in bill links automatically!
  await rateLimiter.reset();
  await reqJson('/api/auth/otp/request', { method: 'POST', body: { phone: freshPhone } });
  const otpVerify = await reqJson('/api/auth/otp/verify', { method: 'POST', body: { phone: freshPhone, code: '123456' } });
  assert.equal(otpVerify.status, 200);
  const myBills = await reqJson('/api/me/bills', { token: otpVerify.json.data.accessToken });
  assert.ok(myBills.json.data.bills.some((x: { id: string }) => x.id === walkIn.json.data.bill.id));
});

test('3. 50 concurrent payments across 3 shops produce gapless duplicate-free invoice numbers', async () => {
  const sPhones = ['+919000000031', '+919000000032', '+919000000033'];
  const tokens: string[] = [];
  const itemIds: string[] = [];

  for (const ph of sPhones) {
    const sk = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: ph } })).json.data;
    tokens.push(sk.accessToken);
    const inv = (await reqJson('/api/shop/inventory', { token: sk.accessToken })).json.data.items as Array<{ id: string; hsnConf: boolean }>;
    const confItem = inv.find((it) => it.hsnConf) ?? inv[1];
    itemIds.push(confItem.id);
    await reqJson(`/api/shop/inventory/${confItem.id}`, { method: 'PATCH', token: sk.accessToken, body: { stockQty: 200 } });
  }

  // Create 50 walk-in verified bills (17, 17, 16)
  const billTargets: Array<{ billId: string; shopIdx: number }> = [];
  for (let i = 0; i < 50; i++) {
    const sIdx = i % 3;
    const b = await reqJson('/api/shop/bills', {
      method: 'POST',
      token: tokens[sIdx],
      body: { items: [{ invItemId: itemIds[sIdx], qty: 1 }], verifyNow: true },
    });
    assert.equal(b.status, 201);
    billTargets.push({ billId: b.json.data.bill.id, shopIdx: sIdx });
  }

  // Execute all 50 payments concurrently
  const results = await Promise.all(
    billTargets.map(({ billId, shopIdx }) =>
      reqJson(`/api/shop/bills/${billId}/confirm-payment`, {
        method: 'POST',
        token: tokens[shopIdx],
        body: { method: 'cash' },
      }),
    ),
  );
  assert.ok(results.every((r) => r.status === 200), 'All 50 concurrent confirms must succeed');

  const perShopSeqs: Record<number, number[]> = { 0: [], 1: [], 2: [] };
  results.forEach((r, idx) => {
    const billNo: string = r.json.data.bill.billNo;
    assert.ok(billNo && billNo.length <= 16);
    const seqNum = Number(billNo.split('/')[1]);
    perShopSeqs[billTargets[idx].shopIdx].push(seqNum);
  });

  for (const sIdx of [0, 1, 2]) {
    const sorted = [...perShopSeqs[sIdx]].sort((a, b) => a - b);
    assert.equal(new Set(sorted).size, sorted.length, 'Duplicate invoice sequence numbers detected');
    for (let k = 1; k < sorted.length; k++) {
      assert.equal(sorted[k], sorted[k - 1] + 1, `Gap detected in shop ${sIdx} invoice numbers: ${sorted.join(',')}`);
    }
  }
});

test('4. Customer-lookup minimal fields + audit + rate limit, addresses CRUD & bill SSE scoping', async () => {
  await rateLimiter.reset();
  const s1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } })).json.data;
  const c1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000011' } })).json.data;
  const c2 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000012' } })).json.data;

  // Customer lookup by QR returns minimal fields only
  const look = await reqJson('/api/shop/customer-lookup', {
    method: 'POST',
    token: s1.accessToken,
    body: { qrToken: 'OOK-SEED-QR-001' },
  });
  assert.equal(look.status, 200);
  assert.equal(look.json.data.firstName, 'Ananya');
  assert.equal(look.json.data.registered, true);
  assert.equal(look.json.data.phone, undefined);
  assert.equal(look.json.data.totalSpendPaise, undefined);
  const lookupAudit = await db('audit_event')
    .where({ action_code: 'shop.customer_lookup' })
    .orderBy('created_utc', 'desc')
    .first();
  assert.ok(lookupAudit, 'Customer lookup must record an audit event');

  // Addresses CRUD
  const addrs1 = await reqJson('/api/me/addresses', { token: c1.accessToken });
  assert.equal(addrs1.status, 200);
  assert.ok(addrs1.json.data.addresses.length >= 1);
  const createdAddr = await reqJson('/api/me/addresses', {
    method: 'POST',
    token: c1.accessToken,
    body: { label: 'Office', addrLine: 'Plot 22 Industrial Estate Panipat', pincode: '132103', isDefault: true },
  });
  assert.equal(createdAddr.status, 201);
  assert.equal((await reqJson(`/api/me/addresses/${createdAddr.json.data.address.id}`, { method: 'DELETE', token: c2.accessToken })).status, 403);
  assert.equal((await reqJson(`/api/me/addresses/${createdAddr.json.data.address.id}`, { method: 'DELETE', token: c1.accessToken })).status, 200);

  // SSE scoping: bill:submitted delivered to s1 + c1, NOT c2
  const ac1 = new AbortController();
  const ac2 = new AbortController();
  const stream1 = await fetch(`${baseUrl}/api/events/stream`, { headers: { Authorization: `Bearer ${c1.accessToken}` }, signal: ac1.signal });
  const stream2 = await fetch(`${baseUrl}/api/events/stream`, { headers: { Authorization: `Bearer ${c2.accessToken}` }, signal: ac2.signal });
  const r1 = stream1.body!.getReader();
  const r2 = stream2.body!.getReader();
  const dec = new TextDecoder();

  try {
    const inv = (await reqJson('/api/shop/inventory', { token: s1.accessToken })).json.data.items as Array<{ id: string; hsnConf: boolean; availableQty: number }>;
    const sseItem = inv.find((it) => it.hsnConf && it.availableQty >= 2)!;
    const draftRes = await reqJson('/api/me/bills', { method: 'POST', token: c1.accessToken, body: { shopId: uuidV5('shop_store:retail-1'), items: [{ invItemId: sseItem.id, qty: 1 }] } });
    assert.equal(draftRes.status, 201, JSON.stringify(draftRes.json));
    const draft = draftRes.json.data.bill;
    await reqJson(`/api/me/bills/${draft.id}/submit`, { method: 'POST', token: c1.accessToken });

    let txt1 = '';
    for (let i = 0; i < 4; i++) {
      const ch = await Promise.race([r1.read(), new Promise<{ done: true; value: undefined }>((res) => setTimeout(() => res({ done: true, value: undefined }), 400))]);
      if (ch.value) txt1 += dec.decode(ch.value);
      if (txt1.includes('event: bill:submitted')) break;
    }
    assert.ok(txt1.includes('event: bill:submitted'));

    let txt2 = '';
    for (let i = 0; i < 2; i++) {
      const ch = await Promise.race([r2.read(), new Promise<{ done: true; value: undefined }>((res) => setTimeout(() => res({ done: true, value: undefined }), 250))]);
      if (ch.value) txt2 += dec.decode(ch.value);
    }
    assert.equal(txt2.includes('bill:submitted'), false);
  } finally {
    ac1.abort();
    ac2.abort();
  }

  // Rate limit check on customer-lookup (31st call within 60s -> 429)
  for (let i = 0; i < 30; i++) {
    const r = await reqJson('/api/shop/customer-lookup', { method: 'POST', token: s1.accessToken, body: { phone: '+919000000011' } });
    if (r.status === 429) {
      assert.equal(r.json.error.code, 'RATE_LIMITED');
      return;
    }
  }
  const over = await reqJson('/api/shop/customer-lookup', { method: 'POST', token: s1.accessToken, body: { phone: '+919000000011' } });
  assert.equal(over.status, 429);
});
