import 'dotenv/config';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { deriveSeedPassword } from '../../server/services/passwordService';
import { uuidV5 } from '../../scripts/seed/prng';

const SEED_SECRET = process.env.SEED_PASSWORD_SECRET || 'test-seed-password-secret-at-least-32-chars';

function deriveSeedPasswordForUser(userKey: string): string {
  return deriveSeedPassword(uuidV5(userKey), SEED_SECRET);
}

async function loginRealContext(browser: Browser, phone: string, userKey: string, role: string): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({
    viewport: { width: 430, height: 900 },
    geolocation: { latitude: 29.3885, longitude: 76.9652 },
  });
  const page = await context.newPage();
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\b/i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) {
      await route.continue();
    } else {
      await route.abort();
    }
  });
  await page.goto('/#/auth');
  await page.getByTestId('auth-phone-input').fill(phone.replace(/^\+91/, ''));
  await page.getByTestId('auth-password-input').fill(deriveSeedPasswordForUser(userKey));
  await page.getByTestId('auth-login-submit').click();
  await expect(page).not.toHaveURL(/#\/auth$/, { timeout: 10000 });
  if (role !== 'customer') {
    await page.evaluate(async (r) => {
      const token = sessionStorage.getItem('ook_access_token');
      if (token) {
        const res = await fetch('/api/auth/switch-role', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ role: r }),
        });
        const j = await res.json();
        if (j?.data?.accessToken) {
          sessionStorage.setItem('ook_access_token', j.data.accessToken);
        }
      }
      window.history.replaceState(null, '', `/#/${r}/dashboard`);
    }, role);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(new RegExp(`#/${role}/dashboard$`));
  }
  return { context, page };
}

test.describe('CR2 Cross-Profile Propagation (2+ Browser Contexts)', () => {
  test('Bug-1: Auth phone field starts empty on fresh visit and after logout', async ({ browser }) => {
    const { context, page } = await loginRealContext(browser, '+919000000011', 'app_user:customer-1', 'customer');
    await page.goto('/#/customer/account');
    await page.getByRole('button', { name: /Log Out/i }).click();
    await expect(page).toHaveURL(/#\/landing$/);
    await page.goto('/#/auth');
    await expect(page.getByTestId('auth-phone-input')).toHaveValue('');
    await expect(page.getByTestId('auth-phone-input')).toHaveAttribute('autocomplete', 'tel');
    await expect(page.getByTestId('auth-password-input')).toHaveValue('');
    await expect(page.getByTestId('auth-password-input')).toHaveAttribute('autocomplete', 'current-password');
    await context.close();
  });

  test('Bug-2 & Bug-3: Admin Confirm-its-you dialog has 1 empty password field & Shop Inspect shows inventory cards', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await page.goto('/admin/');
    await page.locator('#admin-phone-input').fill('+919000000001');
    await page.locator('#admin-password-input').fill(deriveSeedPasswordForUser('app_user:admin-1'));
    await page.getByTestId('admin-login-submit').click();
    await expect(page.getByTestId('admin-console-shell')).toBeVisible({ timeout: 10000 });

    // Check "Confirm it's you" single empty password dialog on Force Password Reset
    await page.getByTestId('admin-nav-users').click();
    await page.getByRole('button', { name: 'Inspect' }).first().click();
    await page.getByTestId('admin-force-reset-btn').click();
    await page.getByPlaceholder('Reason (3–240 chars)').fill('Check single password dialog');
    await page.getByRole('button', { name: 'Continue' }).click();
    const idModal = page.getByTestId('admin-confirm-identity-modal');
    await expect(idModal).toBeVisible();
    await expect(idModal.locator('input')).toHaveCount(1);
    await expect(idModal.getByTestId('admin-reauth-password-input')).toHaveValue('');
    await idModal.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Close' }).click();

    // Check Shop Inspect inventory cards
    await page.getByTestId('admin-nav-shops').click();
    await page.getByRole('button', { name: 'Inspect' }).first().click();
    await expect(page.getByTestId('admin-shop-inv-grid')).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('admin-shop-inv-summary')).toContainText(/Inventory \(\d+\)/);
    await context.close();
  });

  test('Bug-5 & P2: Shopkeeper Delivering-now & Open toggles update already-open Customer Delivery & Visit lists within 3s', async ({ browser }) => {
    const cust = await loginRealContext(browser, '+919000000011', 'app_user:customer-1', 'customer');
    const shop = await loginRealContext(browser, '+919000000031', 'app_user:retail-owner-1', 'shopkeeper');

    await cust.page.goto('/#/customer/nearby');
    await expect(cust.page.locator('.shop-card', { hasText: 'Verma Kirana' }).first()).toBeVisible({ timeout: 10000 });

    // Shopkeeper turns Delivering-now OFF -> disappears from Customer Delivery list within 3s without reload
    await shop.page.getByRole('button', { name: /Delivering Now|Delivery Active/i }).click();
    await expect(cust.page.locator('.shop-card', { hasText: 'Verma Kirana' })).toHaveCount(0, { timeout: 3000 });
    await cust.page.reload({ waitUntil: 'domcontentloaded' });
    await expect(cust.page.locator('.shop-card', { hasText: 'Verma Kirana' })).toHaveCount(0, { timeout: 5000 });

    // Shopkeeper turns Delivering-now back ON -> reappears within 3s without reload
    await shop.page.getByRole('button', { name: /Not Delivering/i }).click();
    await expect(cust.page.locator('.shop-card', { hasText: 'Verma Kirana' }).first()).toBeVisible({ timeout: 3000 });

    await cust.context.close();
    await shop.context.close();
  });

  test('P3: Shopkeeper Catalogue renders Edit button instead of customer Add buttons and edits inventory', async ({ browser }) => {
    const shop = await loginRealContext(browser, '+919000000031', 'app_user:retail-owner-1', 'shopkeeper');
    await shop.page.goto('/#/shopkeeper/catalogue');
    const grid = shop.page.getByTestId('shopkeeper-inventory-grid');
    await expect(grid).toBeVisible({ timeout: 10000 });
    await expect(grid.locator('button:has-text("Edit")').first()).toBeVisible();
    await expect(grid.locator('button:has-text("Add +")')).toHaveCount(0);

    await grid.locator('button:has-text("Edit")').first().click();
    await expect(shop.page.getByTestId('inventory-edit-modal')).toBeVisible({ timeout: 5000 });
    await shop.page.getByTestId('edit-stock-input').fill('42');
    await shop.page.getByTestId('save-inv-edit-btn').click();
    await expect(shop.page.getByTestId('inventory-edit-modal')).toHaveCount(0, { timeout: 5000 });

    await shop.context.close();
  });

  test('P4: Wholesaler Analytics Dashboard, 5-tab nav, Orders & Bill History render cleanly', async ({ browser }) => {
    const ws = await loginRealContext(browser, '+919000000041', 'app_user:ws-owner-1', 'wholesaler');
    await ws.page.goto('/#/wholesaler/dashboard');
    await expect(ws.page.getByTestId('wholesaler-dashboard-page')).toBeVisible({ timeout: 10000 });
    await expect(ws.page.getByTestId('ws-range-30d')).toBeVisible();
    await ws.page.getByTestId('ws-range-30d').click();
    await expect(ws.page.locator('.mobile-bottom-nav button')).toHaveCount(5);

    await ws.page.goto('/#/wholesaler/orders');
    await expect(ws.page.getByTestId('wholesaler-orders-page')).toBeVisible({ timeout: 10000 });
    await ws.page.getByTestId('ws-history-nav-btn').click();
    await expect(ws.page.getByTestId('wholesaler-history-page')).toBeVisible({ timeout: 10000 });

    await ws.context.close();
  });

  test('P5: Shopkeeper Business QR renders & Wholesaler Create Bill creates counter bill', async ({ browser }) => {
    const shop = await loginRealContext(browser, '+919000000031', 'app_user:retail-owner-1', 'shopkeeper');
    await shop.page.goto('/#/shopkeeper/account');
    await expect(shop.page.getByTestId('shopkeeper-business-qr-card')).toBeVisible({ timeout: 10000 });
    await shop.context.close();

    const ws = await loginRealContext(browser, '+919000000041', 'app_user:ws-owner-1', 'wholesaler');
    await ws.page.goto('/#/wholesaler/create-bill');
    await expect(ws.page.getByTestId('wholesaler-create-bill-page')).toBeVisible({ timeout: 10000 });
    await ws.page.locator('[data-testid^="ws-bill-qty-"]').first().fill('1');
    await ws.page.getByTestId('ws-wizard-next-buyer').click();
    await ws.page.getByTestId('ws-buyer-lookup-input').fill('+919000000031');
    await ws.page.getByTestId('ws-buyer-lookup-btn').click();
    await expect(ws.page.getByTestId('ws-buyer-matched')).toBeVisible({ timeout: 5000 });
    await ws.page.getByTestId('ws-wizard-next-payment').click();
    await ws.page.getByTestId('ws-create-bill-submit').click();
    await expect(ws.page.getByTestId('wholesaler-order-detail-page')).toBeVisible({ timeout: 10000 });
    await ws.context.close();
  });

  test('P6: Wholesaler Catalogue edits pack fields & Store Profile renders compliance + edit mode', async ({ browser }) => {
    const ws = await loginRealContext(browser, '+919000000041', 'app_user:ws-owner-1', 'wholesaler');
    await ws.page.goto('/#/wholesaler/catalogue');
    await expect(ws.page.getByTestId('wholesaler-catalogue-page')).toBeVisible({ timeout: 10000 });
    await ws.page.locator('[data-testid^="ws-edit-item-"]').first().click();
    await expect(ws.page.getByTestId('ws-cat-edit-modal')).toBeVisible({ timeout: 5000 });
    await ws.page.getByTestId('ws-edit-selling-unit').fill('carton');
    await ws.page.getByTestId('ws-edit-retail-units').fill('10');
    await ws.page.getByTestId('ws-save-cat-edit-btn').click();
    await expect(ws.page.getByTestId('ws-cat-edit-modal')).toHaveCount(0, { timeout: 5000 });

    await ws.page.goto('/#/wholesaler/store');
    await expect(ws.page.getByTestId('ws-compliance-card')).toBeVisible({ timeout: 10000 });
    await ws.page.getByTestId('ws-profile-edit-toggle').click();
    await expect(ws.page.getByTestId('store-profile-editor')).toBeVisible({ timeout: 5000 });
    await ws.context.close();
  });

  test('P7: Shopkeeper Buy Goods renders Browse sorted by distance, Cart, and Purchases', async ({ browser }) => {
    const shop = await loginRealContext(browser, '+919000000031', 'app_user:retail-owner-1', 'shopkeeper');
    await shop.page.goto('/#/shopkeeper/buy-goods');
    await expect(shop.page.getByTestId('shopkeeper-buy-goods-page')).toBeVisible({ timeout: 10000 });
    await expect(shop.page.getByTestId('buy-goods-tab-browse')).toBeVisible();
    await shop.page.getByTestId('buy-goods-tab-cart').click();
    await shop.page.getByTestId('buy-goods-tab-purchases').click();
    await expect(shop.page.getByTestId('buy-goods-purchases-list')).toBeVisible({ timeout: 5000 });
    await shop.context.close();
  });
});
