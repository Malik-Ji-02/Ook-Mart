import { test, expect } from '@playwright/test';
import sharp from 'sharp';
import { uuidV5 } from '../../scripts/seed/prng';
import { deriveSeedPassword } from '../../server/services/passwordService';

test('admin manages cities and customers receive only matching banners', async ({ page, request }) => {
  const secret = process.env.SEED_PASSWORD_SECRET!;
  const login = async (phone: string, key: string) => {
    const response = await request.post('/api/auth/login', { data: {
      phone, password: deriveSeedPassword(uuidV5('app_user:' + key), secret),
    } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).data;
  };
  const admin = await login('+919000000001', 'admin-1');
  const customer = await login('+919000000011', 'customer-1');
  const switched = await request.post('/api/auth/switch-role', {
    headers: { Authorization: 'Bearer ' + admin.accessToken }, data: { role: 'admin' },
  });
  expect(switched.ok()).toBeTruthy();
  const ah = { Authorization: 'Bearer ' + (await switched.json()).data.accessToken };
  const ch = { Authorization: 'Bearer ' + customer.accessToken };
  const cities = (await (await request.get('/api/cities')).json()).data;
  const original = customer.user.cityCode;
  const city = { code: 'test_city', name: 'Test City', state: 'Haryana', lat: 28.6, lng: 77.2, radiusKm: 10, active: true };
  await page.goto('/admin/');
  await page.locator('#admin-phone-input').fill('+919000000001');
  await page.locator('#admin-password-input').fill(deriveSeedPassword(uuidV5('app_user:admin-1'), secret));
  await page.getByTestId('admin-login-submit').click();
  await page.getByTestId('admin-nav-cities').click();
  await page.getByLabel('City code').fill(city.code);
  await page.getByLabel('City name').fill(city.name);
  await page.getByLabel('State').fill(city.state);
  await page.getByLabel('Centre latitude').fill(String(city.lat));
  await page.getByLabel('Centre longitude').fill(String(city.lng));
  await page.getByLabel('Service radius (km)').fill(String(city.radiusKm));
  await page.getByRole('button', { name: 'Save city' }).click();
  await expect(page.getByText('Test City, Haryana')).toBeVisible();
  const resolved = await request.post('/api/cities/resolve', { data: { lat: city.lat, lng: city.lng } });
  expect((await resolved.json()).data.code).toBe(city.code);
  expect((await request.post('/api/cities/resolve', { data: { lat: 0, lng: 0 } })).status()).toBe(403);
  const png = await sharp({ create: { width: 1200, height: 600, channels: 3, background: 'green' } }).png().toBuffer();
  const upload = await request.post('/api/admin/banners', { headers: ah, multipart: {
    details: JSON.stringify({ cityCode: city.code, titleInternal: 'City offer', altText: 'City offer',
      clickKind: 'none', isActive: true, sortOrder: 0 }),
    media: { name: 'offer.png', mimeType: 'image/png', buffer: png },
  } });
  expect(upload.status(), await upload.text()).toBe(201);
  const bannerId = (await upload.json()).data.id;
  const list = async () => (await (await request.get('/api/public/banners', { headers: ch })).json()).data.items;
  expect((await list()).some((b: { id: string }) => b.id === bannerId)).toBeFalsy();
  const location = await request.put('/api/location', { headers: ch, data: { code: city.code, source: 'gps', lat: city.lat, lng: city.lng } });
  expect(location.ok()).toBeTruthy();
  expect((await list()).some((b: { id: string }) => b.id === bannerId)).toBeTruthy();
  expect((await request.put('/api/admin/cities/' + city.code, { headers: ah, data: { ...city, active: false } })).ok()).toBeTruthy();
  expect((await request.get('/api/public/banners', { headers: ch })).status()).toBe(403);
  const blocked = await request.post('/api/auth/login', { data: { phone: '+919000000011',
    password: deriveSeedPassword(uuidV5('app_user:customer-1'), secret) } });
  expect(blocked.status()).toBe(403);
  expect((await request.put('/api/location', { headers: ch, data: { code: original || cities[0].code, source: 'manual' } })).ok()).toBeTruthy();
});
