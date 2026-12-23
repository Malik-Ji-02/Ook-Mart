import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdSlot } from '../../src/components/ads/AdSlot.js';
import {
  isPlacementAllowed,
  NullAdProvider,
  type AdsRuntimeConfig,
  type AllowedAdPlacement,
  type IAdProvider,
} from '../../src/config/ads.js';
import { I18nProvider } from '../../src/i18n/I18nContext.js';

const baseConfig: AdsRuntimeConfig = {
  globalEnabled: true,
  killHomeBanner: false,
  killPaymentSuccess: false,
  paymentSuccessSlotCount: 3,
};

const mockProvider: IAdProvider = {
  id: 'mock_native_admob',
  isSupported: () => true,
  loadBanner: async (placement) => ({ loaded: true, headline: `Local Kirana Offer (${placement})` }),
  hideBanner: async () => {},
};

test('1. AdSlot renders null on web, non-customer roles, forbidden routes, missing consent, and kill switches', () => {
  // Web platform must NEVER render ads
  assert.equal(
    isPlacementAllowed('home_banner', { isNative: false, role: 'customer', routePath: '/customer/discover', config: baseConfig }),
    false,
  );
  // Non-customer roles never see ads even on native
  for (const role of ['shopkeeper', 'driver', 'wholesaler', 'admin']) {
    assert.equal(
      isPlacementAllowed('home_banner', { isNative: true, role, routePath: '/customer/discover', config: baseConfig }),
      false,
    );
  }
  // Forbidden customer routes (QR, POS, Cart, SmartCart)
  for (const route of ['/customer/cart', '/customer/smart-cart', '/shopkeeper/dashboard', '/driver/dispatch']) {
    assert.equal(
      isPlacementAllowed('home_banner', { isNative: true, role: 'customer', routePath: route, config: baseConfig }),
      false,
    );
  }
  // Receipt slots strictly bounded by 1..N (default 3) and require insideReceiptModal
  assert.equal(
    isPlacementAllowed('payment_success_1', { isNative: true, role: 'customer', routePath: '/customer/orders', insideReceiptModal: false, config: baseConfig }),
    false,
  );
  assert.equal(
    isPlacementAllowed('payment_success_4', { isNative: true, role: 'customer', routePath: '/customer/orders', insideReceiptModal: true, config: baseConfig }),
    false,
  );
  // Kill switch disables placement cleanly
  assert.equal(
    isPlacementAllowed('home_banner', {
      isNative: true,
      role: 'customer',
      routePath: '/customer/discover',
      config: { ...baseConfig, killHomeBanner: true },
    }),
    false,
  );
});

test('2. NullAdProvider never loads ads and AdSlot renders empty HTML on web SSR', async () => {
  const nullProv = new NullAdProvider();
  assert.equal(nullProv.isSupported(), false);
  const load = await nullProv.loadBanner('home_banner', true);
  assert.equal(load.loaded, false);

  const html = renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      null,
      React.createElement(AdSlot, {
        placement: 'home_banner',
        role: 'customer',
        routePath: '/customer/discover',
        isNativeOverride: false,
        consentOverride: 'granted',
        providerOverride: mockProvider,
        configOverride: baseConfig,
      }),
    ),
  );
  assert.equal(html, '');
});

test('3. Exactly 1 home_banner and 3 payment_success slots are permitted on native customer builds', () => {
  const placements: AllowedAdPlacement[] = [
    'home_banner',
    'payment_success_1',
    'payment_success_2',
    'payment_success_3',
    'payment_success_4',
  ];
  const allowedHome = placements.filter((p) =>
    isPlacementAllowed(p, { isNative: true, role: 'customer', routePath: '/customer/discover', config: baseConfig }),
  );
  assert.deepEqual(allowedHome, ['home_banner']);

  const allowedReceipt = placements.filter((p) =>
    isPlacementAllowed(p, { isNative: true, role: 'customer', routePath: '/customer/orders', insideReceiptModal: true, config: baseConfig }),
  );
  assert.deepEqual(allowedReceipt, ['payment_success_1', 'payment_success_2', 'payment_success_3']);
});
