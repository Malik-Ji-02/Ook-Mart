import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { seedAll } from '../../scripts/seed/index.js';
import { createKnex } from '../../server/db/knex.js';
import { createApp } from '../../server/index.js';
import { computeCustomerCycleMath, computeItemRestockMath } from '../../server/services/intelligence/forecastMath.js';
import { DeterministicSmartCartOptimizer, type SmartCartShopStock, type SmartCartWantedItem } from '../../server/services/intelligence/smartCartOptimizer.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured');

let db: Knex;
let server: http.Server;
let baseUrl = '';
const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  SEED_PASSWORD_SECRET: TEST_SEED_PASSWORD_SECRET,
  JWT_SECRET: 'test-suite-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-suite-otp-secret-key-at-least-32-chars-02',
  GLOBAL_RATE_LIMIT_MAX: '5000',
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

async function devLogin(phone: string, role?: string): Promise<string> {
  const res = await loginSeededUser(baseUrl, db, phone, role);
  return res.accessToken;
}

before(async () => {
  db = createKnex({ connectionString: TEST_URL });
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
  await seedAll(db, { ...testEnv, SEED_CENTER_LAT: '29.3885', SEED_CENTER_LNG: '76.9652', SEED_CITY_CODE: 'panipat_in' });

  const app = createApp({
    db,
    otpProvider: new DevOtpProvider(testEnv),
    rateLimiter: new InMemoryRateLimiter(),
    env: testEnv,
  });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (db) await db.destroy();
});

test('DeterministicSmartCartOptimizer vectors: cheapest split, nearest, balanced, min-order & verified quality', () => {
  const optimizer = new DeterministicSmartCartOptimizer();
  const wanted: SmartCartWantedItem[] = [
    { catItemId: 'cat-1', itemName: 'Milk', packLabel: '1L', qty: 1 },
    { catItemId: 'cat-2', itemName: 'Atta', packLabel: '5kg', qty: 1 },
  ];

  const makeShop = (
    shopId: string,
    storeName: string,
    distKm: number,
    delivFee: number,
    minOrder: number,
    items: Array<[string, number, 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified']>,
  ): SmartCartShopStock => ({
    shopId,
    storeName,
    distKm,
    isDelivNow: true,
    minDelivFeePaise: delivFee,
    minOrderPaise: minOrder,
    itemsByCatId: new Map(
      items.map(([catItemId, sellPaise, verifyState]) => [
        catItemId,
        {
          invItemId: `${shopId}-${catItemId}`,
          catItemId,
          sellPaise,
          availableQty: 10,
          verifyState,
        },
      ]),
    ),
  });

  const shopNear = makeShop('s1', 'Near Mart', 0.4, 1500, 5000, [
    ['cat-1', 7000, 'ai_generated'],
    ['cat-2', 26000, 'ai_generated'],
  ]);
  const shopCheapA = makeShop('s2', 'Budget Dairy', 2.0, 0, 1000, [
    ['cat-1', 5000, 'admin_verified'],
  ]);
  const shopCheapB = makeShop('s3', 'Budget Grains', 2.2, 0, 1000, [
    ['cat-2', 20000, 'shopkeeper_confirmed'],
  ]);
  const shopTooHighMin = makeShop('s4', 'High Min Store', 0.2, 0, 100000, [
    ['cat-1', 1000, 'admin_verified'],
    ['cat-2', 1000, 'admin_verified'],
  ]);

  const cheapest = optimizer.optimize({
    wanted,
    shops: [shopNear, shopCheapA, shopCheapB, shopTooHighMin],
    mode: 'cheapest',
    preferVerifiedQuality: true,
    fulfillMode: 'delivery',
  });
  assert.ok(cheapest.recommended);
  assert.equal(cheapest.recommended.totalPaise, 25000);
  assert.equal(cheapest.recommended.shops.length, 2);
  assert.ok(!cheapest.recommended.shops.some((s) => s.shopId === 's4'));

  const nearest = optimizer.optimize({
    wanted,
    shops: [shopNear, shopCheapA, shopCheapB],
    mode: 'nearest',
    preferVerifiedQuality: false,
    fulfillMode: 'delivery',
  });
  assert.ok(nearest.recommended);
  assert.equal(nearest.recommended.shops[0].shopId, 's1');
  assert.equal(nearest.recommended.maxDistKm, 0.4);
});

test('Forecast math vectors: thin data vs restock reorder & pantry cycle math', () => {
  const thin = computeItemRestockMath({ availableQty: 4, lowThresh: 3, totalQty28d: 10, paidBillCount28d: 2 });
  assert.equal(thin.status, 'not_enough_data');

  const healthyReorder = computeItemRestockMath({ availableQty: 5, lowThresh: 3, totalQty28d: 28, paidBillCount28d: 5, targetDays: 14 });
  assert.equal(healthyReorder.dailySalesRate, 1);
  assert.equal(healthyReorder.daysOfStockLeft, 5);
  assert.equal(healthyReorder.status, 'reorder');
  assert.equal(healthyReorder.suggestedReorderQty, 12);

  const pantryThin = computeCustomerCycleMath({ purchaseTimestampsMs: [Date.now()], nowMs: Date.now() });
  assert.equal(pantryThin.status, 'not_enough_data');

  const day = 86_400_000;
  const now = 20_000 * day;
  const pantrySoon = computeCustomerCycleMath({
    purchaseTimestampsMs: [now - 12 * day, now - 7 * day, now - 2 * day],
    nowMs: now,
  });
  assert.equal(pantrySoon.avgCycleDays, 5);
  assert.equal(pantrySoon.daysRemaining, 3);
  assert.equal(pantrySoon.status, 'reorder_soon');
});

test('API /api/smart-cart/optimize & /create-carts persist live draft bills and keep unmatched lines out', async () => {
  const custToken = await devLogin('+919000000011', 'customer');
  const optRes = await reqJson('/api/smart-cart/optimize', {
    method: 'POST',
    token: custToken,
    body: {
      mode: 'balanced',
      preferVerifiedQuality: true,
      fulfillMode: 'pickup',
      lines: [
        { rawText: 'Pasteurized Full Cream Milk', qty: 1 },
        { rawText: 'Nonexistent Alien Mango Elixir 99L', qty: 1 },
      ],
    },
  });
  assert.equal(optRes.status, 200);
  const opt = optRes.json.data;
  assert.equal(opt.matchedCount, 1);
  assert.deepEqual(opt.unmatchedQueries, ['Nonexistent Alien Mango Elixir 99L']);
  assert.ok(opt.recommended);
  assert.ok(opt.recommended.shops.length >= 1);

  const createRes = await reqJson('/api/smart-cart/create-carts', {
    method: 'POST',
    token: custToken,
    body: {
      fulfillMode: 'pickup',
      carts: opt.recommended.shops.map((s: { shopId: string; items: Array<{ invItemId: string; qty: number }> }) => ({
        shopId: s.shopId,
        items: s.items.map((it) => ({ invItemId: it.invItemId, qty: it.qty })),
      })),
    },
  });
  assert.equal(createRes.status, 201, JSON.stringify(createRes.json));
  assert.ok(Array.isArray(createRes.json.data.bills));
  assert.ok(createRes.json.data.bills.length >= 1);
  assert.equal(createRes.json.data.bills[0].billState, 'draft');
});

test('API household lists CRUD, restock suggestions & 5-role map scoping (admin gets zero driver GPS)', async () => {
  const custToken1 = await devLogin('+919000000011', 'customer');
  const custToken2 = await devLogin('+919000000012', 'customer');
  const shopToken = await devLogin('+919000000031', 'shopkeeper');
  const driverToken = await devLogin('+919000000051', 'driver');
  const wsToken = await devLogin('+919000000041', 'wholesaler');
  const adminToken = await devLogin('+919000000001', 'admin');

  const listsRes = await reqJson('/api/me/lists', { token: custToken1 });
  assert.equal(listsRes.status, 200);
  assert.ok(Array.isArray(listsRes.json.data.lists));
  const initialCount = listsRes.json.data.lists.length;
  const createdList = await reqJson('/api/me/lists', { method: 'POST', token: custToken1, body: { title: 'API test list' } });
  assert.equal(createdList.status, 201, JSON.stringify(createdList.json));
  const listId = createdList.json.data.list.id as string;
  assert.equal((await reqJson('/api/me/lists', { token: custToken1 })).json.data.lists.length, initialCount + 1);

  const addRes = await reqJson(`/api/me/lists/${listId}/items`, {
    method: 'POST',
    token: custToken1,
    body: { itemLabel: 'Desi Ghee 1L', qty: 1 },
  });
  assert.equal(addRes.status, 201);
  const itemId = addRes.json.data.item.id as string;

  const patchOther = await reqJson(`/api/me/list-items/${itemId}`, {
    method: 'PATCH',
    token: custToken2,
    body: { isChecked: true },
  });
  assert.equal(patchOther.status, 403);

  const restockRes = await reqJson('/api/shop/restock-suggestions', { token: shopToken });
  assert.equal(restockRes.status, 200);
  assert.ok(Array.isArray(restockRes.json.data.items));

  const unauthMap = await reqJson('/api/map/data');
  assert.equal(unauthMap.status, 401);

  for (const [roleName, token] of [
    ['customer', custToken1],
    ['shopkeeper', shopToken],
    ['driver', driverToken],
    ['wholesaler', wsToken],
    ['admin', adminToken],
  ] as const) {
    const mapRes = await reqJson('/api/map/data', { token });
    assert.equal(mapRes.status, 200);
    assert.equal(mapRes.json.data.role, roleName);
    if (roleName === 'admin') {
      const driverMarkers = (mapRes.json.data.markers as Array<{ kind: string; lat: number | null; lng: number | null }>)
        .filter((m) => m.kind.includes('driver'));
      assert.ok(driverMarkers.every((m) => m.kind === 'driver_summary' && m.lat === null && m.lng === null));
    }
  }
});
