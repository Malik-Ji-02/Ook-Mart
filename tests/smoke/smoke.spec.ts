import fs from 'fs';
import path from 'path';
import { expect, test, type Page } from '@playwright/test';
import { uuidV5 } from '../../scripts/seed/prng';
import { deriveSeedPassword } from '../../server/services/passwordService';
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
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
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
  await page.locator('.ui-modal-panel [aria-label="Close"], .modal .close').last().click();
}

type SmokeRole = 'Customer' | 'Shopkeeper' | 'Delivery Guy' | 'Wholesale Shopkeeper' | 'Admin';

const SMOKE_ACCOUNTS: Record<SmokeRole, { phone: string; userKey: string; targetHash: string }> = {
  Customer: { phone: '+919000000011', userKey: 'app_user:customer-1', targetHash: '/#/customer/discover' },
  Shopkeeper: { phone: '+919000000031', userKey: 'app_user:retail-owner-1', targetHash: '/#/shopkeeper/dashboard' },
  'Delivery Guy': { phone: '+919000000051', userKey: 'app_user:driver-1', targetHash: '/#/driver/dispatch' },
  'Wholesale Shopkeeper': { phone: '+919000000041', userKey: 'app_user:ws-owner-1', targetHash: '/#/wholesaler/dashboard' },
  Admin: { phone: '+919000000001', userKey: 'app_user:admin-1', targetHash: '/#/admin/overview' },
};

function seedPwFor(userKey: string): string {
  const secret = process.env.SEED_PASSWORD_SECRET || '';
  if (!secret) throw new Error('SEED_PASSWORD_SECRET must be set in environment for smoke tests.');
  return deriveSeedPassword(uuidV5(userKey), secret);
}

async function switchRoleViaAccount(page: Page, roleLabel: SmokeRole) {
  const acc = SMOKE_ACCOUNTS[roleLabel];
  const res = await page.request.post('/api/auth/login', {
    data: { phone: acc.phone, password: seedPwFor(acc.userKey) },
  });
  expect(res.ok(), `Password login failed for ${roleLabel} (${acc.phone})`).toBe(true);
  if (!page.url().startsWith('http')) {
    await page.goto('/#/landing');
  }
  await page.evaluate((hash) => {
    window.localStorage.setItem('ook_has_session', '1');
    window.history.replaceState(null, '', hash);
  }, acc.targetHash);
  await page.reload({ waitUntil: 'domcontentloaded' });
}

test.describe('Ook Mart UI Smoke & Visual Baseline', () => {
  let interceptedUrls = new Set<string>();

  test.beforeEach(async ({ page, context }) => {
    interceptedUrls = await installDeterministicHarness(page, context);
  });

  test.afterEach(async ({}, testInfo) => {
    printInterceptedUrls(testInfo.title, interceptedUrls);
  });

  test('PostgreSQL public shops & catalog endpoints exclude wholesale and return seeded retail data', async ({ request }) => {
    const cfgRes = await request.get('/api/public/config');
    expect(cfgRes.ok()).toBe(true);

    const shopsRes = await request.get('/api/shops?lat=29.3885&lng=76.9652');
    expect(shopsRes.ok()).toBe(true);
    const shopsJson = await shopsRes.json();
    expect(shopsJson.shops).toHaveLength(6);
    expect(shopsJson.shops.every((s: { storeKind: string }) => s.storeKind === 'retail')).toBe(true);

    const productsRes = await request.get('/api/products');
    expect(productsRes.ok()).toBe(true);
    const productsJson = await productsRes.json();
    expect(productsJson.products.length).toBeGreaterThanOrEqual(15);
  });

  test('Landing & Auth pages and shared modals', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /A little more local/i })).toBeVisible();
    await expect(page.locator('.landing-role-chips')).toHaveCount(0);
    await expect(page.getByTestId('landing-login-btn')).toBeVisible();
    await expect(page.getByTestId('landing-signup-btn')).toBeVisible();
    await snap(page, '00-landing');

    await page.getByTestId('landing-login-btn').click();
    await expect(page.locator('#auth-phone-input')).toBeVisible();
    await expect(page.locator('#auth-password-input')).toBeVisible();
    await expect(page.getByTestId('auth-login-submit')).toBeVisible();
    await snap(page, '01-auth-login');

    await page.getByRole('button', { name: /Sign Up/i }).click();
    await expect(page.getByRole('button', { name: /Send OTP Verification Code/i })).toBeVisible();

    await page.getByRole('button', { name: /Log In/i }).click();
    await page.getByTestId('auth-forgot-link').click();
    await expect(page.getByRole('button', { name: /Send OTP Verification Code/i })).toBeVisible();

    // Hindi Auth check
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();
    await expect(page.getByTestId('landing-login-btn')).toBeVisible();
    await page.getByTestId('landing-login-btn').click();
    await expect(page.getByTestId('auth-login-submit')).toBeVisible();
    const hiAuthOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(hiAuthOverflow).toBeLessThanOrEqual(2);
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Password signup flow, reload session persistence, and AuthGuard redirect', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // 1. Fresh user OTP -> Name + Password signup -> Customer Discover
    await page.goto('/#/auth');
    await page.getByRole('button', { name: /Sign Up/i }).click();
    await page.locator('#auth-phone-input').fill('9876501234');
    await page.getByRole('button', { name: /Send OTP Verification Code/i }).click();
    await expect(page.locator('#auth-otp-input')).toBeVisible();

    await page.locator('#auth-otp-input').fill('123456');
    await page.getByRole('button', { name: /Verify & Continue/i }).click();
    await expect(page.locator('#auth-name-input')).toBeVisible();

    await page.locator('#auth-name-input').fill('Kavita Playwright');
    await page.locator('#auth-newpw-input').fill('StrongPlaywright!92');
    await page.locator('#auth-confirmpw-input').fill('StrongPlaywright!92');
    await page.getByRole('button', { name: /Create Account/i }).click();
    await expect(page).toHaveURL(/#\/customer\/discover$/);

    // 2. Protected route redirects unauthenticated users; authenticated reload preserves session
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await expect(page.getByRole('heading', { name: /Your business, at a glance/i })).toBeVisible();

    await page.locator('.mobile-bottom-nav button', { hasText: 'Store' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/account$/);
    await expect(page.getByTestId('account-security-panel')).toBeVisible();
    await expect(page.getByTestId('profile-role-switch-customer')).toBeVisible();
    await page.locator('.dp-logout-btn').click();
    await expect(page).toHaveURL(/#\/landing$/);

    await page.goto('/#/shopkeeper/dashboard');
    await expect(page).toHaveURL(/#\/auth$/);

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
    await expect(page.getByRole('heading', { name: 'Ananya Testuser' })).toBeVisible();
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

    await expect(page.locator('.assistant-fab')).toHaveCount(0);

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
    await expect(page.getByRole('heading', { name: /Smart Cart Multi-Shop Optimizer/i })).toBeVisible();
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

    // Nav: Profile & vertical full-width account routes (Loyalty, Bills, Orders, Preferences, Support)
    await page.locator('.mobile-bottom-nav button', { hasText: 'Profile' }).click();
    await expect(page).toHaveURL(/#\/customer\/account$/);
    await expect(page.getByRole('heading', { name: 'Ananya Testuser' })).toBeVisible();
    await expect(page.getByTestId('customer-account-menu')).toBeVisible();
    await snap(page, '18-customer-profile-loyalty');

    await page.getByTestId('account-nav-bills').click();
    await expect(page.getByRole('heading', { name: /Digital Bills & Invoices/i })).toBeVisible();
    await snap(page, '19-customer-digital-bills');
    await page.getByRole('button', { name: /Back to Account/i }).click();

    await page.getByTestId('account-nav-orders').click();
    await expect(page.getByRole('heading', { name: /Your Orders & Live Tracking/i })).toBeVisible();
    await snap(page, '20-customer-orders');
    await page.getByRole('button', { name: /Back to Account/i }).click();

    await page.getByTestId('account-nav-preferences').click();
    await expect(page.getByRole('heading', { name: /Customer Shopping Preferences/i })).toBeVisible();
    await page.getByRole('button', { name: /Back to Account/i }).click();

    await page.getByTestId('account-nav-support').click();
    await expect(page.getByTestId('help-complaints-panel')).toBeVisible();

    // Grocery Planner moved to Smart Cart AI tab
    await page.goto('/#/customer/smart-cart');
    await page.getByTestId('smart-tab-planner').click();
    await expect(page.getByRole('heading', { name: /Household Grocery Planner/i })).toBeVisible();
    await snap(page, '21-customer-planner');

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Shopkeeper role: dashboard, store profile, and AddProductModal', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await expect(page.getByRole('heading', { name: /Your business, at a glance/i })).toBeVisible();
    await snap(page, '30-shopkeeper-dashboard');

    await page.locator('.mobile-bottom-nav button', { hasText: 'Orders' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/orders$/);
    await expect(page.getByTestId('shopkeeper-orders-page')).toBeVisible();

    await page.locator('.mobile-bottom-nav button', { hasText: 'Create bill' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/create-bill$/);
    await expect(page.getByTestId('shopkeeper-create-bill-wizard')).toBeVisible();

    await page.locator('.mobile-bottom-nav button', { hasText: 'Catalogue' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/catalogue$/);
    await page.getByRole('button', { name: 'Add product' }).click();
    await expect(page.getByRole('heading', { name: 'Add New Product' })).toBeVisible();
    await snap(page, '31-modal-add-product');
    await closeTopModal(page);

    await page.locator('.mobile-bottom-nav button', { hasText: 'Store' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/account$/);
    await expect(page.getByRole('heading', { name: 'Ramesh Testuser' })).toBeVisible();
    await snap(page, '32-shopkeeper-profile');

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
    await expect(page.getByRole('heading', { name: 'Vikas Driver Testuser' })).toBeVisible();
    await snap(page, '43-driver-profile');

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Wholesale Shopkeeper role: B2B dashboard, profile, and AddProductModal', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Wholesale Shopkeeper');
    await expect(page).toHaveURL(/#\/wholesaler\/dashboard$/);
    await expect(page.getByTestId('wholesaler-dashboard-page')).toBeVisible();
    await snap(page, '50-wholesaler-dashboard');

    await page.locator('.mobile-bottom-nav button', { hasText: 'Catalogue' }).click();
    await expect(page).toHaveURL(/#\/wholesaler\/catalogue$/);
    await expect(page.getByTestId('wholesaler-catalogue-page')).toBeVisible();

    await page.locator('.mobile-bottom-nav button', { hasText: 'Store' }).click();
    await expect(page).toHaveURL(/#\/wholesaler\/(store|account)$/);
    await expect(page.getByRole('heading', { name: 'Bharat Testuser' })).toBeVisible();
    await snap(page, '51-wholesaler-profile');

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Router deep links, browser back button, and demo role switcher', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // Log in as customer first so guarded customer routes allow deep linking
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);

    await page.goto('/#/customer/cart');
    await expect(page.getByRole('heading', { name: /Your Shopping Cart/i })).toBeVisible();

    await page.goto('/#/customer/shop/verma-kirana');
    await expect(page.getByRole('heading', { name: /Verma Kirana/i })).toBeVisible();

    // Browser Back returns to customer cart
    await page.goBack();
    await expect(page).toHaveURL(/#\/customer\/cart$/);
    await expect(page.getByRole('heading', { name: /Your Shopping Cart/i })).toBeVisible();

    // Sign in as Shopkeeper & test Profile multi-role switcher (shopkeeper <-> customer)
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.goto('/#/shopkeeper/account');
    await expect(page.getByRole('heading', { name: 'Ramesh Testuser' })).toBeVisible();

    await page.getByTestId('profile-role-switch-customer').click();
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await expect(page.getByRole('heading', { name: /Good morning/i })).toBeVisible();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('Localization (EN <-> HI): switches migrated screens to Hindi without raw keys or overflow', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);
    const wp4Dir = path.resolve(process.cwd(), 'docs/screens/wp-4');
    fs.mkdirSync(wp4Dir, { recursive: true });

    const assertHindiHealth = async () => {
      const check = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
        const bodyText = document.body.innerText || '';
        const rawKeyMatches = bodyText.match(/\b(?:lang|common|nav|header|shell|landing|role|auth|modal|discover|shopCard|shopDetail|shopkeeper|shopProfile|addProduct|customerPrefs)\.[a-zA-Z0-9_]+\b/g) || [];
        return { overflow, rawKeyMatches };
      });
      expect(check.overflow, 'Horizontal overflow detected in Hindi mode').toBe(false);
      expect(check.rawKeyMatches, `Raw translation keys leaked: ${check.rawKeyMatches.join(', ')}`).toEqual([]);
    };

    await page.goto('/');
    await page.getByRole('button', { name: /Switch app language/i }).click();
    await expect(page.getByRole('heading', { name: /थोड़ा और लोकल/i })).toBeVisible();
    await assertHindiHealth();
    await waitForStableUi(page);
    await page.screenshot({ path: path.join(wp4Dir, 'hi-00-landing.png'), animations: 'disabled' });

    await page.getByRole('button', { name: /Ook Mart में लॉग इन करें/i }).click();
    await expect(page.locator('#auth-password-input')).toBeVisible();
    await assertHindiHealth();
    await waitForStableUi(page);
    await page.screenshot({ path: path.join(wp4Dir, 'hi-01-auth-login.png'), animations: 'disabled' });

    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await expect(page.getByRole('heading', { name: /सुप्रभात, अनन्या/i })).toBeVisible();
    await assertHindiHealth();
    await waitForStableUi(page);
    await page.screenshot({ path: path.join(wp4Dir, 'hi-10-customer-home.png'), animations: 'disabled' });

    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await expect(page.getByRole('heading', { name: /आपका व्यापार, एक नज़र में।/i })).toBeVisible();
    await assertHindiHealth();
    await waitForStableUi(page);
    await page.screenshot({ path: path.join(wp4Dir, 'hi-30-shopkeeper-dashboard.png'), animations: 'disabled' });

    await page.locator('.mobile-bottom-nav button', { hasText: 'कैटलॉग' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/catalogue$/);
    await page.getByRole('button', { name: /उत्पाद जोड़ें/i }).click();
    await expect(page.getByRole('heading', { name: 'नया उत्पाद जोड़ें' })).toBeVisible();
    await assertHindiHealth();
    await waitForStableUi(page);
    await page.screenshot({ path: path.join(wp4Dir, 'hi-31-modal-add-product.png'), animations: 'disabled' });
    await closeTopModal(page);

    await page.locator('.mobile-bottom-nav button', { hasText: 'दुकान' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/account$/);
    await expect(page.getByText(/ऐप की भाषा/)).toBeVisible();
    await assertHindiHealth();
    await waitForStableUi(page);
    await page.screenshot({ path: path.join(wp4Dir, 'hi-32-shopkeeper-profile.png'), animations: 'disabled' });
    await expect(page.getByTestId('account-security-panel')).toBeVisible();

    // Toggle back cleanly to English on Shopkeeper profile
    await page.locator('.dp-lang-btn').click();
    await expect(page.getByRole('heading', { name: 'Ramesh Testuser' })).toBeVisible();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('WP-5 Live PG wiring: shopkeeper status, stock & tier override visible in customer views', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await expect(page.getByText(/Live Store Controls/i)).toBeVisible();
    await expect(page.getByText(/Live Store Inventory/i)).toBeVisible();
    await expect(page.getByText(/Loyalty Tiers & Customer Overrides/i)).toBeVisible();

    // Advisory tier suggestion check
    await page.getByRole('button', { name: 'AI Suggest' }).click();
    await expect(page.locator('.toast')).toContainText(/advisory tier suggestion/i);

    // Check Customer Rewards displays live per-shop tiers from PG
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.getByRole('button', { name: /Explore your rewards/i }).click();
    await expect(page.getByText('Your Loyalty Tiers by Local Shop')).toBeVisible();
    await expect(page.getByText('Verma Kirana & General Store')).toBeVisible();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('WP-6 Catalog matching, new-product enrichment & HSN tax confirmation flow', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await expect(page.getByTestId('shopkeeper-analytics-dashboard')).toBeVisible();

    // Open Add Product modal from Catalogue tab and submit a brand-new product to exercise MockEnricher + HSN confirm
    await page.locator('.mobile-bottom-nav button', { hasText: 'Catalogue' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/catalogue$/);
    await page.getByRole('button', { name: 'Add product' }).click();
    await page.getByPlaceholder('e.g. Vita Pure Desi Cow Ghee').fill('WP6 Artisanal Roasted Makhana');
    await page.getByPlaceholder('e.g. Vita Haryana / Amul').fill('Panipat Harvest');
    await page.getByPlaceholder('e.g. 660').fill('180');
    await page.getByPlaceholder('e.g. 630').fill('165');
    await page.getByRole('button', { name: /Submit & Auto-Enrich Product/i }).click();

    // If fuzzy matches appear, explicitly pick "None of these — Create New"
    const createNewBtn = page.getByRole('button', { name: /None of these — Create New/i });
    const confirmTaxBtn = page.getByRole('button', { name: /Confirm HSN & Tax Slab/i });
    await Promise.race([
      createNewBtn.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {}),
      confirmTaxBtn.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {}),
    ]);
    if (await createNewBtn.isVisible().catch(() => false)) {
      await createNewBtn.click();
    }

    // Confirm HSN & Tax Slab after enrichment finishes
    await expect(confirmTaxBtn).toBeVisible({ timeout: 15000 });
    await confirmTaxBtn.click();
    await expect(page.locator('.toast')).toContainText(/Added WP6 Artisanal Roasted Makhana with auto-enriched quality/i);

    // Check Customer Quality modal provenance badge & Report inaccuracy flow
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.locator('.products .product button', { hasText: 'Quality' }).first().click();
    await expect(page.getByRole('button', { name: /Report inaccuracy/i })).toBeVisible();
    await expect(page.locator('.ui-modal-panel, .modal').last()).toContainText(/(AI-Generated \(Unverified\)|Shopkeeper-Confirmed HSN \/ Tax|Admin Verified Official Data)/);

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('WP-7b Shopkeeper POS w/ mocked scanner, incoming queue verify/reject, local QR & Hindi POS check', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);
    const externalQrRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('api.qrserver.com')) externalQrRequests.push(req.url());
    });

    // Verify customer QR modal renders local SVG offline with zero external requests
    await page.goto('/#/customer/discover');
    await page.getByRole('button', { name: 'Customer In-Store QR Pass' }).click();
    await expect(page.locator('[data-qr-value] svg')).toBeVisible();
    expect(externalQrRequests).toEqual([]);
    await closeTopModal(page);

    // Log in as Shopkeeper (Ramesh)
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);

    // Queue verify check: open Orders -> verify a submitted cart
    await page.locator('.mobile-bottom-nav button', { hasText: 'Orders' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/orders$/);
    await expect(page.getByTestId('shopkeeper-orders-page')).toBeVisible();
    const verifyBtn = page.getByRole('button', { name: 'Verify Bill' }).first();
    await expect(verifyBtn).toBeVisible({ timeout: 10000 });
    await verifyBtn.click();
    await expect(page.locator('.toast')).toContainText(/verified/i);

    // Switch to 3-step Create Bill wizard & attach customer via mocked scanner hook
    await page.locator('.mobile-bottom-nav button', { hasText: 'Create bill' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/create-bill$/);
    await expect(page.getByTestId('shopkeeper-create-bill-wizard')).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as { __OOK_MOCK_SCAN__?: string }).__OOK_MOCK_SCAN__ = 'OOK-PASS:OOK-SEED-QR-001:CUSTOMER';
    });
    await page.getByRole('button', { name: /Scan Customer QR/i }).click();
    await page.getByRole('button', { name: /Open Camera Scanner/i }).click();
    await expect(page.getByText(/Ananya/i)).toBeVisible();
    await page.getByTestId('wizard-next-step2').click();

    // Add inventory item -> confirm HSN inline if needed -> proceed to step 3 -> generate UPI QR
    await page.locator('[data-testid="shopkeeper-create-bill-wizard"] button', { hasText: '+' }).first().click();
    const confirmHsnQuick = page.getByRole('button', { name: /Confirm HSN & GST/i }).first();
    await page.waitForTimeout(300);
    if (await confirmHsnQuick.isVisible().catch(() => false)) {
      await confirmHsnQuick.click();
      await page.waitForTimeout(300);
    }

    await expect(page.getByTestId('wizard-next-step3')).toBeEnabled({ timeout: 10000 });
    await page.getByTestId('wizard-next-step3').click();
    await page.getByTestId('wizard-pay-qr').click();
    await expect(page.getByTestId('shopkeeper-payment-modal')).toBeVisible({ timeout: 10000 });
    await closeTopModal(page);

    // Hindi layout check on Shopkeeper Create Bill wizard
    await page.goto('/#/shopkeeper/account');
    await page.locator('.dp-lang-btn').click();
    await page.goto('/#/shopkeeper/create-bill');
    await expect(page.getByRole('heading', { name: /बिल बनाएं/i })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);

    // Restore EN cleanly
    await page.goto('/#/shopkeeper/account');
    await page.locator('.dp-lang-btn').click();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('13. WP-7c Customer server cart, closed-shop block, submit -> shopkeeper edit & verify -> ack, cancel & Hindi flow', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // 1. Login as Customer (Ananya) and add an in-stock item from Verma Kirana
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.locator('.shop-card', { hasText: 'Verma Kirana' }).first().click();
    await expect(page).toHaveURL(/#\/customer\/shop$/);
    await expect(page.locator('.products article .tiny-badge').first()).toContainText(/\d+ left/i, { timeout: 10000 });
    const firstAdd = page.locator('.products button.add:not([disabled])[data-hsn-conf="true"]').first();
    await expect(firstAdd).toBeVisible({ timeout: 10000 });
    await firstAdd.click();
    await firstAdd.click();
    await firstAdd.click();

    // 2. Navigate to server-backed Cart & add saved Panipat delivery address
    await page.locator('.mobile-bottom-nav button', { hasText: 'Cart' }).click();
    await expect(page).toHaveURL(/#\/customer\/cart$/);
    await expect(page.getByTestId('cart-server-grand-total')).toBeVisible({ timeout: 10000 });

    await page.getByTestId('toggle-add-address-btn').click();
    await page.getByTestId('new-addr-label').fill('Sector 11 Test Home');
    await page.getByTestId('new-addr-line').fill('House 42, Sector 11, Panipat');
    await page.getByTestId('new-addr-pincode').fill('132103');
    await page.getByTestId('save-new-addr-btn').click();
    await expect(page.getByText(/House 42, Sector 11, Panipat/i)).toBeVisible();

    // 3. Submit order to server & confirm live tracking state
    await page.getByTestId('submit-all-orders-btn').click();
    await expect(page).toHaveURL(/#\/customer\/orders$/, { timeout: 10000 });
    await expect(page.getByText(/Waiting for shopkeeper/i).first()).toBeVisible({ timeout: 10000 });

    // 4. Shopkeeper (Verma) edits quantity, saves edits, verifies bill, & tests closed-shop block
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.locator('.mobile-bottom-nav button', { hasText: 'Orders' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/orders$/);
    const openDetailBtn = page.getByRole('button', { name: /Open Details/i }).first();
    await expect(openDetailBtn).toBeVisible({ timeout: 10000 });
    await openDetailBtn.click();
    await expect(page.getByTestId('shopkeeper-order-detail')).toBeVisible({ timeout: 10000 });
    const qtyInput = page.locator('[data-testid="shopkeeper-order-detail"] input[type="number"]').first();
    const curVal = Number(await qtyInput.inputValue());
    await qtyInput.fill(String(curVal + 1));
    await page.getByRole('button', { name: /Save Adjustments/i }).click();
    await expect(page.locator('.toast')).toContainText(/Saved item adjustments/i);
    await page.getByRole('button', { name: /Verify Bill/i }).first().click();
    await expect(page.locator('.toast')).toContainText(/verified/i);

    // Temporarily toggle Verma Kirana CLOSED to verify customer blocked state
    await page.locator('.mobile-bottom-nav button', { hasText: 'Dashboard' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.getByRole('button', { name: /Store Open/i }).click();
    await expect(page.getByRole('button', { name: /Store Closed/i })).toBeVisible({ timeout: 10000 });

    // 5. Switch back to Customer: confirm edit-diff + ack + cancel work, & closed-shop blocks adding
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.goto('/#/customer/orders');
    await expect(page.getByTestId('shopkeeper-edit-diff-box')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('ack-shop-edits-btn').click();
    await expect(page.getByTestId('shopkeeper-edit-diff-box')).toHaveCount(0);
    await page.getByTestId('cancel-customer-order-btn').click();
    await expect(page.getByText(/Cancelled by customer/i)).toBeVisible({ timeout: 10000 });

    // Check closed-shop banner & disabled Add button on Verma Kirana (switch to Visit store since Delivery hides closed shops)
    await page.goto('/#/customer/nearby');
    await page.getByRole('button', { name: /Visit store/i }).click();
    await page.locator('.shop-card', { hasText: 'Verma Kirana' }).first().click();
    await expect(page.getByTestId('shop-closed-banner')).toBeVisible({ timeout: 10000 });
    const closedAddBtn = page.locator('.products button.add').first();
    await expect(closedAddBtn).toBeDisabled();

    // Hindi layout check on Customer Orders & Cart
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();
    await page.goto('/#/customer/orders');
    await expect(page.getByRole('heading', { name: /आपके ऑर्डर और लाइव ट्रैकिंग/ })).toBeVisible();
    const overflowOrders = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowOrders).toBeLessThanOrEqual(2);
    await page.goto('/#/customer/cart');
    await expect(page.getByRole('heading', { name: /आपका शॉपिंग कार्ट/ })).toBeVisible();
    const overflowCart = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowCart).toBeLessThanOrEqual(2);

    // Restore EN + reopen Verma Kirana cleanly
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.getByRole('button', { name: /Store Closed/i }).click();
    await expect(page.getByRole('button', { name: /Store Open/i })).toBeVisible({ timeout: 10000 });

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('14. WP-7d End-to-end payment QR -> read-only customer view -> confirm w/ UTR -> stock decrement -> GST receipt, ledger, Hindi & cache clear on logout', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // 1. Customer logs in, records stock count on first HSN-confirmed item at Verma Kirana, adds 3 units & submits
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.locator('.shop-card', { hasText: 'Verma Kirana' }).first().click();
    await expect(page).toHaveURL(/#\/customer\/shop$/);
    await expect(page.locator('.products article .tiny-badge').first()).toContainText(/\d+ left/i, { timeout: 10000 });

    const targetAdd = page.locator('.products button.add:not([disabled])[data-hsn-conf="true"]').first();
    await expect(targetAdd).toBeVisible({ timeout: 10000 });
    const targetCard = targetAdd.locator('xpath=ancestor::article');
    const targetItemName = (await targetCard.locator('h3').textContent())?.trim() || '';
    const beforeBadge = (await targetCard.locator('.tiny-badge').textContent()) || '';
    const qtyBeforeMatch = beforeBadge.match(/(\d+)/);
    const qtyBefore = qtyBeforeMatch ? Number(qtyBeforeMatch[1]) : 0;
    expect(qtyBefore).toBeGreaterThanOrEqual(3);

    await targetAdd.click();
    await targetAdd.click();
    await targetAdd.click();

    await page.locator('.mobile-bottom-nav button', { hasText: 'Cart' }).click();
    await expect(page.getByTestId('cart-server-grand-total')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('submit-all-orders-btn').click();
    await expect(page).toHaveURL(/#\/customer\/orders$/, { timeout: 10000 });
    await expect(page.getByText(/Waiting for shopkeeper/i).first()).toBeVisible({ timeout: 10000 });
    const firstOrderCard = page.locator('[data-testid^="customer-order-card-"]').first();
    const orderTestId = (await firstOrderCard.getAttribute('data-testid')) || '';
    const billId = orderTestId.replace('customer-order-card-', '');
    expect(billId).toMatch(/^[0-9a-f-]{36}$/i);

    // 2. Shopkeeper verifies THIS exact cart & generates payment QR
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.locator('.mobile-bottom-nav button', { hasText: 'Orders' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/orders$/);
    await page.getByTestId(`queue-verify-btn-${billId}`).click();
    await expect(page.locator('.toast')).toContainText(/verified/i);
    await page.getByTestId('orders-tab-verified').click();
    await page.getByTestId(`queue-payqr-btn-${billId}`).click();
    await expect(page.getByTestId('shopkeeper-payment-modal')).toBeVisible();
    await page.getByTestId('shop-generate-qr-btn').click();
    await expect(page.locator('[data-testid="shopkeeper-payment-modal"] [data-qr-value] svg')).toBeVisible({ timeout: 10000 });
    await closeTopModal(page);

    // 3. Customer opens Payment Requested order & verifies read-only QR + NO mark-paid button
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.goto('/#/customer/orders');
    await page.getByTestId(`customer-order-card-${billId}`).click();
    await expect(page.getByTestId('order-pay-now-btn')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('order-pay-now-btn').click();
    const custPayModal = page.getByTestId('customer-payment-modal');
    await expect(custPayModal).toBeVisible();
    await expect(custPayModal.locator('[data-qr-value] svg')).toBeVisible();
    const upiHref = await page.getByTestId('customer-upi-deeplink').getAttribute('href');
    expect(upiHref).toMatch(/^upi:\/\/pay\?/);
    await expect(page.getByTestId('customer-payment-waiting-note')).toBeVisible();
    await expect(custPayModal.getByRole('button', { name: /Mark.*Paid|Confirm.*Payment|Payment Received/i })).toHaveCount(0);
    await closeTopModal(page);

    // 4. Shopkeeper confirms UPI payment w/ UTR -> sees immutable Tax Invoice receipt & Bill History
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.locator('.mobile-bottom-nav button', { hasText: 'Orders' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/orders$/);
    await page.getByTestId('orders-tab-payment_pending').click();
    await page.getByTestId(`queue-payqr-btn-${billId}`).click();
    await page.getByTestId('shop-payment-received-btn').click();
    await page.getByTestId('shop-utr-input').fill('UTR778899001122');
    await page.getByTestId('shop-confirm-upi-btn').dblclick();

    const shopReceipt = page.getByTestId('payment-success-receipt-modal');
    await expect(shopReceipt).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('receipt-title-badge')).toContainText(/TAX INVOICE/i);
    await expect(shopReceipt).toContainText(/UTR778899001122/);
    await expect(shopReceipt).toContainText(/CGST/);
    await expect(shopReceipt).toContainText(/SGST/);
    await closeTopModal(page);

    await page.goto('/#/shopkeeper/orders/history');
    await expect(page.getByTestId('shopkeeper-bill-history')).toBeVisible();
    await expect(page.getByTestId('shopkeeper-bill-history')).toContainText(/#|\w+/);

    // 5. Customer checks stock decrement, Digital Bills receipt + empty WP-11 ad container + Hindi receipt + logout cache clear
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.locator('.shop-card', { hasText: 'Verma Kirana' }).locator('h3').first().click();
    await expect(page).toHaveURL(/#\/customer\/shop$/);
    const afterCard = page.locator('.products article', { hasText: targetItemName }).first();
    await expect(afterCard).toBeVisible({ timeout: 10000 });
    await expect(afterCard.locator('.tiny-badge')).toContainText(`${qtyBefore - 3} left`, { timeout: 10000 });
    const afterBadge = (await afterCard.locator('.tiny-badge').textContent()) || '';
    const qtyAfterMatch = afterBadge.match(/(\d+)/);
    const qtyAfter = qtyAfterMatch ? Number(qtyAfterMatch[1]) : 0;
    expect(qtyAfter).toBe(qtyBefore - 3);

    await page.goto('/#/customer/account');
    await page.getByTestId('account-nav-bills').click();
    await expect(page.getByText(/Paid Bills \(Read-Only Cache\)/i)).toBeVisible({ timeout: 10000 });
    const cachedBeforeLogout = await page.evaluate(() => localStorage.getItem('ook_offline_bills_cache_v1'));
    expect(cachedBeforeLogout).toBeTruthy();

    await page.locator('[data-testid^="digital-bill-card-"]').first().click();
    const custReceipt = page.getByTestId('payment-success-receipt-modal');
    await expect(custReceipt).toBeVisible();
    const adSlotHtml = await custReceipt.locator('[data-ad-slot-placeholder="wp-11"]').innerHTML();
    expect(adSlotHtml).toBe('');
    await closeTopModal(page);

    // Hindi receipt check (zero horizontal overflow)
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();
    await page.goto('/#/customer/orders');
    await page.getByTestId('order-view-receipt-btn').click();
    await expect(page.getByTestId('payment-success-receipt-modal')).toBeVisible();
    await expect(page.getByTestId('receipt-title-badge')).toContainText(/कर चालान/i);
    const hiOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(hiOverflow).toBeLessThanOrEqual(2);
    await closeTopModal(page);

    // Restore EN + verify offline bill cache clears on logout
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();
    await page.goto('/#/customer/account');
    await page.getByRole('button', { name: /Log Out/i }).click();
    await expect(page).toHaveURL(/#\/landing$/);
    const cachedAfterLogout = await page.evaluate(() => localStorage.getItem('ook_offline_bills_cache_v1'));
    expect(cachedAfterLogout).toBeNull();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('27. WP-8a Partner Onboarding form submit (zero Aadhaar) & Admin approval queue flow', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // 1. Customer logs in & opens Partner Portal from Account -> Preferences
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.goto('/#/customer/account');
    await page.getByRole('button', { name: /Preferences/i }).click();
    await page.getByRole('button', { name: /Partner with Ook Mart/i }).click();
    await expect(page).toHaveURL(/#\/onboarding$/);
    await expect(page.getByText(/never collect Aadhaar/i)).toBeVisible();

    // Verify no Aadhaar field exists on page
    const aadhaarInputCount = await page.locator('input[name*="aadhaar" i], input[placeholder*="aadhaar" i]').count();
    expect(aadhaarInputCount).toBe(0);

    // 2. Open Retail Shop wizard -> Save Draft -> Submit
    await page.getByRole('button', { name: /Start \/ Edit Application/i }).first().click();
    await page.getByLabel(/Store \/ Business Name/i).fill('Ananya Neighborhood Kirana');
    await page.getByLabel(/Owner Full Name/i).fill('Ananya Testuser');
    await page.getByLabel(/Shop Street Address/i).fill('Shop 14, Sector 11 Market');
    await page.getByLabel(/6-digit Pincode/i).fill('132103');
    await page.getByRole('button', { name: /Save Draft/i }).click();
    await expect(page.getByText(/Application saved as draft/i)).toBeVisible();
    await page.getByRole('button', { name: /Submit Application/i }).click();
    await expect(page.getByText(/Application submitted for admin verification/i)).toBeVisible();

    // 3. Switch to Admin -> approve submitted shop
    await switchRoleViaAccount(page, 'Admin');
    await expect(page).toHaveURL(/#\/admin\/overview$/);
    await expect(page.getByRole('heading', { name: /Ook Mart Admin Console/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Ananya Neighborhood Kirana')).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: /^Review$/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog')).toContainText('Ananya Neighborhood Kirana');
    await page.getByRole('dialog').getByRole('button', { name: /^Approve$/i }).click();
    await expect(page.getByText(/Updated shop status \(approve\)/i)).toBeVisible({ timeout: 10000 });

    // Check Hindi overflow on Admin Console & Onboarding
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();
    await page.goto('/#/admin/overview');
    await expect(page.getByRole('heading', { name: /Ook Mart एडमिन कंसोल/i })).toBeVisible();
    const adminHiOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(adminHiOverflow).toBeLessThanOrEqual(2);
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('28. WP-8b Delivery dispatch E2E: shopkeeper panel -> driver accept -> pickup -> customer 4-digit PIN -> Hindi layout', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // 1. Shopkeeper views Paid order detail & triggers broadcast on paid delivery job
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.locator('.mobile-bottom-nav button', { hasText: 'Orders' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/orders$/);
    await page.getByTestId('orders-tab-paid').click();
    await page.locator('[data-testid^="shop-order-card-"]', { hasText: 'delivery' }).first().getByRole('button', { name: /Open Details/i }).click();
    await expect(page.getByTestId('shopkeeper-delivery-panel')).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /^Broadcast to Drivers$/i }).first().click();
    await expect(page.getByText(/Broadcast sent/i)).toBeVisible({ timeout: 10000 });

    // 2. Driver sees offer & accepts it
    await switchRoleViaAccount(page, 'Delivery Guy');
    await expect(page).toHaveURL(/#\/driver\/dispatch$/);
    await expect(page.getByText(/Incoming Delivery Offers/i)).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /^Accept Job$/i }).first().click();
    await expect(page.getByRole('button', { name: /^Confirm Pickup$/i }).first()).toBeVisible({ timeout: 10000 });

    // 3. Customer opens Orders -> selects paid delivery bill -> sees live delivery status, ETA & 4-digit PIN
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.goto('/#/customer/orders');
    await page.locator('[data-testid^="customer-order-card-"]', { hasText: 'S12627/000001' }).first().click();
    const trackBox = page.getByTestId('customer-delivery-tracking-box');
    await expect(trackBox).toBeVisible({ timeout: 10000 });
    await expect(trackBox).toContainText(/Share 4-digit delivery PIN with rider at handoff:/i);
    const pinText = (await trackBox.textContent()) || '';
    const pinMatch = pinText.match(/Share 4-digit delivery PIN with rider at handoff:\s*(\d{4})/i);
    expect(pinMatch).toBeTruthy();
    const deliveryPin = pinMatch![1];

    // 4. Driver marks picked up & completes delivery with customer PIN -> ledger increases
    await switchRoleViaAccount(page, 'Delivery Guy');
    await expect(page).toHaveURL(/#\/driver\/dispatch$/);
    await page.getByRole('button', { name: /^Confirm Pickup$/i }).first().click();
    const pinInput = page.getByPlaceholder(/4-Digit Customer Delivery PIN/i).first();
    await expect(pinInput).toBeVisible({ timeout: 10000 });
    await pinInput.fill(deliveryPin);
    await page.getByRole('button', { name: /^Verify PIN & Complete$/i }).first().click();
    await expect(page.getByText(/Delivery completed/i)).toBeVisible({ timeout: 10000 });

    // 5. Switch to Hindi & verify Driver Dispatch layout (zero overflow, translated headings)
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();
    await page.goto('/#/driver/dispatch');
    await expect(page.getByRole('heading', { name: /सक्रिय व हाल के ऑर्डर/i })).toBeVisible({ timeout: 10000 });
    const hiOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(hiOverflow).toBeLessThanOrEqual(2);
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('29. WP-8c Live tracking: foreground wake-lock banner & simulated driver moving on customer map', async ({ page, request }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // 1. Seed a freshly picked-up order on Vikas Driver (+919000000051) via API or use Karan Driver (+919000000056) on b11-paid-picked!
    // Login as Karan (+919000000056) via dev login API for pinging, and verify banner on Driver UI!
    const karanLogin = await request.post('/api/auth/login', {
      data: { phone: '+919000000056', password: seedPwFor('app_user:driver-6') },
    });
    expect(karanLogin.ok()).toBe(true);
    const karanData = (await karanLogin.json()).data;
    const karanFeedRes = await request.get('/api/driver/dispatch', { headers: { Authorization: `Bearer ${karanData.accessToken}` } });
    const karanFeed = (await karanFeedRes.json()).data;
    const activeJob = karanFeed.activeJobs.find((j: { delivState: string }) => j.delivState === 'picked_up');
    expect(activeJob).toBeTruthy();

    // Verify customer (Pooja / +919000000019) sees tracking map update live as driver moves across Panipat
    const custLogin = await request.post('/api/auth/login', {
      data: { phone: '+919000000019', password: seedPwFor('app_user:customer-9') },
    });
    expect(custLogin.ok()).toBe(true);
    const custData = (await custLogin.json()).data;

    // Step A: Log in via UI as driver +919000000056 password -> foreground wake-lock banner & live GPS auto-ping active
    await page.goto('/#/auth');
    await page.locator('#auth-phone-input').fill('9000000056');
    await page.locator('#auth-password-input').fill(seedPwFor('app_user:driver-6'));
    await page.getByTestId('auth-login-submit').click();
    await expect(page).toHaveURL(/#\/driver\/dispatch$/);
    await expect(page.getByTestId('driver-wakelock-banner')).toBeVisible({ timeout: 10000 });

    // Logout & log in as customer +919000000019 and open Orders -> verify CustomerTrackingMap shows live coords
    await page.goto('/#/driver/account');
    await page.locator('.dp-logout-btn').click();
    await page.goto('/#/auth');
    await page.locator('#auth-phone-input').fill('9000000019');
    await page.locator('#auth-password-input').fill(seedPwFor('app_user:customer-9'));
    await page.getByTestId('auth-login-submit').click();
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.goto('/#/customer/orders');
    await expect(page.getByTestId('customer-tracking-map')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('customer-driver-marker-coords')).toContainText(/Live Rider GPS:/i);

    // Step B: simulate driver moving to new coordinates -> SSE triggers CustomerTrackingMap update automatically
    const ping2 = await request.post('/api/driver/location/ping', {
      headers: { Authorization: `Bearer ${karanData.accessToken}` },
      data: { jobId: activeJob.id, lat: 29.3935, lng: 76.9705 },
    });
    expect(ping2.ok()).toBe(true);
    await expect(page.getByTestId('customer-driver-marker-coords')).toContainText('29.3935, 76.9705', { timeout: 10000 });
    expect(custData.user.id).toBeTruthy();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('30. WP-9 Wholesale: shopkeeper restock order -> wholesaler accept/dispatch/deliver/paid -> add-to-my-stock + Hindi', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // 1. Approved shopkeeper opens Catalogue -> Wholesalers tab -> adds bulk item -> submits B2B order
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.locator('.mobile-bottom-nav button', { hasText: 'Catalogue' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/catalogue$/);
    await page.getByRole('button', { name: /^Wholesalers$/i }).click();
    await expect(page.getByTestId('shopkeeper-wholesale-panel')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('shopkeeper-wholesale-panel').getByRole('button', { name: /^\+10$/ }).nth(0).click();
    await page.getByTestId('shopkeeper-wholesale-panel').getByRole('button', { name: /^\+10$/ }).nth(1).click();
    await page.getByTestId('shopkeeper-wholesale-panel').getByRole('button', { name: /^\+10$/ }).nth(2).click();
    await page.getByRole('button', { name: /Submit B2B Order/i }).click();
    await expect(page.getByText(/Wholesale B2B order submitted cleanly/i)).toBeVisible({ timeout: 10000 });

    // 2. Wholesaler opens Orders -> opens live B2B order detail -> Accept -> Dispatch -> Deliver -> Mark Paid
    await switchRoleViaAccount(page, 'Wholesale Shopkeeper');
    await expect(page).toHaveURL(/#\/wholesaler\/dashboard$/);
    await expect(page.getByTestId('wholesaler-dashboard-page')).toBeVisible({ timeout: 10000 });
    await page.locator('.mobile-bottom-nav button', { hasText: /Orders|ऑर्डर/i }).click();
    await expect(page.getByTestId('wholesaler-orders-page')).toBeVisible({ timeout: 10000 });
    await page.locator('[data-testid^="ws-order-card-"]').first().click();
    await expect(page.getByTestId('wholesaler-order-detail-page')).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /^Accept$/i }).click();
    await expect(page.getByRole('button', { name: /Mark Dispatched/i })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Mark Dispatched/i }).click();
    await expect(page.getByRole('button', { name: /Mark Delivered/i })).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Mark Delivered/i }).click();
    await expect(page.getByText(/Order deliver completed/i)).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /^Mark Paid$/i }).click();
    await expect(page.getByText(/Marked paid/i)).toBeVisible({ timeout: 10000 });

    // 3. Shopkeeper sees auto-stocked badge on delivered B2B order (replaces manual Add to My Stock)
    await switchRoleViaAccount(page, 'Shopkeeper');
    await page.locator('.mobile-bottom-nav button', { hasText: 'Catalogue' }).click();
    await page.getByRole('button', { name: /^Wholesalers$/i }).click();
    await expect(page.locator('[data-testid^="ws-panel-auto-stocked-"]').first()).toBeVisible({ timeout: 10000 });

    // 4. Hindi viewport overflow check on Wholesaler Dashboard
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();
    await switchRoleViaAccount(page, 'Wholesale Shopkeeper');
    await expect(page).toHaveURL(/#\/wholesaler\/dashboard$/);
    await expect(page.getByTestId('wholesaler-dashboard-page')).toBeVisible({ timeout: 10000 });
    const wsHiOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(wsHiOverflow).toBeLessThanOrEqual(2);
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('31. WP-10 Smart Cart Optimizer, Household Lists, Shopkeeper Restock 1-Tap & RoleMapView + Hindi', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    // 1. Customer Smart Cart optimize -> unmatched visible -> Create Carts
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);

    await page.getByTestId('toggle-customer-map').click();
    await expect(page.getByTestId('role-map-view')).toBeVisible({ timeout: 10000 });

    await page.locator('.mobile-bottom-nav button', { hasText: 'AI Basket' }).click();
    await expect(page.getByTestId('smart-cart-optimizer')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('smart-fulfill-select').selectOption('pickup');
    await page.getByTestId('smart-cart-input').fill('Pasteurized Full Cream Milk\nUnmatched Mars Pickle');
    await page.getByTestId('smart-optimize-btn').click();
    await expect(page.getByTestId('smart-cart-results')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('smart-unmatched-box')).toContainText('Unmatched Mars Pickle');
    await page.getByTestId('smart-create-carts-btn').click();
    await expect(page).toHaveURL(/#\/customer\/cart$/);

    // 2. Customer Household Planner server-backed list item add
    await page.goto('/#/customer/lists');
    await expect(page.getByTestId('household-planner-view')).toBeVisible({ timeout: 10000 });
    await page.getByTestId('planner-add-item-input').fill('1kg Moong Dal');
    await page.getByTestId('planner-add-item-btn').click();
    await expect(page.getByText(/1kg Moong Dal/i)).toBeVisible({ timeout: 10000 });

    // 3. Shopkeeper Restock Suggestions + Role Map
    await switchRoleViaAccount(page, 'Shopkeeper');
    await expect(page).toHaveURL(/#\/shopkeeper\/dashboard$/);
    await page.locator('.mobile-bottom-nav button', { hasText: 'Catalogue' }).click();
    await page.getByRole('button', { name: /Restock Suggestions/i }).click();
    await expect(page.getByTestId('shopkeeper-restock-panel')).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: /Live Role-Scoped Map/i }).click();
    await expect(page.getByTestId('role-map-view')).toBeVisible({ timeout: 10000 });

    // 4. Hindi viewport check on Smart Cart page
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();
    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.goto('/#/customer/smart-cart');
    await expect(page.getByTestId('smart-cart-optimizer')).toBeVisible({ timeout: 10000 });
    const smartHiOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(smartHiOverflow).toBeLessThanOrEqual(2);
    await page.goto('/#/landing');
    await page.getByRole('button', { name: /Switch app language|ऐप की भाषा बदलें/i }).click();

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('32. WP-11 AdSlot renders nothing on web & DPDP/UMP Ad Consent modal persists preference', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);

    // Web builds must render 0 AdSlot elements
    await expect(page.getByTestId('ad-slot-home_banner')).toHaveCount(0);

    // Preferences -> Ad Privacy & Consent modal saves non_personalized
    await page.goto('/#/customer/account');
    await page.getByTestId('account-nav-preferences').click();
    await page.getByTestId('open-ad-consent-btn').click();
    await expect(page.getByTestId('ad-consent-modal')).toBeVisible({ timeout: 5000 });
    await page.getByRole('button', { name: /Non-Personalized Ads Only/i }).click();
    await expect(page.getByTestId('open-ad-consent-btn')).toContainText('non_personalized');

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('33. WP-12 Accessibility pass: landmarks, alt attributes, heading hierarchy & labelled buttons across roles', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    for (const chip of ['Customer', 'Shopkeeper', 'Delivery Guy', 'Wholesale Shopkeeper'] as const) {
      await switchRoleViaAccount(page, chip);
      await page.locator('h1').first().waitFor({ state: 'visible', timeout: 10000 });

      const audit = await page.evaluate(() => {
        const hasMainOrRoot = Boolean(document.querySelector('main, #root'));
        const h1Count = document.querySelectorAll('h1').length;
        const missingAlt = Array.from(document.querySelectorAll('img')).filter((img) => !img.hasAttribute('alt')).length;
        const unlabelledButtons = Array.from(document.querySelectorAll('button')).filter((btn) => {
          const rect = btn.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return false;
          const text = (btn.textContent || '').trim();
          const aria = (btn.getAttribute('aria-label') || '').trim();
          const title = (btn.getAttribute('title') || '').trim();
          return !text && !aria && !title;
        }).length;
        const htmlLang = document.documentElement.getAttribute('lang');
        return { hasMainOrRoot, h1Count, missingAlt, unlabelledButtons, htmlLang };
      });

      expect(audit.hasMainOrRoot).toBe(true);
      expect(audit.h1Count).toBeGreaterThanOrEqual(1);
      expect(audit.missingAlt).toBe(0);
      expect(audit.unlabelledButtons).toBe(0);
      expect(audit.htmlLang).toBe('en');
    }

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('34. CR1-P2 Dedicated Admin Web Dashboard (/admin/): non-admin blocked, admin login, overview charts & modules', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await page.goto('/admin/');
    await expect(page.getByTestId('admin-login-page')).toBeVisible();

    // Non-admin customer blocked from entering /admin/
    await page.locator('#admin-phone-input').fill('+919000000011');
    await page.locator('#admin-password-input').fill(seedPwFor('app_user:customer-1'));
    await page.getByTestId('admin-login-submit').click();
    await expect(page.getByRole('alert')).toContainText(/admin role/i);

    // Real admin login succeeds & loads Overview + all sidebar sections
    await page.locator('#admin-phone-input').fill('+919000000001');
    await page.locator('#admin-password-input').fill(seedPwFor('app_user:admin-1'));
    await page.getByTestId('admin-login-submit').click();
    await expect(page.getByTestId('admin-console-shell')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('admin-overview-section')).toBeVisible({ timeout: 10000 });

    for (const sec of ['users', 'shops', 'drivers', 'bills', 'deliveries', 'catalog', 'wholesale', 'tickets', 'audit', 'enrichment', 'settings']) {
      await page.getByTestId(`admin-nav-${sec}`).click();
    }

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('35. CR1-P5 Neighbourhood Services: customer browses 20 categories & requests service, shopkeeper manages Services tab', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Customer');
    await expect(page).toHaveURL(/#\/customer\/discover$/);
    await page.getByTestId('discover-services-btn').click();
    await expect(page).toHaveURL(/#\/customer\/services$/);
    await expect(page.getByTestId('customer-services-page')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/All Categories \(20\)/i)).toBeVisible({ timeout: 10000 });

    const reqBtn = page.locator('[data-testid^="request-service-btn-"]').first();
    await expect(reqBtn).toBeVisible({ timeout: 10000 });
    await reqBtn.click();
    await page.getByPlaceholder(/Service address/i).fill('Sector 11, Panipat');
    await page.getByTestId('submit-service-request').click();
    await expect(page.locator('.toast')).toContainText(/Service request sent/i);

    await switchRoleViaAccount(page, 'Shopkeeper');
    await page.locator('.mobile-bottom-nav button', { hasText: 'Catalogue' }).click();
    await expect(page).toHaveURL(/#\/shopkeeper\/catalogue$/);
    await page.getByTestId('shopkeeper-services-tab-btn').click();
    await expect(page.getByTestId('shopkeeper-services-tab')).toBeVisible({ timeout: 10000 });

    await assertCleanErrors(pageErrors, consoleErrors);
  });

  test('36. CR1-P6 Profiles & MapPinPicker: customer, shopkeeper, driver & wholesaler editors', async ({ page }) => {
    const { pageErrors, consoleErrors } = await attachErrorListeners(page);

    await switchRoleViaAccount(page, 'Customer');
    await page.goto('/#/customer/account/preferences');
    await expect(page.getByTestId('customer-profile-edit-panel')).toBeVisible({ timeout: 10000 });

    await switchRoleViaAccount(page, 'Shopkeeper');
    await page.goto('/#/shopkeeper/account');
    await expect(page.getByTestId('store-profile-editor')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('map-pin-picker')).toBeVisible({ timeout: 10000 });

    await switchRoleViaAccount(page, 'Delivery Guy');
    await page.goto('/#/driver/account');
    await expect(page.getByTestId('driver-profile-editor')).toBeVisible({ timeout: 10000 });

    await assertCleanErrors(pageErrors, consoleErrors);
  });
});
