import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { deriveSeedPassword } from '../../server/services/passwordService';
import { uuidV5 } from '../../scripts/seed/prng';
import { installDeterministicHarness } from '../smoke/networkStubs';

const SEED_SECRET = process.env.SEED_PASSWORD_SECRET || 'test-seed-password-secret-at-least-32-chars';
const CAPTURE_P0 = process.env.CAPTURE_P0_SCREENS === '1';

function deriveSeedPasswordForUser(userKey: string): string {
  return deriveSeedPassword(uuidV5(userKey), SEED_SECRET);
}

function readRoleRoutesFromSource(): Record<'customer' | 'shopkeeper' | 'driver' | 'wholesaler', string[]> {
  const src = fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'MainRoleRoutes.tsx'), 'utf8');
  const routeRe = /<Route\s+path="([^"]+)"/g;
  const map: Record<'customer' | 'shopkeeper' | 'driver' | 'wholesaler', string[]> = {
    customer: [],
    shopkeeper: [],
    driver: [],
    wholesaler: [],
  };
  let m: RegExpExecArray | null;
  while ((m = routeRe.exec(src)) !== null) {
    const p = m[1];
    if (p.includes(':')) continue;
    for (const r of ['customer', 'shopkeeper', 'driver', 'wholesaler'] as const) {
      if (p.startsWith(`/${r}/`) && !map[r].includes(p)) map[r].push(p);
    }
  }
  return map;
}

const ADMIN_SECTIONS = [
  'overview',
  'users',
  'shops',
  'drivers',
  'applications',
  'catalog',
  'bills',
  'deliveries',
  'wholesale',
  'audit',
  'settings',
  'system',
  'tickets',
  'services',
];

interface RuleFinding {
  screen: string;
  viewport: string;
  locale: string;
  failures: string[];
}

async function loginRoleContext(
  browser: Browser,
  phone: string,
  userKey: string,
  role: 'customer' | 'shopkeeper' | 'driver' | 'wholesaler',
  viewport: { width: number; height: number },
  locale: 'en' | 'hi',
) {
  const context = await browser.newContext({ viewport });
  await context.addInitScript((loc) => {
    localStorage.setItem('ookmart_locale', loc);
  }, locale);
  const page = await context.newPage();
  await installDeterministicHarness(page, context);
  await page.goto('/#/auth');
  await page.getByTestId('auth-phone-input').fill(phone);
  await page.getByTestId('auth-password-input').fill(deriveSeedPasswordForUser(userKey));
  await page.getByTestId('auth-login-submit').click();
  await expect(page).not.toHaveURL(/#\/auth$/, { timeout: 10000 });
  if (role !== 'customer') {
    await page.evaluate(async (r) => {
      const token = sessionStorage.getItem('ook_access_token');
      const res = await fetch('/api/auth/switch-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ role: r }),
      });
      const j = await res.json();
      if (j?.data?.accessToken) {
        sessionStorage.setItem('ook_access_token', j.data.accessToken);
        sessionStorage.setItem('ook_active_role', r);
      }
    }, role);
    await page.goto(role === 'wholesaler' ? '/#/wholesaler/dashboard' : role === 'driver' ? '/#/driver/dispatch' : '/#/shopkeeper/dashboard');
    await page.reload({ waitUntil: 'domcontentloaded' });
  }
  return { context, page };
}

async function auditCurrentPage(page: Page, screen: string, consoleErrors: string[], scopeSelector?: string): Promise<string[]> {
  const fails: string[] = [];

  // R1-R5, R9, R10 DOM checks
  const domReport = await page.evaluate((sel) => {
    const root: ParentNode = sel ? document.querySelector(sel) || document : document;
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    const inputsBad: string[] = [];
    for (const el of Array.from(root.querySelectorAll('input, select, textarea'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if ((el as HTMLInputElement).type === 'checkbox' || (el as HTMLInputElement).type === 'radio' || (el as HTMLInputElement).type === 'file') continue;
      const cs = getComputedStyle(el);
      const fsPx = parseFloat(cs.fontSize || '0');
      const borderW = parseFloat(cs.borderTopWidth || '0') + parseFloat(cs.borderBottomWidth || '0');
      const pad = parseFloat(cs.paddingLeft || '0') + parseFloat(cs.paddingRight || '0');
      if (r.height < 42 || fsPx < 15.5 || borderW < 0.5 || pad < 2) {
        inputsBad.push(`${el.tagName.toLowerCase()}(h=${Math.round(r.height)},fs=${fsPx},b=${borderW},p=${pad})`);
      }
    }

    const buttonsBad: string[] = [];
    const nav = document.querySelector('.mobile-bottom-nav, .sticky-action-bar');
    const navRect = nav ? nav.getBoundingClientRect() : null;
    for (const btn of Array.from(root.querySelectorAll('button'))) {
      const r = btn.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (btn.closest('.leaflet-control-container')) continue;
      const cs = getComputedStyle(btn);
      if (r.height < 40 && !btn.classList.contains('text-button') && !btn.classList.contains('pill')) {
        buttonsBad.push(`${(btn.textContent || '').trim().slice(0, 18)}(h=${Math.round(r.height)},px=${Math.round(parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight))})`);
      }
      if (navRect && !btn.closest('.mobile-bottom-nav') && !btn.closest('.sticky-action-bar')) {
        const overlaps = !(r.right <= navRect.left || r.left >= navRect.right || r.bottom <= navRect.top || r.top >= navRect.bottom);
        const totalDocH = Math.max(
          document.documentElement.scrollHeight,
          document.body.scrollHeight,
          (document.querySelector('.app') as HTMLElement | null)?.scrollHeight || 0,
        );
        const spaceBelowBtn = totalDocH - (window.scrollY + r.bottom);
        if (overlaps && spaceBelowBtn < navRect.height - 2 && (btn.classList.contains('primary') || btn.type === 'submit')) {
          buttonsBad.push(`covered:${(btn.textContent || '').trim().slice(0, 18)}`);
        }
      }
    }

    const bodyText = document.body.innerText || '';
    const badText: string[] = [];
    for (const pat of [/\bundefined\b/, /\bNaN\b/, /\[object Object\]/, /\bbps\b/i, /\bOOKBIZ:/, /Lorem ipsum/i]) {
      if (pat.test(bodyText)) badText.push(pat.source);
    }

    const imgsBad: string[] = [];
    for (const img of Array.from(root.querySelectorAll('img'))) {
      const r = img.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (!img.getAttribute('alt') && img.getAttribute('alt') !== '') imgsBad.push('missing-alt');
    }

    return { docOverflow, inputsBad: inputsBad.slice(0, 4), buttonsBad: buttonsBad.slice(0, 4), badText, imgsBad };
  }, scopeSelector);

  if (domReport.docOverflow) fails.push('R1:horizontal-overflow');
  if (domReport.inputsBad.length > 0) fails.push(`R2:inputs(${domReport.inputsBad.join(',')})`);
  if (domReport.buttonsBad.length > 0) fails.push(`R3/R5:buttons(${domReport.buttonsBad.join(',')})`);
  if (domReport.badText.length > 0) fails.push(`R9:jargon(${domReport.badText.join(',')})`);
  if (domReport.imgsBad.length > 0) fails.push(`R10:images(${domReport.imgsBad.join(',')})`);
  if (consoleErrors.length > 0) fails.push(`R8:console(${consoleErrors.length})`);

  // R7 axe-core (serious/critical)
  const axeBuilder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']);
  if (scopeSelector) axeBuilder.include(scopeSelector);
  const axe = await axeBuilder.analyze();
  const severe = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  if (severe.length > 0) {
    fails.push(`R7:axe(${severe.map((s) => `${s.id}[${s.nodes.map((n) => n.target.join(' ')).slice(0, 2).join(',')}]`).join(';')})`);
  }

  return fails;
}

const specs: Array<{
  name: string;
  phone: string;
  key: string;
  role: 'customer' | 'shopkeeper' | 'driver' | 'wholesaler';
  viewports: Array<[number, number]>;
  locales: Array<'en' | 'hi'>;
}> = [
  { name: 'customer', phone: '+919000000011', key: 'app_user:customer-1', role: 'customer', viewports: [[390, 844]], locales: ['en', 'hi'] },
  { name: 'shopkeeper', phone: '+919000000031', key: 'app_user:retail-owner-1', role: 'shopkeeper', viewports: [[360, 740], [390, 844], [430, 932]], locales: ['en', 'hi'] },
  { name: 'wholesaler', phone: '+919000000041', key: 'app_user:ws-owner-1', role: 'wholesaler', viewports: [[360, 740], [390, 844], [430, 932]], locales: ['en', 'hi'] },
  { name: 'driver', phone: '+919000000051', key: 'app_user:driver-1', role: 'driver', viewports: [[390, 844]], locales: ['en'] },
];

const allFindings: RuleFinding[] = [];

for (const s of specs) {
  test(`UI Audit — ${s.name}`, async ({ browser }) => {
    const roleRoutes = readRoleRoutesFromSource();
    const allowFailures = process.env.UI_AUDIT_ALLOW_FAIL === '1';
    const roleFindings: RuleFinding[] = [];

    for (const loc of s.locales) {
      for (const [w, h] of s.viewports) {
        const { context, page } = await loginRoleContext(browser, s.phone, s.key, s.role, { width: w, height: h }, loc);
        const consoleErrors: string[] = [];
        page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

        for (const route of roleRoutes[s.role]) {
          await page.goto(`/#${route}`);
          await page.waitForTimeout(120);
          const fails = await auditCurrentPage(page, route, consoleErrors);
          roleFindings.push({ screen: route, viewport: `${w}x${h}`, locale: loc, failures: fails });
          allFindings.push({ screen: route, viewport: `${w}x${h}`, locale: loc, failures: fails });

          if (CAPTURE_P0 && w === 390 && loc === 'en') {
            fs.mkdirSync(path.join(process.cwd(), 'docs', 'screens', 'ui-p0'), { recursive: true });
            if (route === '/shopkeeper/catalogue') {
              await page.screenshot({ path: 'docs/screens/ui-p0/before-d6-d8-shopkeeper-catalogue.png' });
              const editBtn = page.locator('[data-testid^="edit-inv-"]').first();
              if (await editBtn.count()) {
                await editBtn.click();
                await page.waitForTimeout(200);
                await page.screenshot({ path: 'docs/screens/ui-p0/before-d1-edit-modal.png' });
              }
            }
            if (route === '/wholesaler/dashboard') {
              await page.screenshot({ path: 'docs/screens/ui-p0/before-d3-d5-wholesaler-dashboard.png' });
            }
            if (route === '/wholesaler/create-bill') {
              await page.screenshot({ path: 'docs/screens/ui-p0/before-d2-wholesaler-create-bill.png' });
            }
            if (route === '/wholesaler/catalogue') {
              await page.screenshot({ path: 'docs/screens/ui-p0/before-d4-wholesaler-catalogue.png' });
            }
          }
        }
        await context.close();
      }
    }

    const failedRows = roleFindings.filter((f) => f.failures.length > 0);
    console.log(`[test:ui-audit:${s.name}] Audited ${roleFindings.length} checks; ${failedRows.length} with violations.`);
    for (const f of failedRows.slice(0, 6)) {
      console.log(`  - ${f.screen} (${f.viewport} ${f.locale}): ${f.failures.join('; ')}`);
    }
    if (!allowFailures && failedRows.length > 0) {
      const summary = failedRows.slice(0, 10).map((f) => `${f.screen} (${f.viewport} ${f.locale}): ${f.failures.join('; ')}`).join('\n');
      expect(failedRows.length, `UI audit violations in ${s.name}:\n${summary}`).toBe(0);
    }
  });
}

test('UI Audit — admin', async ({ browser }) => {
  const allowFailures = process.env.UI_AUDIT_ALLOW_FAIL === '1';
  const adminFindings: RuleFinding[] = [];
  const screenDir = path.join(process.cwd(), 'docs', 'screens', 'ui-p6');
  fs.mkdirSync(screenDir, { recursive: true });
  for (const [w, h] of [[1280, 800], [1024, 768], [390, 844]] as Array<[number, number]>) {
    const context = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await context.newPage();
    await installDeterministicHarness(page, context);
    const consoleErrors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    await page.goto('/admin/');
    await page.locator('#admin-phone-input').fill('+919000000001');
    await page.locator('#admin-password-input').fill(deriveSeedPasswordForUser('app_user:admin-1'));
    await page.getByRole('button', { name: /Sign In|Log In/i }).click();
    await expect(page.getByTestId('admin-nav-overview')).toBeVisible({ timeout: 10000 });
    const sections = w === 390 ? ['overview'] : ADMIN_SECTIONS;
    for (const sec of sections) {
      const btn = page.getByTestId(`admin-nav-${sec}`);
      if (await btn.count()) {
        await btn.click();
        await page.waitForTimeout(120);
        if (sec === 'overview' && (w === 1280 || w === 390)) {
          await page.screenshot({ path: path.join(screenDir, `after-admin-overview-${w}.png`) });
        }
        const fails = await auditCurrentPage(page, `/admin/${sec}`, consoleErrors);
        const row = { screen: `/admin/${sec}`, viewport: `${w}x${h}`, locale: 'en', failures: fails };
        adminFindings.push(row);
        allFindings.push(row);
      }
    }
    await context.close();
  }

  const reportOut = path.join(process.cwd(), 'docs', 'UI_AUDIT_REPORT.json');
  fs.writeFileSync(reportOut, JSON.stringify({ generatedUtc: new Date().toISOString(), totalChecks: allFindings.length, findings: allFindings }, null, 2));

  const failedRows = adminFindings.filter((f) => f.failures.length > 0);
  console.log(`[test:ui-audit:admin] Audited ${adminFindings.length} checks; ${failedRows.length} with violations.`);
  if (!allowFailures && failedRows.length > 0) {
    const summary = failedRows.slice(0, 10).map((f) => `${f.screen} (${f.viewport}): ${f.failures.join('; ')}`).join('\n');
    expect(failedRows.length, `UI audit violations in admin:\n${summary}`).toBe(0);
  }
});

test('UI Audit — Dev UI Gallery', async ({ browser }) => {
  for (const [w, h] of [[360, 740], [390, 844]] as Array<[number, number]>) {
    const context = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await context.newPage();
    await installDeterministicHarness(page, context);
    const consoleErrors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    await page.goto('/#/dev/ui-gallery');
    await expect(page.getByTestId('ui-gallery-page')).toBeVisible({ timeout: 10000 });
    const fails = await auditCurrentPage(page, '/dev/ui-gallery', consoleErrors, '[data-testid="ui-gallery-page"]');
    expect(fails, `UI Gallery failed R1-R10 at ${w}x${h}: ${fails.join('; ')}`).toEqual([]);
    await context.close();
  }
});

test('UI Audit — U2 Modals (R6 + D1 390px)', async ({ browser }) => {
  const { context, page } = await loginRoleContext(
    browser,
    '+919000000031',
    'app_user:retail-owner-1',
    'shopkeeper',
    { width: 390, height: 844 },
    'en',
  );
  await page.goto('/#/shopkeeper/catalogue');
  const editBtn = page.locator('[data-testid^="edit-inv-"]').first();
  await expect(editBtn).toBeVisible({ timeout: 10000 });
  await editBtn.click();

  const modal = page.getByTestId('inventory-edit-modal');
  await expect(modal).toBeVisible({ timeout: 5000 });
  const box = await modal.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390.5);
  expect(box!.height).toBeLessThanOrEqual(844);

  const modalText = (await modal.textContent()) || '';
  expect(modalText).not.toMatch(/\bbps\b/i);

  const screenDir = path.join(process.cwd(), 'docs', 'screens', 'ui-p2');
  fs.mkdirSync(screenDir, { recursive: true });
  await page.screenshot({ path: path.join(screenDir, 'after-d1-edit-modal.png') });
  const beforeSrc = path.join(process.cwd(), 'docs', 'screens', 'ui-p0', 'before-d1-edit-modal.png');
  const beforeDst = path.join(screenDir, 'before-d1-edit-modal.png');
  if (fs.existsSync(beforeSrc) && !fs.existsSync(beforeDst)) {
    fs.copyFileSync(beforeSrc, beforeDst);
  }

  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden({ timeout: 3000 });

  await context.close();
});

test('UI Audit — U3 Role Shells & Business Header (D5 + 7d GPS dismiss)', async ({ browser }) => {
  const screenDir = path.join(process.cwd(), 'docs', 'screens', 'ui-p3');
  fs.mkdirSync(screenDir, { recursive: true });

  // 1. Wholesaler header must NOT show customer chrome (20-30 min, Search for milk, Store location, GPS banner)
  {
    const { context, page } = await loginRoleContext(
      browser,
      '+919000000041',
      'app_user:ws-owner-1',
      'wholesaler',
      { width: 390, height: 844 },
      'en',
    );
    await page.goto('/#/wholesaler/dashboard');
    await expect(page.getByTestId('business-header-pill')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.mobile-location')).toHaveCount(0);
    await expect(page.locator('.mobile-search')).toHaveCount(0);
    await expect(page.getByTestId('gps-permission-banner')).toHaveCount(0);
    await page.screenshot({ path: path.join(screenDir, 'after-d5-wholesaler-header.png') });
    const beforeWs = path.join(process.cwd(), 'docs', 'screens', 'ui-p0', 'before-d3-d5-wholesaler-dashboard.png');
    if (fs.existsSync(beforeWs)) fs.copyFileSync(beforeWs, path.join(screenDir, 'before-d5-wholesaler-header.png'));
    await context.close();
  }

  // 2. Shopkeeper header must NOT show customer chrome
  {
    const { context, page } = await loginRoleContext(
      browser,
      '+919000000031',
      'app_user:retail-owner-1',
      'shopkeeper',
      { width: 390, height: 844 },
      'en',
    );
    await page.goto('/#/shopkeeper/catalogue');
    await expect(page.getByTestId('business-header-pill')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.mobile-location')).toHaveCount(0);
    await expect(page.locator('.mobile-search')).toHaveCount(0);
    await expect(page.getByTestId('gps-permission-banner')).toHaveCount(0);
    await page.screenshot({ path: path.join(screenDir, 'after-d5-shopkeeper-header.png') });
    await context.close();
  }

  // 3. Customer GPS banner is dismissible and stays hidden on reload (7d)
  {
    const { context, page } = await loginRoleContext(
      browser,
      '+919000000011',
      'app_user:customer-1',
      'customer',
      { width: 390, height: 844 },
      'en',
    );
    await page.goto('/#/customer/home');
    const banner = page.getByTestId('gps-permission-banner');
    await expect(banner).toBeVisible({ timeout: 10000 });
    await page.getByTestId('gps-banner-dismiss').click();
    await expect(banner).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.mobile-location')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('gps-permission-banner')).toHaveCount(0);
    await context.close();
  }
});

test('UI Audit — U4 Create-Bill Wizards (D2 390px + Shopkeeper)', async ({ browser }) => {
  const screenDir = path.join(process.cwd(), 'docs', 'screens', 'ui-p4');
  fs.mkdirSync(screenDir, { recursive: true });

  // 1. Wholesaler 3-step create-bill wizard (D2)
  {
    const { context, page } = await loginRoleContext(
      browser,
      '+919000000041',
      'app_user:ws-owner-1',
      'wholesaler',
      { width: 390, height: 844 },
      'en',
    );
    const consoleErrors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

    await page.goto('/#/wholesaler/create-bill');
    await expect(page.getByTestId('wholesaler-create-bill-page')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-testid^="ws-bill-qty-"]').first()).toBeVisible({ timeout: 10000 });

    const step1Fails = await auditCurrentPage(page, '/wholesaler/create-bill#step1', consoleErrors);
    expect(step1Fails, `Wholesaler Create Bill step 1 failed R1-R10: ${step1Fails.join('; ')}`).toEqual([]);

    await page.screenshot({ path: path.join(screenDir, 'after-d2-wholesaler-create-bill.png') });
    const beforeD2 = path.join(process.cwd(), 'docs', 'screens', 'ui-p0', 'before-d2-wholesaler-create-bill.png');
    if (fs.existsSync(beforeD2)) fs.copyFileSync(beforeD2, path.join(screenDir, 'before-d2-wholesaler-create-bill.png'));

    await page.locator('[data-testid^="ws-bill-qty-"]').first().fill('1');
    await page.getByTestId('ws-wizard-next-buyer').click();
    await expect(page.getByTestId('ws-buyer-lookup-input')).toBeVisible({ timeout: 5000 });
    const step2Fails = await auditCurrentPage(page, '/wholesaler/create-bill#step2', consoleErrors);
    expect(step2Fails, `Wholesaler Create Bill step 2 failed R1-R10: ${step2Fails.join('; ')}`).toEqual([]);

    await page.getByTestId('ws-wizard-next-payment').click();
    await expect(page.getByTestId('ws-create-bill-submit')).toBeVisible({ timeout: 5000 });
    const step3Fails = await auditCurrentPage(page, '/wholesaler/create-bill#step3', consoleErrors);
    expect(step3Fails, `Wholesaler Create Bill step 3 failed R1-R10: ${step3Fails.join('; ')}`).toEqual([]);

    await context.close();
  }
});

test('UI Audit — U5 Dashboards & Catalogues (D3, D4, D6, D8 390px)', async ({ browser }) => {
  const screenDir = path.join(process.cwd(), 'docs', 'screens', 'ui-p5');
  fs.mkdirSync(screenDir, { recursive: true });

  // 1. D3: Wholesaler Dashboard KPIs + SVG chart + R1-R10
  {
    const { context, page } = await loginRoleContext(
      browser,
      '+919000000041',
      'app_user:ws-owner-1',
      'wholesaler',
      { width: 390, height: 844 },
      'en',
    );
    const consoleErrors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

    await page.goto('/#/wholesaler/dashboard');
    await expect(page.getByTestId('wholesaler-dashboard-page')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.ui-kpi-value').first()).toBeVisible({ timeout: 10000 });

    const dashFails = await auditCurrentPage(page, '/wholesaler/dashboard', consoleErrors);
    expect(dashFails, `Wholesaler Dashboard failed R1-R10: ${dashFails.join('; ')}`).toEqual([]);

    await page.screenshot({ path: path.join(screenDir, 'after-d3-wholesaler-dashboard.png') });
    const beforeD3 = path.join(process.cwd(), 'docs', 'screens', 'ui-p0', 'before-d3-d5-wholesaler-dashboard.png');
    if (fs.existsSync(beforeD3)) fs.copyFileSync(beforeD3, path.join(screenDir, 'before-d3-wholesaler-dashboard.png'));
    await context.close();
  }

  // 2. D4: Wholesaler Catalogue leaves loading and renders ErrorState + Retry when API fails
  {
    const { context, page } = await loginRoleContext(
      browser,
      '+919000000041',
      'app_user:ws-owner-1',
      'wholesaler',
      { width: 390, height: 844 },
      'en',
    );
    let shouldFail = true;
    await page.route('**/api/wholesale/me/dashboard', async (route) => {
      if (shouldFail) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Simulated server error' }) });
        return;
      }
      await route.continue();
    });

    await page.goto('/#/wholesaler/catalogue');
    await expect(page.getByTestId('wholesaler-catalogue-error')).toBeVisible({ timeout: 10000 });
    shouldFail = false;
    await page.getByRole('button', { name: /Retry/i }).click();
    await expect(page.getByTestId('wholesaler-catalogue-page')).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(screenDir, 'after-d4-wholesaler-catalogue.png') });
    const beforeD4 = path.join(process.cwd(), 'docs', 'screens', 'ui-p0', 'before-d4-wholesaler-catalogue.png');
    if (fs.existsSync(beforeD4)) fs.copyFileSync(beforeD4, path.join(screenDir, 'before-d4-wholesaler-catalogue.png'));
    await context.close();
  }

  // 3. D6 + D8: Shopkeeper Catalogue segmented control + 2-col tool grid + neutral monogram placeholders
  {
    const { context, page } = await loginRoleContext(
      browser,
      '+919000000031',
      'app_user:retail-owner-1',
      'shopkeeper',
      { width: 390, height: 844 },
      'en',
    );
    const consoleErrors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });

    await page.goto('/#/shopkeeper/catalogue');
    await expect(page.getByTestId('shopkeeper-tool-grid')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.ui-monogram-thumb').first()).toBeVisible({ timeout: 10000 });

    const catFails = await auditCurrentPage(page, '/shopkeeper/catalogue', consoleErrors);
    expect(catFails, `Shopkeeper Catalogue failed R1-R10: ${catFails.join('; ')}`).toEqual([]);

    await page.screenshot({ path: path.join(screenDir, 'after-d6-d8-shopkeeper-catalogue.png') });
    const beforeD6 = path.join(process.cwd(), 'docs', 'screens', 'ui-p0', 'before-d6-d8-shopkeeper-catalogue.png');
    if (fs.existsSync(beforeD6)) fs.copyFileSync(beforeD6, path.join(screenDir, 'before-d6-d8-shopkeeper-catalogue.png'));
    await context.close();
  }
});
