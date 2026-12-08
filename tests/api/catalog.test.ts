import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { seedAll } from '../../scripts/seed/index.js';
import { createKnex } from '../../server/db/knex.js';
import { createApp } from '../../server/index.js';
import { LiveGeminiEnricher, MockEnricher, redactSecret } from '../../server/services/enrichWorker.js';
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
  MOCK_ENRICHER: 'true',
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

  const app = createApp({
    db,
    otpProvider: new DevOtpProvider(testEnv),
    rateLimiter,
    catalogEnricher: new MockEnricher(),
    env: testEnv,
  });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (db) await db.destroy();
});

test('1. Barcode hit, exact normalized hit, and fuzzy candidates (never autoLink on fuzzy)', async () => {
  const login = await reqJson('/api/dev/login', {
    method: 'POST',
    body: { role: 'shopkeeper', phone: '+919000000031' },
  });
  const token = login.json.data.accessToken;

  const sample = await db('global_catalog').whereNotNull('barcode_ean').first();
  assert.ok(sample);

  const eanHit = await reqJson('/api/catalog/match', {
    method: 'POST',
    token,
    body: { barcodeEan: String(sample.barcode_ean), brand: 'Any', itemName: 'Anything', packQty: '1', packUnit: 'pcs' },
  });
  assert.equal(eanHit.status, 200);
  assert.equal(eanHit.json.data.matchType, 'barcode_exact');
  assert.equal(eanHit.json.data.autoLink, true);
  assert.equal(eanHit.json.data.exactMatch.catItemId, sample.id);

  const normHit = await reqJson('/api/catalog/match', {
    method: 'POST',
    token,
    body: {
      brand: String(sample.brand_name).toUpperCase(),
      itemName: `${sample.item_name} Family Pack`,
      packQty: String(sample.pack_qty),
      packUnit: String(sample.pack_unit),
    },
  });
  assert.equal(normHit.status, 200);
  assert.equal(normHit.json.data.matchType, 'norm_exact');
  assert.equal(normHit.json.data.autoLink, true);

  const fuzzyHit = await reqJson('/api/catalog/match', {
    method: 'POST',
    token,
    body: {
      brand: String(sample.brand_name),
      itemName: `${sample.item_name} Special Spice Blend`,
      packQty: '999',
      packUnit: 'g',
    },
  });
  assert.equal(fuzzyHit.status, 200);
  assert.notEqual(fuzzyHit.json.data.matchType, 'norm_exact');
  assert.equal(fuzzyHit.json.data.autoLink, false, 'Fuzzy match must NEVER auto-link');
});

test('2. Concurrent new-product creation is race-safe and MockEnricher populates ai_generated with NULL ground_html', async () => {
  const s1 = await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } });
  const s2 = await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000032' } });
  const suffix = Date.now();
  const payload = {
    brand: `TestRaceBrand ${suffix}`,
    itemName: `Pure Cow Milk ${suffix}`,
    packQty: '1',
    packUnit: 'L',
    mrpPaise: 7000,
    sellPaise: 6600,
    stockQty: 25,
  };

  const [r1, r2] = await Promise.all([
    reqJson('/api/shop/inventory/new-product', { method: 'POST', token: s1.json.data.accessToken, body: payload }),
    reqJson('/api/shop/inventory/new-product', { method: 'POST', token: s2.json.data.accessToken, body: payload }),
  ]);

  assert.equal(r1.status, 201);
  assert.equal(r2.status, 201);
  assert.equal(r1.json.data.catalogItem.catItemId, r2.json.data.catalogItem.catItemId, 'Concurrent calls must share 1 canonical global_catalog row');

  const jobId = (r1.json.data.job || r2.json.data.job)?.id;
  assert.ok(jobId, 'Expected enrichment job for new catalog item');

  // Poll job until MockEnricher finishes
  let finalJob: any = null;
  for (let i = 0; i < 15; i++) {
    const jr = await reqJson(`/api/catalog/enrich-jobs/${jobId}`, { token: s1.json.data.accessToken });
    finalJob = jr.json.data.job;
    if (finalJob.jobState === 'succeeded') break;
    await new Promise((r) => setTimeout(r, 80));
  }
  assert.equal(finalJob?.jobState, 'succeeded');
  assert.equal(finalJob?.catalogItem?.verifyState, 'ai_generated');
  assert.equal(finalJob?.catalogItem?.hsnCode, '04012000');

  const rawRow = await db('global_catalog').where({ id: finalJob.catItemId }).first();
  assert.equal(rawRow.ground_html, null, 'ground_html must remain NULL when grounding is disabled');
});

test('3. Shopkeeper confirm-tax promotes verify_state, writes audit_event, and report flags catalog', async () => {
  const s1 = await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000031' } });
  const token = s1.json.data.accessToken;
  const suffix = Date.now() + 1;

  const createRes = await reqJson('/api/shop/inventory/new-product', {
    method: 'POST',
    token,
    body: {
      brand: `TaxTest ${suffix}`,
      itemName: `Herbal Tea ${suffix}`,
      packQty: '250',
      packUnit: 'g',
      mrpPaise: 15000,
      sellPaise: 14000,
      stockQty: 12,
    },
  });
  const invId = createRes.json.data.inventoryItemId;
  const catId = createRes.json.data.catalogItem.catItemId;

  const confirmRes = await reqJson(`/api/shop/inventory/${invId}/confirm-tax`, {
    method: 'PATCH',
    token,
    body: { hsnCode: '09024020', gstBpsOvrd: 500 },
  });
  assert.equal(confirmRes.status, 200);
  assert.equal(confirmRes.json.data.hsnConf, true);
  assert.equal(confirmRes.json.data.catalogItem.verifyState, 'shopkeeper_confirmed');
  assert.equal(confirmRes.json.data.catalogItem.hsnCode, '09024020');

  const pubCat = await reqJson(`/api/public/catalog/${catId}`);
  assert.equal(pubCat.status, 200);
  assert.equal(pubCat.json.data.catalogItem.verifyState, 'shopkeeper_confirmed');

  const reportRes = await reqJson(`/api/catalog/${catId}/report`, {
    method: 'POST',
    token,
    body: { reason: 'Pack weight differs from label' },
  });
  assert.equal(reportRes.status, 201);
  assert.equal(reportRes.json.data.reported, true);
});

test('4. LiveGeminiEnricher sends key via header only and never leaks secret in errors', async () => {
  const fakeSecret = ['AIza', 'SyFakeSecretUnitTestValue99999999'].join('');
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    assert.ok(!String(url).includes(fakeSecret), 'API key must NEVER be in URL');
    const hdrs = (init?.headers || {}) as Record<string, string>;
    assert.equal(hdrs['x-goog-api-key'], fakeSecret);
    return new Response(`Upstream error with key=${fakeSecret}`, { status: 500 });
  };
  try {
    const live = new LiveGeminiEnricher(fakeSecret, 'gemini-2.5-flash', false);
    await assert.rejects(
      () =>
        live.enrich({
          catItemId: '00000000-0000-0000-0000-000000000001',
          itemName: 'Test Item',
          brandName: 'Test Brand',
          packQty: '1',
          packUnit: 'kg',
          categoryCode: null,
        }),
      (err: Error) => {
        assert.ok(!err.message.includes(fakeSecret), 'Secret leaked in error message!');
        assert.ok(err.message.includes('[REDACTED'));
        return true;
      },
    );
    assert.ok(!redactSecret(`bad ${fakeSecret}`, fakeSecret).includes(fakeSecret));
  } finally {
    globalThis.fetch = prevFetch;
  }
});
