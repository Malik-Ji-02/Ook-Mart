import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import enDict from '../../src/i18n/en.json';
import hiDict from '../../src/i18n/hi.json';
import { formatIstDate, formatRupees, formatRupeesFromPaise } from '../../src/i18n/format.js';
import { normalizeLocale, translate, type TranslationKey } from '../../src/i18n/I18nContext.js';

function extractPlaceholders(str: string): string[] {
  return Array.from(str.matchAll(/\{\{(\w+)\}\}/g), (m) => m[1]).sort();
}

test('1. en.json and hi.json have identical keys, non-empty strings, and matching placeholders', () => {
  const enKeys = Object.keys(enDict).sort();
  const hiKeys = Object.keys(hiDict).sort();

  assert.deepEqual(hiKeys, enKeys, 'Mismatch between en.json and hi.json translation keys');

  for (const key of enKeys as TranslationKey[]) {
    const enVal = enDict[key];
    const hiVal = hiDict[key];
    assert.equal(typeof enVal, 'string', `en key ${key} must be a string`);
    assert.equal(typeof hiVal, 'string', `hi key ${key} must be a string`);
    assert.ok(enVal.trim().length > 0, `en key ${key} must be non-empty`);
    assert.ok(hiVal.trim().length > 0, `hi key ${key} must be non-empty`);
    assert.deepEqual(
      extractPlaceholders(hiVal),
      extractPlaceholders(enVal),
      `Placeholder mismatch for key "${key}"`,
    );
  }
});

test('2. translate() falls back to English when a key is missing in target dictionary', () => {
  const partialDicts = {
    en: { 'auth.loginTab': 'Log In', 'auth.sentToPhone': 'Sent to +91 {{digits}}' },
    hi: { 'auth.loginTab': 'लॉग इन' },
  };
  assert.equal(translate('hi', 'auth.loginTab', undefined, partialDicts), 'लॉग इन');
  assert.equal(
    translate('hi', 'auth.sentToPhone', { digits: '9876543210' }, partialDicts),
    'Sent to +91 9876543210',
  );
});

test('3. Rupee & IST Intl formatters work identically across en and hi locales', () => {
  assert.equal(formatRupeesFromPaise(19900, 'en'), '₹199');
  assert.equal(formatRupeesFromPaise(19950, 'en'), '₹199.50');
  assert.ok(formatRupees(24580, 'hi').includes('24,580'));

  const istEn = formatIstDate('2026-12-07T03:30:00Z', 'en', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  assert.ok(istEn.includes('07') && istEn.includes('2026'), `Unexpected IST format: ${istEn}`);
  assert.ok(/09:00/i.test(istEn), `UTC 03:30 must format as 09:00 AM IST, got ${istEn}`);

  assert.equal(normalizeLocale('hi-IN'), 'hi');
  assert.equal(normalizeLocale('en-IN'), 'en');
  assert.equal(normalizeLocale(undefined), 'en');
});

test('4. Migrated TSX source files never render raw dotted translation keys', () => {
  const migratedFiles = [
    'src/shared/LandingPage.tsx',
    'src/shared/AuthPage.tsx',
    'src/shared/MobileHeader.tsx',
    'src/shared/MobileBottomNav.tsx',
    'src/app/AppShell.tsx',
    'src/shared/AppModals.tsx',
    'src/roles/customer/pages/CustomerDiscoverPage.tsx',
    'src/roles/customer/pages/CustomerShopDetailPage.tsx',
    'src/roles/customer/components/ShopCardsGrid.tsx',
    'src/shared/ProductCardsGrid.tsx',
    'src/roles/shopkeeper/pages/ShopkeeperDashboardPage.tsx',
    'src/roles/shopkeeper/pages/ShopkeeperProfilePage.tsx',
    'src/roles/shopkeeper/components/AddProductModal.tsx',
  ];

  const validKeys = new Set(Object.keys(enDict));
  for (const rel of migratedFiles) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    // Check every t('...') literal references an existing key
    for (const match of src.matchAll(/\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g)) {
      const k = match[1];
      assert.ok(validKeys.has(k), `Unknown translation key "${k}" referenced in ${rel}`);
    }
  }
});
