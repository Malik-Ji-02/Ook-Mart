import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import { uuidV5 } from '../../scripts/seed/prng';
import { deriveSeedPassword } from '../../server/services/passwordService';

test('admin banner changes reach an open customer home', async ({ browser, request }) => {
  const secret = process.env.SEED_PASSWORD_SECRET;
  if (!secret) throw new Error('SEED_PASSWORD_SECRET is required');
  const login = async (phone: string, key: string) => {
    const res = await request.post('/api/auth/login', { data: { phone, password: deriveSeedPassword(uuidV5(key), secret) } });
    expect(res.ok()).toBeTruthy();
    const token = (await res.json()).data.accessToken as string;
    const switched = await request.post('/api/auth/switch-role', {
      headers: { Authorization: 'Bearer ' + token }, data: { role: 'admin' },
    });
    expect(switched.ok()).toBeTruthy();
    return (await switched.json()).data.accessToken as string;
  };
  const admin = await login('+919000000001', 'app_user:admin-1');
  const customer = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await customer.newPage();
  const loginRes = await customer.request.post('/api/auth/login', { data: {
    phone: '+919000000011', password: deriveSeedPassword(uuidV5('app_user:customer-1'), secret),
  } });
  expect(loginRes.ok()).toBeTruthy();
  await page.goto('/#/landing');
  await page.evaluate(() => { localStorage.setItem('ook_has_session', '1'); history.replaceState(null, '', '/#/customer/discover'); });
  const stream = page.waitForResponse(r => r.url().includes('/api/events/stream') && r.status() === 200);
  await page.reload();
  await stream;
  const headers = { Authorization: 'Bearer ' + admin };
  const fields = { titleInternal: 'Propagation marker', altText: 'Banner marker A', clickKind: 'none', clickTarget: '',
    isActive: true, sortOrder: 0, startUtc: null, endUtc: null };
  const png = await sharp({ create: { width: 1200, height: 600, channels: 3, background: 'green' } }).png().toBuffer();
  let id: string | undefined;
  try {
    const created = await request.post('/api/admin/banners', { headers, multipart: {
      details: JSON.stringify(fields), media: { name: 'marker.png', mimeType: 'image/png', buffer: png },
    } });
    expect(created.status()).toBe(201);
    id = (await created.json()).data.id;
    const listing = await request.get('/api/admin/banners', { headers });
    const mediaSrc = (await listing.json()).data.items.find((b: { id: string }) => b.id === id).mediaUrl;
    const response = await page.request.get(mediaSrc!);
    expect(response.status(), response.status() !== 200 ? await response.text() : 'Banner media is available').toBe(200);
    await expect(page.getByAltText('Banner marker A')).toBeVisible({ timeout: 3000 });
    await expect.poll(() => page.getByAltText('Banner marker A').evaluate((img: HTMLImageElement) => img.naturalWidth),
      { timeout: 3000 }).toBeGreaterThan(0);
    const edited = await request.patch('/api/admin/banners/' + id, { headers, data: { ...fields, altText: 'Banner marker B' } });
    expect(edited.ok()).toBeTruthy();
    await expect(page.getByAltText('Banner marker B')).toBeVisible({ timeout: 3000 });
    const off = await request.patch('/api/admin/banners/' + id, { headers, data: { ...fields, isActive: false } });
    expect(off.ok()).toBeTruthy();
    await expect(page.locator('.hero').first()).toBeVisible({ timeout: 3000 });
    await page.reload();
    await expect(page.locator('.hero').first()).toBeVisible();
  } finally {
    const reauth = await request.post('/api/auth/reauth', { headers, data: {
      password: deriveSeedPassword(uuidV5('app_user:admin-1'), secret),
    } });
    if (id && reauth.ok()) await request.delete('/api/admin/banners/' + id + '?permanent=true', { headers });
    await customer.close();
  }
});
