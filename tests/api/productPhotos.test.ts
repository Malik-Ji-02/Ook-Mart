import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import sharp from 'sharp';
import { seedAll } from '../../scripts/seed/index.js';
import { createApp } from '../../server/index.js';
import { createKnex } from '../../server/db/knex.js';
import { assertUuid36 } from '../../server/db/rowMapper.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';
import { loginSeededUser, TEST_SEED_PASSWORD_SECRET } from './testAuthHelper.js';

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  DATABASE_URL: process.env.TEST_DATABASE_URL || process.env.DATABASE_URL,
  SEED_PASSWORD_SECRET: process.env.SEED_PASSWORD_SECRET || TEST_SEED_PASSWORD_SECRET,
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: process.env.JWT_SECRET || 'test-jwt-secret-for-suite',
  OTP_HMAC_SECRET: process.env.OTP_HMAC_SECRET || 'test-otp-secret-for-suite',
};

const db = createKnex(testEnv);
const rateLimiter = new InMemoryRateLimiter();
const app = createApp({ db, otpProvider: new DevOtpProvider(testEnv), rateLimiter, env: testEnv });

let server: http.Server;
let baseUrl = '';

async function api(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* raw */ }
  return { status: res.status, headers: res.headers, json, text };
}

test.before(async () => {
  await seedAll(db, testEnv);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db.destroy();
});

test('CR2-P3: sharp EXIF strip + 1000px/300px WebP + immutable headers + photo moderation precedence', async () => {
  const shopSession = await loginSeededUser(baseUrl, db, '+919000000031', 'shopkeeper');
  const adminSession = await loginSeededUser(baseUrl, db, '+919000000001', 'admin');
  const shopToken = shopSession.accessToken;
  const adminToken = adminSession.accessToken;

  const meRes = await api('/api/shop/me', { headers: { Authorization: `Bearer ${shopToken}` } });
  const shopId = assertUuid36(meRes.json.data.shop.id, 'shopId');

  const invRes = await api('/api/shop/inventory', { headers: { Authorization: `Bearer ${shopToken}` } });
  assert.equal(invRes.status, 200);
  const item = invRes.json.data.items[0];
  assert.ok(item?.id, 'Need seeded inventory item');

  // Ensure clean baseline photo state on both shop_inventory & global_catalog
  await db('shop_inventory').where({ id: item.id }).update({
    img_key: null,
    img_thumb: null,
    img_status: 'none',
    img_reject_rsn: null,
  });
  await db('global_catalog').where({ id: item.catItemId }).update({
    img_key: null,
    img_thumb: null,
    img_status: 'none',
    img_by_shop: null,
    img_reject_rsn: null,
  });

  // Corrupt / non-image rejected
  const badRes = await api(`/api/shop/inventory/${item.id}/photo`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${shopToken}` },
    body: JSON.stringify({ fileBase64: Buffer.from('%PDF-1.4\nhello').toString('base64') }),
  });
  assert.equal(badRes.status, 400);

  // Create 1600x1200 JPEG with embedded EXIF metadata
  const jpegWithExif = await sharp({
    create: { width: 1600, height: 1200, channels: 3, background: { r: 24, g: 120, b: 64 } },
  })
    .withMetadata({ exif: { IFD0: { Copyright: 'SecretEXIFOwnerTag' } } })
    .jpeg({ quality: 85 })
    .toBuffer();

  const uploadRes = await api(`/api/shop/inventory/${item.id}/photo`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${shopToken}` },
    body: JSON.stringify({ fileBase64: `data:image/jpeg;base64,${jpegWithExif.toString('base64')}` }),
  });
  assert.equal(uploadRes.status, 201);
  assert.equal(uploadRes.json.data.imgStatus, 'pending');
  const previewUrl: string = uploadRes.json.data.previewUrl;
  const thumbUrl: string = uploadRes.json.data.thumbUrl;

  // Verify served WebP headers, dimensions, and stripped EXIF
  const mediaRes = await fetch(`${baseUrl}${previewUrl}`);
  assert.equal(mediaRes.status, 200);
  assert.equal(mediaRes.headers.get('content-type'), 'image/webp');
  assert.equal(mediaRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(mediaRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const mainBytes = Buffer.from(await mediaRes.arrayBuffer());
  const mainMeta = await sharp(mainBytes).metadata();
  assert.equal(mainMeta.format, 'webp');
  assert.equal(mainMeta.width, 1000);
  assert.equal(mainMeta.exif, undefined, 'EXIF metadata must be stripped');

  const thumbRes = await fetch(`${baseUrl}${thumbUrl}`);
  const thumbMeta = await sharp(Buffer.from(await thumbRes.arrayBuffer())).metadata();
  assert.equal(thumbMeta.format, 'webp');
  assert.equal(thumbMeta.width, 300);
  assert.equal(thumbMeta.height, 300);

  // Pending photo must NOT appear in public retail inventory yet
  const pubBefore = await api(`/api/public/shops/${shopId}/inventory`);
  const pubItemBefore = pubBefore.json.data.items.find((x: any) => x.id === item.id);
  assert.equal(pubItemBefore.imageUrl, null);

  // Admin moderation queue lists it
  const queueRes = await api('/api/admin/photo-moderation?status=pending', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(queueRes.status, 200);
  assert.ok(queueRes.json.data.items.some((x: any) => x.id === item.id));

  // Approve (shop only first)
  const appShop = await api(`/api/admin/photo-moderation/inventory/${item.id}/approve`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ promoteToCatalog: false }),
  });
  assert.equal(appShop.status, 200);

  const pubAfter = await api(`/api/public/shops/${shopId}/inventory`);
  const pubItemAfter = pubAfter.json.data.items.find((x: any) => x.id === item.id);
  assert.equal(pubItemAfter.imageUrl, previewUrl);
  assert.equal(pubItemAfter.photoSource, 'shop');

  // Approve + promote to catalog
  const appCat = await api(`/api/admin/photo-moderation/inventory/${item.id}/approve`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ promoteToCatalog: true }),
  });
  assert.equal(appCat.status, 200);
  assert.equal(appCat.json.data.promotedToCatalog, true);
});
