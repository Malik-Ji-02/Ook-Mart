import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { uuidV5 } from '../../scripts/seed/prng';
import { deriveSeedPassword } from '../../server/services/passwordService';

test('banner carousel, external confirmation and default hero', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const secret = process.env.SEED_PASSWORD_SECRET;
  if (!secret) throw new Error('SEED_PASSWORD_SECRET is required for smoke login');
  const login = await page.request.post('/api/auth/login', { data: {
    phone: '+919000000011', password: deriveSeedPassword(uuidV5('app_user:customer-1'), secret),
  } });
  expect(login.ok()).toBeTruthy();
  const image = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600">' +
    '<rect width="1200" height="600" fill="#316345"/><circle cx="1000" cy="300" r="210" fill="#73975c"/>' +
    '<text x="80" y="300" font-size="68" font-family="sans-serif" fill="white">Banner test artwork</text></svg>';
  let live = false;
  const items = [
    { id: 'marker-one', kind: 'image', mediaUrl: '/media/banners/marker-one', smallUrl: null, posterUrl: null,
      altText: 'First banner marker', clickKind: 'external', clickTarget: 'https://example.com/', durationMs: null },
    { id: 'marker-two', kind: 'image', mediaUrl: '/media/banners/marker-two', smallUrl: null, posterUrl: null,
      altText: 'Second banner marker', clickKind: 'none', clickTarget: null, durationMs: null },
  ];
  await page.route('**/api/public/banners', route => route.fulfill({ json: { success: true, data: {
    items: live ? items : [], intervalSeconds: 5, maxActive: 8, videoMaxSeconds: 15,
  } } }));
  await page.route('**/media/banners/marker-*', route => route.fulfill({ contentType: 'image/svg+xml', body: image }));
  await page.route('**/api/public/banners/*/*', route => route.fulfill({ json: { success: true, data: {} } }));
  await page.goto('/#/landing');
  await page.evaluate(() => { localStorage.setItem('ook_has_session', '1'); history.replaceState(null, '', '/#/customer/discover'); });
  await page.reload();
  const hero = page.locator('.hero').first();
  await expect(hero).toBeVisible();
  const dir = 'docs/screens/bn1-b4';
  fs.mkdirSync(dir, { recursive: true });
  const screenshotOptions = { animations: 'disabled' as const, style: '.mobile-bottom-nav, .mobile-header, .toast, .assistant-fab { visibility: hidden !important; }' };
  await page.evaluate(() => window.scrollTo(0, 0));
  const before = await hero.screenshot({ ...screenshotOptions, path: dir + '/fallback-before.png' });
  live = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const carousel = page.getByRole('region', { name: 'Featured advertisements' });
  await expect(carousel).toBeVisible();
  await expect(page.getByAltText('First banner marker')).toBeVisible();
  await carousel.screenshot({ ...screenshotOptions, path: dir + '/customer-carousel.png' });
  await carousel.getByRole('button', { name: 'Learn more' }).click();
  await expect(page.getByRole('dialog', { name: 'You are leaving Ook Mart' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await carousel.getByRole('button', { name: 'Next banner' }).click();
  await expect(page.getByAltText('Second banner marker')).toBeVisible();
  await carousel.getByRole('button', { name: 'Next banner' }).click();
  await expect(page.getByAltText('First banner marker')).toBeVisible();
  live = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(hero).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  const after = await hero.screenshot({ ...screenshotOptions, path: dir + '/fallback-after.png' });
  expect(after.equals(before)).toBeTruthy();
});

test('admin banner management form', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const secret = process.env.SEED_PASSWORD_SECRET;
  if (!secret) throw new Error('SEED_PASSWORD_SECRET is required');
  await page.goto('/admin/');
  await page.locator('#admin-phone-input').fill('+919000000001');
  await page.locator('#admin-password-input').fill(deriveSeedPassword(uuidV5('app_user:admin-1'), secret));
  await page.getByTestId('admin-login-submit').click();
  await page.getByTestId('admin-nav-banners').click();
  await expect(page.getByText('No banners yet. Customers see the default Ook Mart banner.')).toBeVisible();
  await page.screenshot({ path: 'docs/screens/bn1-b4/admin-banners.png', animations: 'disabled' });
  await page.getByRole('button', { name: 'Add banner' }).click();
  await expect(page.getByRole('dialog', { name: 'Add banner' })).toBeVisible();
  await page.screenshot({ path: 'docs/screens/bn1-b4/admin-add.png', animations: 'disabled' });
  await page.getByRole('button', { name: 'Cancel' }).click();
});

test('admin can type and upload a banner without losing focus', async ({ page }) => {
  const secret = process.env.SEED_PASSWORD_SECRET;
  if (!secret) throw new Error('SEED_PASSWORD_SECRET is required');
  await page.goto('/admin/');
  await page.locator('#admin-phone-input').fill('+919000000001');
  await page.locator('#admin-password-input').fill(deriveSeedPassword(uuidV5('app_user:admin-1'), secret));
  await page.getByTestId('admin-login-submit').click();
  await page.getByTestId('admin-nav-banners').click();
  await page.getByRole('button', { name: 'Add banner' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add banner' });
  const title = dialog.getByLabel('Internal title');
  await title.click();
  await title.pressSequentially('Neighbourhood offer', { delay: 25 });
  await expect(title).toBeFocused();
  await expect(title).toHaveValue('Neighbourhood offer');
  const alt = dialog.getByLabel('Alt text');
  await alt.click();
  await alt.pressSequentially('Fresh produce offer', { delay: 25 });
  await expect(alt).toBeFocused();
  await expect(alt).toHaveValue('Fresh produce offer');
  const { default: sharp } = await import('sharp');
  const buffer = await sharp({ create: { width: 1200, height: 600, channels: 3, background: '#316345' } }).png().toBuffer();
  await dialog.getByLabel('Upload media').setInputFiles({ name: 'offer.png', mimeType: 'image/png', buffer });
  const responsePromise = page.waitForResponse(r => r.url().endsWith('/api/admin/banners') && r.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Save' }).click();
  const response = await responsePromise;
  expect(response.status(), await response.text()).toBe(201);
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Neighbourhood offer · Image')).toBeVisible();
  await expect(page.getByAltText('Fresh produce offer')).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit banner' });
  const notes = edit.getByLabel('Notes');
  await notes.click();
  await notes.pressSequentially('Updated notes', { delay: 25 });
  await expect(notes).toBeFocused();
  await expect(notes).toHaveValue('Updated notes');
  await page.keyboard.press('Escape');
  const discard = page.getByRole('dialog', { name: 'Discard unsaved changes?' });
  await expect(discard).toBeVisible();
  await discard.getByRole('button', { name: 'Keep editing' }).click();
  await expect(edit).toBeVisible();
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
});
