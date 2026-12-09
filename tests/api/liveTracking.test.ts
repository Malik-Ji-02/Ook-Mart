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
import { purgeOldDriverLocationPings } from '../../server/services/delivery/locationTrackingService.js';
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
  DRIVER_PING_RATE_MAX: '30',
  DRIVER_PING_RETENTION_DAYS: '30',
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
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (db) await db.destroy();
});

test('1. Ping coordinate, timestamp, role & active-state validation', async () => {
  const drv0 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'driver', phone: '+919000000051' } })).json.data;
  const drv6 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'driver', phone: '+919000000056' } })).json.data;
  const c1 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000011' } })).json.data;

  // b11-paid-picked is assigned/picked_up for driver 6 (driver_profile:6)
  const pickedJobId = uuidV5(`delivery_job:${uuidV5('bill_doc:b11-paid-picked')}`);
  const bcastJobId = uuidV5(`delivery_job:${uuidV5('bill_doc:b6-paid-intra')}`);

  // Customer forbidden
  assert.equal((await reqJson('/api/driver/location/ping', { method: 'POST', token: c1.accessToken, body: { jobId: pickedJobId, lat: 29.39, lng: 76.96 } })).status, 403);

  // Wrong driver forbidden
  assert.equal((await reqJson('/api/driver/location/ping', { method: 'POST', token: drv0.accessToken, body: { jobId: pickedJobId, lat: 29.39, lng: 76.96 } })).status, 403);

  // Bad coords / future timestamp
  assert.equal((await reqJson('/api/driver/location/ping', { method: 'POST', token: drv6.accessToken, body: { jobId: pickedJobId, lat: 95, lng: 76.96 } })).status, 400);
  const futureIso = new Date(Date.now() + 10 * 60_000).toISOString();
  assert.equal((await reqJson('/api/driver/location/ping', { method: 'POST', token: drv6.accessToken, body: { jobId: pickedJobId, lat: 29.39, lng: 76.96, timestampUtc: futureIso } })).status, 400);

  // Job not in assigned/picked_up rejected even after assign attempt fails (driver 0 not assigned on b6)
  await db('delivery_job').where({ id: bcastJobId }).update({ driver_id: uuidV5('driver_profile:1') });
  const nonActive = await reqJson('/api/driver/location/ping', { method: 'POST', token: drv0.accessToken, body: { jobId: bcastJobId, lat: 29.39, lng: 76.96 } });
  assert.equal(nonActive.status, 409);
  assert.equal(nonActive.json.error.code, 'NO_ACTIVE_DELIVERY_STATE');
});

test('2. Trail capped at 20, speed anomaly audit, SSE delivery:location scoped (no admin/other cust) & hidden when delivered', async () => {
  const s2 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'shopkeeper', phone: '+919000000032' } })).json.data;
  const drv6 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'driver', phone: '+919000000056' } })).json.data;
  const c9 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000019' } })).json.data;
  const cOther = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'customer', phone: '+919000000012' } })).json.data;
  const admin = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'admin', phone: '+919000000001' } })).json.data;

  const bill11Id = uuidV5('bill_doc:b11-paid-picked');
  const job11Id = uuidV5(`delivery_job:${bill11Id}`);

  // Send 22 normal pings across a few seconds -> verify trail max 20
  const baseMs = Date.now() - 25_000;
  for (let i = 0; i < 22; i++) {
    const res = await reqJson('/api/driver/location/ping', {
      method: 'POST',
      token: drv6.accessToken,
      body: {
        jobId: job11Id,
        lat: 29.3885 + i * 0.0002,
        lng: 76.9652 + i * 0.0002,
        timestampUtc: new Date(baseMs + i * 1000).toISOString(),
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.data.plausible, true);
    assert.ok(res.json.data.trail.length <= 20);
  }

  // Subscribe customer 9 (bill owner), shop 2, other customer, and admin to SSE
  const acC9 = new AbortController();
  const acOther = new AbortController();
  const acAdm = new AbortController();
  const stC9 = await fetch(`${baseUrl}/api/events/stream`, { headers: { Authorization: `Bearer ${c9.accessToken}` }, signal: acC9.signal });
  const stOther = await fetch(`${baseUrl}/api/events/stream`, { headers: { Authorization: `Bearer ${cOther.accessToken}` }, signal: acOther.signal });
  const stAdm = await fetch(`${baseUrl}/api/events/stream`, { headers: { Authorization: `Bearer ${admin.accessToken}` }, signal: acAdm.signal });

  try {
    // Teleport jump -> plausibility flag false + audit event + SSE check
    const jumpRes = await reqJson('/api/driver/location/ping', {
      method: 'POST',
      token: drv6.accessToken,
      body: { jobId: job11Id, lat: 28.6139, lng: 77.2090, timestampUtc: new Date().toISOString() },
    });
    assert.equal(jumpRes.status, 200);
    assert.equal(jumpRes.json.data.plausible, false);
    assert.ok(jumpRes.json.data.speedKmph > 140);

    const anomalyAudit = await db('audit_event').where({ entity_id: job11Id, action_code: 'tracking.speed_anomaly' }).first();
    assert.ok(anomalyAudit);

    const dec = new TextDecoder();
    const rC9 = stC9.body!.getReader();
    let txtC9 = '';
    for (let i = 0; i < 4; i++) {
      const ch = await Promise.race([rC9.read(), new Promise<{ done: true; value: undefined }>((r) => setTimeout(() => r({ done: true, value: undefined }), 300))]);
      if (ch.value) txtC9 += dec.decode(ch.value);
      if (txtC9.includes('delivery:location')) break;
    }
    assert.ok(txtC9.includes('delivery:location'));

    const rOther = stOther.body!.getReader();
    const chO = await Promise.race([rOther.read(), new Promise<{ done: true; value: undefined }>((r) => setTimeout(() => r({ done: true, value: undefined }), 250))]);
    assert.equal(chO.value ? dec.decode(chO.value).includes('delivery:location') : false, false);

    const rAdm = stAdm.body!.getReader();
    const chA = await Promise.race([rAdm.read(), new Promise<{ done: true; value: undefined }>((r) => setTimeout(() => r({ done: true, value: undefined }), 250))]);
    assert.equal(chA.value ? dec.decode(chA.value).includes('delivery:location') : false, false);
  } finally {
    acC9.abort();
    acOther.abort();
    acAdm.abort();
  }

  // Customer & shopkeeper see active liveLocation trail (20 pts)
  const custTrack = await reqJson(`/api/me/deliveries/${bill11Id}`, { token: c9.accessToken });
  assert.equal(custTrack.status, 200);
  assert.equal(custTrack.json.data.liveLocation.trail.length, 20);
  assert.equal(custTrack.json.data.liveLocation.latestLat, 28.6139);

  // Admin directory & detail have NO live location coordinates
  const admDrvList = await reqJson('/api/admin/applications?kind=driver', { token: admin.accessToken });
  assert.equal(admDrvList.status, 200);
  const admDrvDetail = await reqJson(`/api/admin/applications/driver/${uuidV5('driver_profile:6')}`, { token: admin.accessToken });
  assert.equal(admDrvDetail.status, 200);
  const admStr = JSON.stringify([admDrvList.json, admDrvDetail.json]);
  assert.equal(admStr.includes('last_lat'), false);
  assert.equal(admStr.includes('liveLocation'), false);

  // Mark delivered -> liveLocation hidden (null)
  await db('delivery_job').where({ id: job11Id }).update({ deliv_state: 'delivered' });
  const afterDone = await reqJson(`/api/me/deliveries/${bill11Id}`, { token: c9.accessToken });
  assert.equal(afterDone.json.data.liveLocation, null);
  const shopJobs = await reqJson('/api/shop/deliveries', { token: s2.accessToken });
  const shopJ11 = (shopJobs.json.data.jobs as Array<{ id: string; liveLocation: unknown }>).find((j) => j.id === job11Id)!;
  assert.equal(shopJ11.liveLocation, null);
});

test('3. Retention purge deletes pings older than DRIVER_PING_RETENTION_DAYS and keeps recent ones, plus rate limit 429', async () => {
  const drv6 = (await reqJson('/api/dev/login', { method: 'POST', body: { role: 'driver', phone: '+919000000056' } })).json.data;
  const oldId = newUuid();
  const recentId = newUuid();
  const job7Id = uuidV5(`delivery_job:${uuidV5('bill_doc:b7-paid-interstate')}`);
  const drv6Id = uuidV5('driver_profile:6');

  const now = new Date();
  await db('driver_loc_ping').insert([
    { id: oldId, driver_id: drv6Id, deliv_job_id: job7Id, lat_dec: 29.39, lng_dec: 76.96, ping_utc: new Date(now.getTime() - 35 * 86_400_000) },
    { id: recentId, driver_id: drv6Id, deliv_job_id: job7Id, lat_dec: 29.391, lng_dec: 76.961, ping_utc: new Date(now.getTime() - 5 * 86_400_000) },
  ]);

  const purgeRes = await purgeOldDriverLocationPings(db, now, testEnv);
  assert.ok(purgeRes.deletedCount >= 1);
  assert.equal(await db('driver_loc_ping').where({ id: oldId }).first(), undefined);
  assert.ok(await db('driver_loc_ping').where({ id: recentId }).first());

  // Ping rate limit check (31+ pings -> 429)
  let hit429 = false;
  for (let i = 0; i < 35; i++) {
    const r = await reqJson('/api/driver/location/ping', {
      method: 'POST',
      token: drv6.accessToken,
      body: { jobId: job7Id, lat: 29.39 + i * 0.0001, lng: 76.96 },
    });
    if (r.status === 429) {
      hit429 = true;
      break;
    }
  }
  assert.equal(hit429, true);
});
