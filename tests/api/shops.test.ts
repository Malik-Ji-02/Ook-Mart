import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { seedAll } from '../../scripts/seed/index.js';
import { uuidV5 } from '../../scripts/seed/prng.js';
import { createKnex } from '../../server/db/knex.js';
import { createApp } from '../../server/index.js';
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
  GLOBAL_RATE_LIMIT_MAX: '500',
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

test('1. Public shop & search routes never leak wholesale stores and expose verified retail shops + config', async () => {
  const cfg = await reqJson('/api/public/config');
  assert.equal(cfg.status, 200);
  assert.equal(cfg.json.data.serviceArea.cityCode, 'panipat_in');

  const shopsRes = await reqJson('/api/shops?lat=29.3885&lng=76.9652');
  assert.equal(shopsRes.status, 200);
  const shops: Array<{ id: string; storeKind: string; name: string }> = shopsRes.json.shops;
  assert.equal(shops.length, 6, 'Expected 6 verified retail shops in seed');
  assert.ok(shops.every((s) => s.storeKind === 'retail'), 'Wholesale store leaked into public shop listing');
  assert.ok(!shops.some((s) => /Wholesale|Depot|Factory/i.test(s.name)));

  const pubShopsRes = await reqJson('/api/public/shops?lat=29.3885&lng=76.9652');
  assert.equal(pubShopsRes.status, 200);
  assert.ok(pubShopsRes.json.data.shops.every((s: { storeKind: string }) => s.storeKind === 'retail'));

  const wsShopId = uuidV5('shop_store:wholesale-1');
  const wsDetail = await reqJson(`/api/shops/${wsShopId}`);
  assert.equal(wsDetail.status, 404, 'Wholesale store ID must return 404 on customer shop detail');
  const wsPubDetail = await reqJson(`/api/public/shops/${wsShopId}`);
  assert.equal(wsPubDetail.status, 404, 'Wholesale store ID must return 404 on /api/public/shops/:id');

  const wsInv = await reqJson(`/api/shops/${wsShopId}/inventory`);
  assert.equal(wsInv.status, 404, 'Wholesale inventory must return 404 on customer inventory route');
  const wsPubInv = await reqJson(`/api/public/shops/${wsShopId}/inventory`);
  assert.equal(wsPubInv.status, 404, 'Wholesale inventory must return 404 on /api/public/shops/:id/inventory');

  const searchRes = await reqJson('/api/public/search?q=Atta');
  assert.equal(searchRes.status, 200);
  const items: Array<{ shopId: string }> = searchRes.json.products;
  assert.ok(items.length > 0);
  assert.ok(!items.some((i) => i.shopId === wsShopId), 'Wholesale SKU leaked into public search');

  const legProdRes = await reqJson('/api/products?q=Atta');
  assert.equal(legProdRes.status, 200);
  assert.ok(!legProdRes.json.products.some((i: { shopId: string }) => i.shopId === wsShopId), 'Wholesale SKU leaked into /api/products');

  const custLogin = await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000011' } });
  const meTiersRes = await reqJson('/api/me/tiers', { token: custLogin.json.data.accessToken });
  assert.equal(meTiersRes.status, 200);
  assert.ok(!meTiersRes.json.data.tiers.some((t: { shopId: string }) => t.shopId === wsShopId), 'Wholesale store leaked into /api/me/tiers');
});

test('2. Shopkeeper status toggle, inventory update & manual stock audit log reflect immediately', async () => {
  const login = await reqJson('/api/dev/login', {
    method: 'POST',
    body: { role: 'shopkeeper', phone: '+919000000031' },
  });
  const token = login.json.data.accessToken;
  const myShopId = uuidV5('shop_store:retail-1');

  const patchStatus = await reqJson('/api/shop/me', {
    method: 'PATCH',
    token,
    body: { isDelivNow: false, minDelivFeePaise: 3000 },
  });
  assert.equal(patchStatus.status, 200);
  assert.equal(patchStatus.json.data.shop.isDelivNow, false);
  assert.equal(patchStatus.json.data.shop.minDelivFeePaise, 3000);

  const pubShop = await reqJson(`/api/public/shops/${myShopId}`);
  assert.equal(pubShop.json.data.shop.isDelivNow, false);
  assert.equal(pubShop.json.data.shop.fee, '₹30');

  const invList = await reqJson('/api/shop/inventory', { token });
  assert.equal(invList.status, 200);
  const firstItem = invList.json.data.items[0];
  assert.ok(firstItem);

  const adjRes = await reqJson(`/api/shop/inventory/${firstItem.id}`, {
    method: 'PATCH',
    token,
    body: { stockQty: 0, sellPaise: firstItem.sellPaise },
  });
  assert.equal(adjRes.status, 200);
  assert.equal(adjRes.json.data.item.availableQty, 0);

  const audit = await db('audit_event')
    .where({ entity_kind: 'shop_inventory', entity_id: firstItem.id, action_code: 'inventory.manual_adjust' })
    .first();
  assert.ok(audit, 'Expected audit_event for manual stock adjustment');

  // Cannot adjust another shop's inventory item
  const shop2Login = await reqJson('/api/dev/login', {
    method: 'POST',
    body: { role: 'shopkeeper', phone: '+919000000032' },
  });
  const forbidden = await reqJson(`/api/shop/inventory/${firstItem.id}`, {
    method: 'PATCH',
    token: shop2Login.json.data.accessToken,
    body: { stockQty: 10 },
  });
  assert.equal(forbidden.status, 403);

  // Restore shop status cleanly
  await reqJson('/api/shop/me', { method: 'PATCH', token, body: { isDelivNow: true, minDelivFeePaise: 2500 } });
});

test('3. Tier config validation, manual tier override audit log, advisory suggestions, and /api/me/tiers', async () => {
  const shopLogin = await reqJson('/api/dev/login', {
    method: 'POST',
    body: { role: 'shopkeeper', phone: '+919000000031' },
  });
  const shopToken = shopLogin.json.data.accessToken;

  const badTiers = await reqJson('/api/shop/tiers', {
    method: 'PUT',
    token: shopToken,
    body: {
      tiers: [
        { tierCode: 'bronze', tierRank: 1, minSpendPaise: 0, discBps: 0 },
        { tierCode: 'silver', tierRank: 2, minSpendPaise: 500000, discBps: 200 },
        { tierCode: 'gold', tierRank: 3, minSpendPaise: 100000, discBps: 500 },
        { tierCode: 'diamond', tierRank: 4, minSpendPaise: 750000, discBps: 750 },
        { tierCode: 'platinum', tierRank: 5, minSpendPaise: 1500000, discBps: 1000 },
      ],
    },
  });
  assert.equal(badTiers.status, 400);

  const custLogin = await reqJson('/api/dev/login', {
    method: 'POST',
    body: { role: 'customer', phone: '+919000000011' },
  });
  const custToken = custLogin.json.data.accessToken;
  const custId = custLogin.json.data.user.id;

  const overrideRes = await reqJson(`/api/shop/customers/${custId}/tier`, {
    method: 'PUT',
    token: shopToken,
    body: { tierCode: 'diamond', reason: 'Neighbourhood loyal member' },
  });
  assert.equal(overrideRes.status, 200);
  assert.equal(overrideRes.json.data.customerTier.tierCode, 'diamond');
  assert.equal(overrideRes.json.data.customerTier.isManualOvrd, true);

  const audit = await db('audit_event')
    .where({ entity_kind: 'shop_cust_tier', entity_id: custId, action_code: 'tier.manual_override' })
    .first();
  assert.ok(audit, 'Expected audit_event for manual tier override');

  const meTiers = await reqJson('/api/me/tiers', { token: custToken });
  assert.equal(meTiers.status, 200);
  const s1Entry = meTiers.json.data.tiers.find((t: { shopId: string }) => t.shopId === uuidV5('shop_store:retail-1'));
  assert.equal(s1Entry.tierCode, 'diamond');
  assert.equal(s1Entry.isManualOvrd, true);

  const suggRes = await reqJson('/api/shop/tier-suggestions', { method: 'POST', token: shopToken });
  assert.equal(suggRes.status, 200);
  assert.equal(suggRes.json.data.advisoryOnly, true);
  assert.ok(Array.isArray(suggRes.json.data.suggestions));
});

test('4. Scoped SSE /api/events/stream rejects unauth and delivers tier.updated only to target customer', async () => {
  const unauthRes = await fetch(`${baseUrl}/api/events/stream`);
  assert.equal(unauthRes.status, 401);

  const cust1Login = await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000011' } });
  const cust2Login = await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000012' } });
  const shopLogin = await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } });

  const abort1 = new AbortController();
  const abort2 = new AbortController();
  const res1 = await fetch(`${baseUrl}/api/events/stream`, {
    headers: { Authorization: `Bearer ${cust1Login.json.data.accessToken}` },
    signal: abort1.signal,
  });
  const res2 = await fetch(`${baseUrl}/api/events/stream`, {
    headers: { Authorization: `Bearer ${cust2Login.json.data.accessToken}` },
    signal: abort2.signal,
  });
  assert.equal(res1.status, 200);
  assert.equal(res2.status, 200);

  const reader1 = res1.body!.getReader();
  const reader2 = res2.body!.getReader();
  const decoder = new TextDecoder();

  // Trigger tier update specifically for customer 1
  await reqJson(`/api/shop/customers/${cust1Login.json.data.user.id}/tier`, {
    method: 'PUT',
    token: shopLogin.json.data.accessToken,
    body: { tierCode: 'platinum', reason: 'SSE delivery check' },
  });

  // Read chunks from reader1 until tier.updated appears
  let text1 = '';
  for (let i = 0; i < 4; i++) {
    const chunk = await Promise.race([
      reader1.read(),
      new Promise<{ done: true; value: undefined }>((r) => setTimeout(() => r({ done: true, value: undefined }), 500)),
    ]);
    if (chunk.value) text1 += decoder.decode(chunk.value);
    if (text1.includes('event: tier.updated')) break;
  }
  assert.ok(text1.includes('event: tier.updated'), `Expected customer 1 to receive tier.updated, got: ${text1}`);

  // Customer 2 must NOT receive customer 1's tier.updated
  let text2 = '';
  for (let i = 0; i < 2; i++) {
    const chunk = await Promise.race([
      reader2.read(),
      new Promise<{ done: true; value: undefined }>((r) => setTimeout(() => r({ done: true, value: undefined }), 250)),
    ]);
    if (chunk.value) text2 += decoder.decode(chunk.value);
  }
  assert.equal(text2.includes('tier.updated'), false, `Customer 2 must not receive customer 1 tier event: ${text2}`);

  abort1.abort();
  abort2.abort();
});
