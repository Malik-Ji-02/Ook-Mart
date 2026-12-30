import { test, expect } from '@playwright/test';
import { uuidV5 } from '../../scripts/seed/prng';
import { deriveSeedPassword } from '../../server/services/passwordService';
import { auditCurrentPage } from './auditRules';
import { installDeterministicHarness } from '../smoke/networkStubs';

const secret = process.env.SEED_PASSWORD_SECRET || 'test-seed-password-secret-at-least-32-chars';
for (const width of [1280, 1024, 390]) {
  test('banner admin controls at ' + width, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await installDeterministicHarness(page, page.context());
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/admin/');
    await page.locator('#admin-phone-input').fill('+919000000001');
    await page.locator('#admin-password-input').fill(deriveSeedPassword(uuidV5('app_user:admin-1'), secret));
    await page.getByTestId('admin-login-submit').click();
    await page.getByTestId('admin-nav-banners').click();
    await expect(page.getByRole('button', { name: 'Add banner' })).toBeVisible();
    expect(await auditCurrentPage(page, 'banner admin', errors)).toEqual([]);
    await page.getByRole('button', { name: 'Add banner' }).click();
    await expect(page.getByRole('dialog', { name: 'Add banner' })).toBeVisible();
    expect(await auditCurrentPage(page, 'banner form', errors, '.ui-modal-panel')).toEqual([]);
  });
}

for (const locale of ['en', 'hi'] as const) {
  for (const live of [false, true]) {
    test('customer banner ' + locale + ' ' + (live ? 'live' : 'fallback'), async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setViewportSize({ width: 360, height: 740 });
      await page.addInitScript(loc => localStorage.setItem('ookmart_locale', loc), locale);
      await installDeterministicHarness(page, page.context());
      await page.route('**/api/public/banners', route => route.fulfill({ json: { success: true, data: {
        intervalSeconds: 5, maxActive: 8, videoMaxSeconds: 15,
        items: live ? [{ id: 'audit-marker', kind: 'image', mediaUrl: '/media/banners/audit-marker',
          smallUrl: null, posterUrl: null, altText: 'Banner audit marker', clickKind: 'none', clickTarget: null, durationMs: null }] : [],
      } } }));
      await page.route('**/media/banners/audit-marker', route => route.fulfill({ contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600"><rect width="1200" height="600" fill="#316345"/></svg>' }));
      const login = await page.request.post('/api/auth/login', { data: {
        phone: '+919000000011', password: deriveSeedPassword(uuidV5('app_user:customer-1'), secret),
      } });
      expect(login.ok()).toBeTruthy();
      await page.goto('/#/landing');
      await page.evaluate(() => { localStorage.setItem('ook_has_session', '1'); history.replaceState(null, '', '/#/customer/discover'); });
      await page.reload();
      const selector = live ? '.home-banner' : '.hero';
      await expect(page.locator(selector).first()).toBeVisible();
      expect(await auditCurrentPage(page, 'customer banner', errors, selector)).toEqual([]);
    });
  }
}
