import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { createApp } from '../../server/index.js';
import { createKnex } from '../../server/db/knex.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { deriveSeedPassword } from '../../server/services/passwordService.js';
import { seedAll } from '../../scripts/seed/index.js';
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const testUrl = process.env.TEST_DATABASE_URL;
assert.ok(testUrl && new URL(testUrl).pathname.endsWith('_test'), 'A dedicated test database is required');
const db = createKnex({ connectionString: testUrl });
let server: http.Server, base: string, root: string, admin: string, customer: string, adminId: string;
const details = { titleInternal: 'Banner API marker', altText: 'Banner marker', clickKind: 'none', clickTarget: '',
  startUtc: null, endUtc: null, isActive: true, sortOrder: 0 };
const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
async function json(route: string, token: string, method: string, body?: unknown) {
  return fetch(base + route, { method, headers: { ...auth(token), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
}
async function upload(token: string, bytes: Buffer, mime = 'image/png', fields: unknown = details) {
  const form = new FormData();
  form.append('details', JSON.stringify(fields));
  form.append('media', new Blob([new Uint8Array(bytes)], { type: mime }), 'banner');
  return fetch(base + '/api/admin/banners', { method: 'POST', headers: auth(token), body: form });
}
test.before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'ook-banner-test-'));
  const env = { ...process.env, NODE_ENV: 'development', ALLOW_DEV_AUTH: 'true', ALLOW_DEV_SEED: 'true',
    DATABASE_URL: testUrl, HOME_BANNER_DIR: root, SEED_PASSWORD_SECRET: TEST_SEED_PASSWORD_SECRET,
    JWT_SECRET: process.env.JWT_SECRET || 'test-jwt-secret-for-suite', OTP_HMAC_SECRET: process.env.OTP_HMAC_SECRET || 'test-otp-secret-for-suite' };
  await seedAll(db, env);
  server = http.createServer(createApp({ db, env, otpProvider: new DevOtpProvider(env), rateLimiter: new InMemoryRateLimiter() }));
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  base = 'http://127.0.0.1:' + (server.address() as { port: number }).port;
  const a = await loginSeededUser(base, db, '+919000000001', 'admin');
  admin = a.accessToken; adminId = a.user.id;
  await db('user_credential').where({ user_id: adminId }).update({ reauth_until_utc: null });
  customer = (await loginSeededUser(base, db, '+919000000011', 'customer')).accessToken;
});
test.after(async () => {
  if (adminId) await db('user_credential').where({ user_id: adminId }).update({ reauth_until_utc: null });
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  await db.destroy();
  if (root) await fs.rm(root, { recursive: true, force: true });
});
test('banner authorization, validation, image pipeline, counters and removal', async () => {
  const png = await sharp({ create: { width: 1200, height: 600, channels: 3, background: 'green' } })
    .withMetadata().png().toBuffer();
  assert.equal((await fetch(base + '/api/admin/banners')).status, 401);
  assert.equal((await json('/api/admin/banners', customer, 'GET')).status, 403);
  for (const [phone, role] of [['+919000000031', 'shopkeeper'], ['+919000000041', 'wholesaler'], ['+919000000051', 'driver']]) {
    const session = await loginSeededUser(base, db, phone, role);
    assert.equal((await json('/api/admin/banners', session.accessToken, 'GET')).status, 403);
  }
  assert.equal((await upload(admin, Buffer.from('<svg></svg>'))).status, 400);
  assert.equal((await upload(admin, png, 'image/png', { ...details, clickKind: 'external', clickTarget: 'https://127.0.0.1' })).status, 400);
  const created = await upload(admin, png);
  assert.equal(created.status, 201);
  const id = (await created.json()).data.id as string;
  const list = await (await json('/api/public/banners', customer, 'GET')).json();
  const banner = list.data.items.find((b: { id: string }) => b.id === id);
  assert.ok(banner);
  const media = await fetch(base + banner.mediaUrl, { headers: { Range: 'bytes=0-31' } });
  assert.equal(media.status, 206);
  assert.equal(media.headers.get('x-content-type-options'), 'nosniff');
  const full = await fetch(base + banner.mediaUrl);
  assert.equal((await sharp(Buffer.from(await full.arrayBuffer())).metadata()).exif, undefined);
  await Promise.all(Array.from({ length: 50 }, async () => {
    assert.equal((await json('/api/public/banners/' + id + '/view', customer, 'POST')).status, 200);
  }));
  const report = await (await json('/api/admin/banners', admin, 'GET')).json();
  assert.equal(report.data.items.find((b: { id: string }) => b.id === id).views, 50);
  assert.equal((await json('/api/admin/banners/' + id, admin, 'DELETE')).status, 403);
  const updated = await json('/api/admin/banners/' + id, admin, 'PATCH', { ...details, isActive: false });
  assert.equal(updated.status, 200);
  const after = await (await json('/api/public/banners', customer, 'GET')).json();
  assert.ok(!after.data.items.some((b: { id: string }) => b.id === id));
  const password = deriveSeedPassword(adminId, TEST_SEED_PASSWORD_SECRET);
  assert.equal((await json('/api/auth/reauth', admin, 'POST', { password })).status, 200);
  assert.equal((await json('/api/admin/banners/' + id + '?permanent=true', admin, 'DELETE')).status, 200);
});

test('video poster, scheduling and atomic reorder', async () => {
  const video = await fs.readFile('tests/fixtures/banners/generated.webm');
  const poster = await sharp({ create: { width: 800, height: 400, channels: 3, background: 'green' } }).png().toBuffer();
  async function create(withPoster: boolean, fields: typeof details) {
    const form = new FormData();
    form.append('details', JSON.stringify(fields));
    form.append('media', new Blob([new Uint8Array(video)], { type: 'video/webm' }), 'video.webm');
    if (withPoster) form.append('poster', new Blob([new Uint8Array(poster)], { type: 'image/png' }), 'poster.png');
    return fetch(base + '/api/admin/banners', { method: 'POST', headers: auth(admin), body: form });
  }
  assert.equal((await create(false, details)).status, 400);
  const one = await create(true, details);
  assert.equal(one.status, 201);
  const first = (await one.json()).data.id as string;
  const later = new Date(Date.now() + 3600_000).toISOString();
  const two = await create(true, { ...details, startUtc: later } as typeof details);
  assert.equal(two.status, 201);
  const second = (await two.json()).data.id as string;
  const live = await (await json('/api/public/banners', customer, 'GET')).json();
  assert.ok(live.data.items.some((b: { id: string; posterUrl: string }) => b.id === first && b.posterUrl));
  assert.ok(!live.data.items.some((b: { id: string }) => b.id === second));
  const report = await (await json('/api/admin/banners?limit=100', admin, 'GET')).json();
  const ordered = report.data.orderedIds as string[];
  assert.equal((await json('/api/admin/banners/reorder', admin, 'PUT', { ids: [...ordered, first] })).status, 400);
  assert.equal((await json('/api/admin/banners/reorder', admin, 'PUT', { ids: [...ordered].reverse() })).status, 200);
  const password = deriveSeedPassword(adminId, TEST_SEED_PASSWORD_SECRET);
  assert.equal((await json('/api/auth/reauth', admin, 'POST', { password })).status, 200);
  for (const id of [first, second]) assert.equal((await json('/api/admin/banners/' + id + '?permanent=true', admin, 'DELETE')).status, 200);
});
