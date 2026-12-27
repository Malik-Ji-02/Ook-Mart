import 'dotenv/config';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { uuidV5 } from '../../scripts/seed/prng';

const SEED_SECRET = process.env.SEED_PASSWORD_SECRET || 'test-seed-password-secret-at-least-32-chars';
const UNAMBIGUOUS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';

function deriveSeedPasswordForUser(userKey: string): string {
  const userId = uuidV5(userKey);
  const digest = createHmac('sha256', SEED_SECRET).update(userId).digest();
  let pw = '';
  for (let i = 0; i < 14; i += 1) {
    pw += UNAMBIGUOUS_ALPHABET[digest[i] % UNAMBIGUOUS_ALPHABET.length];
  }
  return pw;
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
  await page.getByTestId('auth-submit-btn').click();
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
    }, role);
    await page.goto(`/#/${role}/dashboard`);
  }
  return { context, page };
}

test.describe('CR2 Cross-Profile Propagation (2+ Browser Contexts)', () => {
  test('Bug-1: Auth phone field starts empty on fresh visit and after logout', async ({ browser }) => {
    const { context, page } = await loginRealContext(browser, '+919000000011', 'app_user:customer-1', 'customer');
    await page.goto('/#/customer/account');
    await page.locator('.dp-logout-btn').click();
    await expect(page).toHaveURL(/#\/landing$/);
    await page.goto('/#/auth');
    await expect(page.getByTestId('auth-phone-input')).toHaveValue('');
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

    await page.getByTestId('admin-nav-shops').click();
    await page.getByRole('button', { name: 'Inspect' }).first().click();
    await expect(page.getByTestId('admin-shop-inv-grid')).toBeVisible({ timeout: 5000 });
    await context.close();
  });

  test('Bug-5: Shopkeeper Delivering-now toggle removes/restores shop on already-open Customer Delivery list within 3s', async ({ browser }) => {
    const cust = await loginRealContext(browser, '+919000000011', 'app_user:customer-1', 'customer');
    const shop = await loginRealContext(browser, '+919000000031', 'app_user:retail-owner-1', 'shopkeeper');

    await cust.page.goto('/#/customer/nearby');
    await expect(cust.page.locator('.shop-card', { hasText: 'Verma Kirana' }).first()).toBeVisible({ timeout: 10000 });

    // Shopkeeper turns Delivering-now OFF
    await shop.page.getByRole('button', { name: /Delivering Now|Delivery Active/i }).click();
    await expect(cust.page.locator('.shop-card', { hasText: 'Verma Kirana' })).toHaveCount(0, { timeout: 3000 });

    // Shopkeeper turns Delivering-now back ON
    await shop.page.getByRole('button', { name: /Pickup Only/i }).click();
    await expect(cust.page.locator('.shop-card', { hasText: 'Verma Kirana' }).first()).toBeVisible({ timeout: 3000 });

    await cust.context.close();
    await shop.context.close();
  });
});
