import assert from 'node:assert/strict';
import test from 'node:test';
import { makeSyntheticGstin } from '../../scripts/seed/validators.js';
import { computeWholesaleOrder } from '../../server/services/wholesale/wholesaleMoneyEngine.js';
import { assertWholesaleTransition } from '../../server/services/wholesale/wholesaleStateMachine.js';

const WS_GSTIN_HR = makeSyntheticGstin('06', '2727');
const BUYER_GSTIN_HR = makeSyntheticGstin('06', '1111');
const BUYER_GSTIN_DL = makeSyntheticGstin('07', '1111');

test('1. Wholesale exclusive pricing adds GST half-up on top (intra-state CGST+SGST vs inter-state IGST)', () => {
  // Vector 1: 3 units @ 10005 paise excl 5% (500 bps) -> base = 30015
  // tax = floor((30015 * 500 + 5000) / 10000) = floor(15012500 / 10000) = 1501
  // intra-state: cgst = 750, sgst = 751 (odd 1p to sgst), total = 31516
  const intra = computeWholesaleOrder({
    wsGstin: WS_GSTIN_HR,
    wsStateCode: '06',
    buyerGstin: BUYER_GSTIN_HR,
    posStateCode: '06',
    minOrderPaise: 0,
    lines: [
      { invItemId: 'i1', catItemId: 'c1', itemTitle: 'Atta Sack', qty: 3, unitPaise: 10005, priceInclTax: false, gstBps: 500 },
    ],
  });
  assert.equal(intra.taxablePaise, 30015);
  assert.equal(intra.gstPaise, 1501);
  assert.equal(intra.cgstPaise, 750);
  assert.equal(intra.sgstPaise, 751);
  assert.equal(intra.igstPaise, 0);
  assert.equal(intra.totalPaise, 31516);

  // Inter-state Delhi (07) from Haryana (06): IGST only
  const inter = computeWholesaleOrder({
    wsGstin: WS_GSTIN_HR,
    wsStateCode: '06',
    buyerGstin: BUYER_GSTIN_DL,
    posStateCode: '07',
    minOrderPaise: 0,
    lines: [
      { invItemId: 'i1', catItemId: 'c1', itemTitle: 'Atta Sack', qty: 3, unitPaise: 10005, priceInclTax: false, gstBps: 500 },
    ],
  });
  assert.equal(inter.cgstPaise, 0);
  assert.equal(inter.sgstPaise, 0);
  assert.equal(inter.igstPaise, 1501);
  assert.equal(inter.totalPaise, 31516);
});

test('2. Wholesale inclusive pricing back-calculates GST cleanly & enforces buyer GSTIN + minOrder', () => {
  // Vector 2: 2 units @ 59000 paise incl 18% (1800 bps) -> base = 118000
  // tax = round(118000 * 1800 / 11800) = 18000, taxable = 100000, total = 118000
  const incl = computeWholesaleOrder({
    wsGstin: WS_GSTIN_HR,
    wsStateCode: '06',
    buyerGstin: BUYER_GSTIN_HR,
    posStateCode: '06',
    minOrderPaise: 50000,
    lines: [
      { invItemId: 'i2', catItemId: 'c2', itemTitle: 'Cooking Oil Tin', qty: 2, unitPaise: 59000, priceInclTax: true, gstBps: 1800 },
    ],
  });
  assert.equal(incl.taxablePaise, 100000);
  assert.equal(incl.gstPaise, 18000);
  assert.equal(incl.cgstPaise, 9000);
  assert.equal(incl.sgstPaise, 9000);
  assert.equal(incl.totalPaise, 118000);

  // Missing buyer GSTIN fails B2B GST invoice
  assert.throws(
    () =>
      computeWholesaleOrder({
        wsGstin: WS_GSTIN_HR,
        wsStateCode: '06',
        buyerGstin: null,
        posStateCode: '06',
        minOrderPaise: 0,
        lines: [{ invItemId: 'i2', catItemId: 'c2', itemTitle: 'Oil', qty: 1, unitPaise: 59000, priceInclTax: true, gstBps: 1800 }],
      }),
    { code: 'BUYER_GSTIN_REQUIRED' },
  );

  // Below minimum order fails cleanly
  assert.throws(
    () =>
      computeWholesaleOrder({
        wsGstin: WS_GSTIN_HR,
        wsStateCode: '06',
        buyerGstin: BUYER_GSTIN_HR,
        posStateCode: '06',
        minOrderPaise: 200000,
        lines: [{ invItemId: 'i2', catItemId: 'c2', itemTitle: 'Oil', qty: 1, unitPaise: 59000, priceInclTax: true, gstBps: 1800 }],
      }),
    { code: 'MIN_WHOLESALE_ORDER_NOT_MET' },
  );
});

test('3. Wholesale state machine validates allowed and forbidden role transitions', () => {
  assertWholesaleTransition({ from: 'submitted', to: 'accepted', actor: 'wholesaler' });
  assertWholesaleTransition({ from: 'submitted', to: 'rejected', actor: 'wholesaler' });
  assertWholesaleTransition({ from: 'submitted', to: 'cancelled', actor: 'shopkeeper' });
  assertWholesaleTransition({ from: 'accepted', to: 'dispatched', actor: 'wholesaler' });
  assertWholesaleTransition({ from: 'dispatched', to: 'delivered', actor: 'wholesaler' });

  assert.throws(() => assertWholesaleTransition({ from: 'submitted', to: 'accepted', actor: 'shopkeeper' }), { status: 403 });
  assert.throws(() => assertWholesaleTransition({ from: 'delivered', to: 'cancelled', actor: 'wholesaler' }), { status: 409 });
});
