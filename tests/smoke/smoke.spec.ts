import fs from 'fs';
import path from 'path';
import { expect, test, type Page } from '@playwright/test';
import { installDeterministicHarness, printInterceptedUrls, waitForStableUi } from './networkStubs';

async function attachErrorListeners(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  return { pageErrors, consoleErrors };
}

async function assertCleanErrors(pageErrors: string[], consoleErrors: string[]) {
  expect(pageErrors, `Uncaught page errors: ${pageErrors.join('\n')}`).toEqual([]);
  expect(consoleErrors, `Console errors: ${consoleErrors.join('\n')}`).toEqual([]);
}

async function snap(page: Page, name: string) {
  await waitForStableUi(page);
  if (!name.includes('modal')) {
    await page.evaluate(async () => {
      window.scrollTo(0, 0);
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
  }
  const dumpDir = process.env.PW_DUMP_DIR;
  if (dumpDir) {
    fs.mkdirSync(dumpDir, { recursive: true });
    await page.screenshot({
      path: path.join(dumpDir, `${name}-darwin.png`),
      fullPage: false,
      animations: 'disabled',
    });
  }
  if (process.env.PW_SKIP_SCREENSHOT_ASSERT === '1') {
    return;
  }
  // Zero masks: all external media, tiles, QR tokens, clock & location are deterministic
  await expect(page).toHaveScreenshot(`${name}.png`, {
    fullPage: false,
    ...(process.env.PW_ZERO_TOLERANCE === '1' ? { maxDiffPixels: 0, maxDiffPixelRatio: 0 } : {}),
  });
}

async function closeTopModal(page: Page) {
  await page.locator('.modal .close').last().click();
}

async function switchRoleViaAccount(page: Page, roleLabel: 'Customer' | 'Shopkeeper' | 'Delivery Guy' | 'Wholesale Shopkeeper') {
  // Open Switch account modal from current role's landing chip or profile/header modal
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /A little more local/i })).toBeVisible();
  const roleChipMap = {
    Customer: '🛒 Customer',
    Shopkeeper: '🏪 Shopkeeper',
    'Delivery Guy': '🛵 Delivery Guy',
    'Wholesale Shopkeeper': '📦 Wholesale Shop',
  } as const;
  await page.locator('.landing-role-chips button', { hasText: roleChipMap[roleLabel].split(' ')[1] }).click();
}

test.describe('Ook Mart UI Smoke & Visual Baseline', () => {
  let interceptedUrls = new Set<string>();

  test.beforeEach(async ({ page, context }) => {
    interceptedUrls = await installDeterministicHarness(page, context);
  });

  test.afterEach(async ({}, testInfo) => {
    printInterceptedUrls(testInfo.title, interceptedUrls);
  });

  test('Isolated fixture database exposes exact shop and product counts', async ({ request }) => {
    const shopsRes = await request.get('/api/shops?lat=29.3885&lng=76.9652');
    expect(shopsRes.ok()).toBe(true);
    const shopsJson = await shopsRes.json();
    expect(shopsJson.shops).toHaveLength(5);

    const productsRes = await request.get('/api/products');
    expect(productsRes.ok()).toBe(true);
    const productsJson = await productsRes.json();
    expect(productsJson.products).toHaveLength(15);
  });

  test('Landing & Auth pages and shared modals', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /A little more local/i })).toBeVisible();
    await snap(page, '00-landing');

    await page.getByRole('button', { name: /Log In to Ook Mart/i }).click();
    await expect(page.getByRole('button', { name: /Log In as customer/i })).toBeVisible();
    await snap(page, '01-auth-login');

    await page.getByRole('button', { name: /Sign Up/i }).click();
    await expect(page.getByRole('button', { name: /Create customer Account/i })).toBeVisible();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Customer role: all navigation items, profile tabs, and reachable modals', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await expect(page.getByRole('heading', { name: /Good morning, Ananya/i })).toBeVisible();
    await snap(page, '10-customer-home');

    // Modals reachable from Customer Home header / fab / cards
    await page.getByRole('button', { name: 'Customer In-Store QR Pass' }).click();
    await expect(page.getByRole('heading', { name: 'Ananya Sharma' })).toBeVisible();
    await snap(page, '11-modal-customer-qr');
    await closeTopModal(page);

    await page.getByRole('button', { name: 'Distance Calculator' }).click();
    await expect(page.getByRole('heading', { name: 'Distance Calculator' })).toBeVisible();
    await snap(page, '12-modal-distance-calc');
    await closeTopModal(page);

    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    await closeTopModal(page);

    await page.locator('.mobile-location').click();
    await expect(page.getByRole('heading', { name: 'Delivery location' })).toBeVisible();
    await closeTopModal(page);

    await page.locator('.assistant-fab').click();
    await expect(page.getByRole('heading', { name: 'Your local shopping assistant' })).toBeVisible();
    await closeTopModal(page);

    // Product quality modal + product detail modal
    await page.locator('.products .product button', { hasText: 'Quality' }).first().click();
    await expect(page.getByText('PRODUCT QUALITY INTELLIGENCE')).toBeVisible();
    await snap(page, '13-modal-product-quality');
    await closeTopModal(page);

    await page.locator('.products .product h3').first().click();
    await expect(page.getByText('Quality evidence: insufficient')).toBeVisible();
    await closeTopModal(page);

    // Home links to Rewards & Loyalty + Shopping Lists
    await page.getByRole('button', { name: /Explore your rewards/i }).click();
    await expect(page.getByRole('heading', { name: /Ook Mart Customer Loyalty/i })).toBeVisible();
    await snap(page, '13b-customer-rewards');
    await page.locator('.mobile-bottom-nav button', { hasText: 'Home' }).click();

    await page.getByRole('button', { name: /Create a shopping list/i }).click();
    await expect(page.getByRole('heading', { name: /Household Grocery Planner/i })).toBeVisible();
    await page.locator('.mobile-bottom-nav button', { hasText: 'Home' }).click();

    // Add item so Cart page renders full checkout view
    await page.locator('.products .product .add').first().click();

    // Nav: Explore / Search
    await page.locator('.mobile-bottom-nav button', { hasText: 'Explore' }).click();
    await expect(page).toHaveURL(/#\/customer\/search$/);
    await expect(page.getByRole('heading', { name: /Explore Essentials & Local Stores/i })).toBeVisible();
    await snap(page, '14-customer-explore');

    // Nav: AI Basket
    await page.locator('.mobile-bottom-nav button', { hasText: 'AI Basket' }).click();
    await expect(page).toHaveURL(/#\/customer\/smart-cart$/);
    await expect(page.getByRole('heading', { name: /AI Smart Shopping Assistant/i })).toBeVisible();
    await snap(page, '15-customer-smart-ai');

    // Nav: Cart
    await page.locator('.mobile-bottom-nav button', { hasText: 'Cart' }).click();
    await expect(page).toHaveURL(/#\/customer\/cart$/);
    await expect(page.getByRole('heading', { name: /Your Shopping Cart/i })).toBeVisible();
    await snap(page, '16-customer-cart');

    // Nav: Nearby shops + Shop detail + Shop information modal
    await page.locator('.mobile-bottom-nav button', { hasText: 'Home' }).click();
    await page.getByRole('button', { name: /View all shops/i }).click();
    await expect(page).toHaveURL(/#\/customer\/nearby$/);
    await expect(page.getByRole('heading', { name: /Discover your neighbourhood/i })).toBeVisible();
    await snap(page, '17-customer-nearby-shops');

    await page.locator('.shop-card h3').first().click();
    await expect(page).toHaveURL(/#\/customer\/shop$/);
    await expect(page.getByText(/Shop everyday essentials/i)).toBeVisible();
    await page.getByRole('button', { name: /Shop details/i }).click();
    await expect(page.getByRole('heading', { name: 'Shop information' })).toBeVisible();
    await closeTopModal(page);

    // Nav: Profile & its internal tabs (Loyalty, Bills, Orders, Planner, Preferences, Support)
    await page.locator('.mobile-bottom-nav button', { hasText: 'Profile' }).click();
    await expect(page).toHaveURL(/#\/customer\/account$/);
    await expect(page.getByRole('heading', { name: 'Ananya Sharma' })).toBeVisible();
    await snap(page, '18-customer-profile-loyalty');

    await page.getByRole('button', { name: /Digital Bills/i }).click();
    await expect(page.getByRole('heading', { name: /Digital Bills & Invoices/i })).toBeVisible();
    await snap(page, '19-customer-digital-bills');

    await page.getByRole('button', { name: /Orders & Tracking/i }).click();
    await expect(page.getByRole('heading', { name: /Your Orders & Live Tracking/i })).toBeVisible();
    await snap(page, '20-customer-orders');

    await page.getByRole('button', { name: /Grocery Planner/i }).click();
    await expect(page.getByRole('heading', { name: /Household Grocery Planner/i })).toBeVisible();
    await snap(page, '21-customer-planner');

    await page.getByRole('button', { name: /Preferences/i }).click();
    await expect(page.getByRole('heading', { name: /Customer Shopping Preferences/i })).toBeVisible();

    await page.getByRole('button', { name: /Help & Complaints/i }).click();
    await expect(page.getByRole('heading', { name: /Support & Dispute Resolution/i })).toBeVisible();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Shopkeeper role: dashboard, store profile, and AddProductModal', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await expect(page.getByRole('heading', { name: /Your business, at a glance/i })).toBeVisible();
    await snap(page, '30-shopkeeper-dashboard');

    await page.getByRole('button', { name: 'Add product' }).click();
    await expect(page.getByRole('heading', { name: 'Add New Product' })).toBeVisible();
    await snap(page, '31-modal-add-product');
    await closeTopModal(page);

    await page.locator('.mobile-bottom-nav button', { hasText: 'Store' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/account$/);
    await expect(page.getByRole('heading', { name: 'Ramesh Sharma' })).toBeVisible();
    await snap(page, '32-shopkeeper-profile');

    // Switch account modal reachable from Store Profile
    await page.getByRole('button', { name: /Switch Business Role/i }).click();
    await expect(page.getByRole('heading', { name: 'Switch account' })).toBeVisible();
    await snap(page, '33-modal-switch-account');
    await closeTopModal(page);

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Delivery Driver role: dispatch, map route, earnings, and profile', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Delivery Guy');
    await expect(page).toHaveURL(/#\/driver\/dispatch$/);
    await expect(page.getByRole('heading', { name: /Fleet Dispatch & Active Orders/i })).toBeVisible();
    await snap(page, '40-driver-dispatch');

    await page.locator('.mobile-bottom-nav button', { hasText: 'Map Route' }).click();
    await expect(page).toHaveURL(/#\/driver\/route$/);
    await expect(page.getByText(/All Available Deliveries|In \d+m turn/i)).toBeVisible();
    await snap(page, '41-driver-route-map');

    await page.locator('.mobile-bottom-nav button', { hasText: 'Earnings' }).click();
    await expect(page).toHaveURL(/#\/driver\/earnings$/);
    await expect(page.getByText("TODAY'S TOTAL EARNINGS")).toBeVisible();
    await snap(page, '42-driver-earnings');

    await page.locator('.mobile-bottom-nav button', { hasText: 'Profile' }).click();
    await expect(page).toHaveURL(/#\/driver\/account$/);
    await expect(page.getByRole('heading', { name: 'Vikas Kumar' })).toBeVisible();
    await snap(page, '43-driver-profile');

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Wholesale Shopkeeper role: B2B dashboard, profile, and AddProductModal', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Wholesale Shopkeeper');
    await expect(page).toHaveURL(/#\/wholesaler\/dashboard$/);
    await expect(page.getByRole('heading', { name: /Wholesale Supply & Bulk Trading/i })).toBeVisible();
    await snap(page, '50-wholesaler-dashboard');

    await page.getByRole('button', { name: 'Add bulk SKU' }).click();
    await expect(page.getByRole('heading', { name: 'Add New Product' })).toBeVisible();
    await closeTopModal(page);

    await page.locator('.mobile-bottom-nav button', { hasText: 'Store' }).click();
    await expect(page).toHaveURL(/#\/wholesaler\/account$/);
    await expect(page.getByRole('heading', { name: 'Bharat Aggarwal' })).toBeVisible();
    await snap(page, '51-wholesaler-profile');

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Router deep links, browser back button, and demo role switcher', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // Direct deep link into each role route
    await page.goto('/#/customer/cart');
    await expect(page.getByRole('heading', { name: /Your Shopping Cart/i })).toBeVisible();

    await page.goto('/#/customer/shop/panipat-garg-supermarket');
    await expect(page.getByRole('heading', { name: 'Garg Supermarket & Daily Needs' })).toBeVisible();

    await page.goto('/#/driver/route');
    await expect(page.getByText(/All Available Deliveries|In \d+m turn/i)).toBeVisible();

    // Browser Back should navigate back to Shop detail and restore Customer role
    await page.goBack();
    await expect(page).toHaveURL(/#\/customer\/shop\/panipat-garg-supermarket$/);
    await expect(page.getByRole('heading', { name: 'Garg Supermarket & Daily Needs' })).toBeVisible();

    // Deep link to Shopkeeper Profile & test 1-tap Demo Role Switcher modal
    await page.goto('/#/shopkeeper/account');
    await expect(page.getByRole('heading', { name: 'Ramesh Sharma' })).toBeVisible();

    await page.getByRole('button', { name: /Switch Business Role/i }).click();
    await page.locator('.account-options button', { hasText: 'Wholesale Shopkeeper' }).click();
    await expect(page).toHaveURL(/#\/wholesaler\/dashboard$/);
    await expect(page.getByRole('heading', { name: /Wholesale Supply & Bulk Trading/i })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/#\/shopkeeper\/account$/);
    await expect(page.getByRole('heading', { name: 'Ramesh Sharma' })).toBeVisible();

    await assertCleanErrors(pageErrors, consoleErrors);
  });
});
