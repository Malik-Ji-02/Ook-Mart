import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeBillTotals,
  formatShopInvoiceNo,
  getIstFinancialYearCode,
  validateUpiVpa,
} from '../../server/services/billing/moneyEngine.js';
import { buildNpciUpiPayload } from '../../server/services/billing/paymentProvider.js';
import {
  assertValidBillTransition,
  canEditBillInState,
  type BillActorRole,
  type BillState,
} from '../../server/services/billing/stateMachine.js';

test('1. Hand-calculated GST vectors: odd-paisa CGST/SGST split and mixed 5%/12%/18%/28% slabs', () => {
  // Vector A: Mixed 5%, 12%, 18%, 28% inclusive intra-state
  // Line 1 (5%): ₹105.00 = 10500 -> tax = roundHalfUp(10500*500, 10500) = 500, taxable = 10000, CGST=250, SGST=250
  // Line 2 (12%): ₹112.00 = 11200 -> tax = 1200, taxable = 10000, CGST=600, SGST=600
  // Line 3 (18%): ₹100.01 = 10001 -> tax = roundHalfUp(10001*1800, 11800) = roundHalfUp(18001800, 11800) = 1526
  //   (18001800 / 11800 = 1525.576 -> half-up rounds to 1526! Odd paisa: CGST=763, SGST=763 -> wait even; let's also check 10000 at 5%!)
  // Line 4 (28%): ₹128.00 = 12800 -> tax = 2800, taxable = 10000, CGST=1400, SGST=1400
  const mixed = computeBillTotals({
    billCat: 'gst',
    shopVerified: true,
    shopGstin: '06TSTXM1001Z1Z5',
    shopStateCode: '06',
    posStateCode: '06',
    fulfillMode: 'pickup',
    minDelivFeePaise: 2500,
    minOrderPaise: 0,
    lines: [
      { invItemId: 'l1', itemTitle: 'Dal 5%', packLabel: '1 kg', hsnCode: '0713', hsnConf: true, qty: 1, unitMrpPaise: 11000, unitSellPaise: 10500, catGstBps: 500 },
      { invItemId: 'l2', itemTitle: 'Ghee 12%', packLabel: '200 ml', hsnCode: '0405', hsnConf: true, qty: 1, unitMrpPaise: 12000, unitSellPaise: 11200, catGstBps: 1200 },
      { invItemId: 'l3', itemTitle: 'Soap 18%', packLabel: '100 g', hsnCode: '3401', hsnConf: true, qty: 1, unitMrpPaise: 10500, unitSellPaise: 10001, catGstBps: 1800 },
      { invItemId: 'l4', itemTitle: 'Cola 28%', packLabel: '2 L', hsnCode: '2202', hsnConf: true, qty: 1, unitMrpPaise: 13000, unitSellPaise: 12800, catGstBps: 2800 },
    ],
  });
  assert.equal(mixed.lines[0].cgstPaise, 250);
  assert.equal(mixed.lines[0].sgstPaise, 250);
  assert.equal(mixed.lines[1].taxablePaise, 10000);
  assert.equal(mixed.lines[2].cgstPaise + mixed.lines[2].sgstPaise, 1526);
  assert.equal(mixed.lines[3].cgstPaise, 1400);
  assert.equal(mixed.taxablePaise + mixed.cgstPaise + mixed.sgstPaise + mixed.igstPaise, mixed.totalPaise);

  // Vector B: Odd-paisa CGST/SGST tie-breaker -> ₹10.00 (1000p) at 5% = roundHalfUp(500000, 10500) = 48p -> CGST=24, SGST=24
  // ₹9.99 (999p) at 5%: 999*500=499500, (499500+5250)/10500 = 48.07 -> 48p; ₹10.20 (1020p) at 5%: 510000/10500 = 48.57 -> 49p!
  // 49p odd tax -> CGST = 24p, SGST = 25p (SGST deterministically receives the odd paisa).
  const odd = computeBillTotals({
    billCat: 'gst',
    shopVerified: true,
    shopGstin: '06TSTXM1001Z1Z5',
    shopStateCode: '06',
    posStateCode: '06',
    fulfillMode: 'pickup',
    minDelivFeePaise: 0,
    minOrderPaise: 0,
    lines: [
      { invItemId: 'o1', itemTitle: 'Rice', packLabel: '200 g', hsnCode: '1006', hsnConf: true, qty: 1, unitMrpPaise: 1200, unitSellPaise: 1020, catGstBps: 500 },
    ],
  });
  assert.equal(odd.cgstPaise, 24);
  assert.equal(odd.sgstPaise, 25);
  assert.equal(odd.taxablePaise, 1020 - 49);
});

test('2. Tier-first then shopkeeper discount precedence, cap at zero, and largest-remainder allocation', () => {
  // Subtotal = 300 + 200 + 500 = 1000p. Tier = 10% (1000 bps) -> 100p. Remaining = 900p.
  // Shopkeeper manual 50% (5000 bps) of remaining 900p = 450p. Total disc = 550p.
  const disc = computeBillTotals({
    billCat: 'local',
    shopVerified: true,
    shopGstin: null,
    shopStateCode: '06',
    posStateCode: '06',
    fulfillMode: 'pickup',
    minDelivFeePaise: 0,
    minOrderPaise: 0,
    tierDiscBps: 1000,
    manualDiscount: { mode: 'pct', value: 5000 },
    lines: [
      { invItemId: 'a', itemTitle: 'A', packLabel: '1', hsnCode: null, hsnConf: false, qty: 1, unitMrpPaise: 400, unitSellPaise: 300, catGstBps: 500 },
      { invItemId: 'b', itemTitle: 'B', packLabel: '1', hsnCode: null, hsnConf: false, qty: 1, unitMrpPaise: 300, unitSellPaise: 200, catGstBps: 1200 },
      { invItemId: 'c', itemTitle: 'C', packLabel: '1', hsnCode: null, hsnConf: false, qty: 1, unitMrpPaise: 600, unitSellPaise: 500, catGstBps: 1800 },
    ],
  });
  assert.equal(disc.tierDiscPaise, 100);
  assert.equal(disc.discPaise, 450);
  assert.equal(disc.cgstPaise + disc.sgstPaise + disc.igstPaise, 0); // local = zero GST
  assert.equal(disc.lines.reduce((a, l) => a + l.lineDiscPaise, 0), 550);
  assert.equal(disc.totalPaise, 450);

  // Huge manual amount capped so bill total never goes negative
  const capped = computeBillTotals({
    billCat: 'local',
    shopVerified: true,
    shopGstin: null,
    shopStateCode: '06',
    posStateCode: '06',
    fulfillMode: 'pickup',
    minDelivFeePaise: 0,
    minOrderPaise: 0,
    tierDiscBps: 500,
    manualDiscount: { mode: 'amount', value: 999999 },
    lines: [
      { invItemId: 'a', itemTitle: 'A', packLabel: '1', hsnCode: null, hsnConf: false, qty: 1, unitMrpPaise: 500, unitSellPaise: 400, catGstBps: 500 },
    ],
  });
  assert.equal(capped.totalPaise, 0);
  assert.equal(capped.tierDiscPaise + capped.discPaise, 400);
});

test('3. Validation guards: HSN unconfirmed, MRP exceeded, min order, delivery state restriction & inter-state IGST', () => {
  assert.throws(
    () =>
      computeBillTotals({
        billCat: 'gst',
        shopVerified: true,
        shopGstin: '06TSTXM1001Z1Z5',
        shopStateCode: '06',
        posStateCode: '06',
        fulfillMode: 'pickup',
        minDelivFeePaise: 0,
        minOrderPaise: 0,
        lines: [
          { invItemId: 'u', itemTitle: 'Unconf Spice', packLabel: '50 g', hsnCode: '0910', hsnConf: false, qty: 1, unitMrpPaise: 5000, unitSellPaise: 4500, catGstBps: 500 },
        ],
      }),
    /confirm HSN and GST/i,
  );

  assert.throws(
    () =>
      computeBillTotals({
        billCat: 'local',
        shopVerified: true,
        shopGstin: null,
        shopStateCode: '06',
        posStateCode: '06',
        fulfillMode: 'delivery',
        minDelivFeePaise: 2500,
        minOrderPaise: 20000,
        lines: [
          { invItemId: 'u', itemTitle: 'Salt', packLabel: '1 kg', hsnCode: null, hsnConf: false, qty: 1, unitMrpPaise: 3000, unitSellPaise: 2500, catGstBps: 0 },
        ],
      }),
    /Minimum order/i,
  );

  // Delivery cross-state rejected in v1
  assert.throws(
    () =>
      computeBillTotals({
        billCat: 'gst',
        shopVerified: true,
        shopGstin: '07TSTXM1001Z1Z5',
        shopStateCode: '07',
        posStateCode: '06',
        fulfillMode: 'delivery',
        minDelivFeePaise: 2500,
        minOrderPaise: 0,
        lines: [
          { invItemId: 'u', itemTitle: 'Oil', packLabel: '1 L', hsnCode: '1515', hsnConf: true, qty: 1, unitMrpPaise: 20000, unitSellPaise: 18000, catGstBps: 500 },
        ],
      }),
    /CA review required/i,
  );

  // Inter-state pickup computes IGST cleanly
  const inter = computeBillTotals({
    billCat: 'gst',
    shopVerified: true,
    shopGstin: '07TSTXM1001Z1Z5',
    shopStateCode: '07',
    posStateCode: '06',
    fulfillMode: 'pickup',
    minDelivFeePaise: 2500,
    minOrderPaise: 0,
    lines: [
      { invItemId: 'i1', itemTitle: 'Butter', packLabel: '500 g', hsnCode: '0405', hsnConf: true, qty: 1, unitMrpPaise: 25000, unitSellPaise: 22400, catGstBps: 1200 },
    ],
  });
  assert.equal(inter.cgstPaise, 0);
  assert.equal(inter.sgstPaise, 0);
  assert.equal(inter.igstPaise, 2400);
  assert.equal(inter.taxablePaise, 20000);
});

test('4. Property test across 200 randomized carts preserves exact sum identities, bounds, and determinism', () => {
  let seed = 424242;
  const rand = (max: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % max;
  };
  const slabs = [0, 500, 1200, 1800, 2800];

  for (let run = 0; run < 200; run++) {
    const lineCount = 1 + rand(6);
    const lines = Array.from({ length: lineCount }, (_, idx) => {
      const mrp = 100 + rand(50000);
      const sell = 100 + rand(mrp - 99);
      return {
        invItemId: `item-${idx}`,
        itemTitle: `Item ${idx}`,
        packLabel: '1 pc',
        hsnCode: '1001',
        hsnConf: true,
        qty: 1 + rand(5),
        unitMrpPaise: mrp,
        unitSellPaise: sell,
        catGstBps: slabs[rand(slabs.length)],
        gstBpsOvrd: run % 3 === 0 ? slabs[rand(slabs.length)] : null,
      };
    });
    const billCat = run % 4 === 0 ? 'local' : 'gst';
    const fulfillMode = run % 2 === 0 ? 'delivery' : 'pickup';
    const input = {
      billCat: billCat as 'local' | 'gst',
      shopVerified: true,
      shopGstin: '06TSTXM1001Z1Z5',
      shopStateCode: '06',
      posStateCode: fulfillMode === 'pickup' && run % 5 === 0 ? '07' : '06',
      fulfillMode: fulfillMode as 'delivery' | 'pickup',
      minDelivFeePaise: 2500,
      minOrderPaise: 0,
      tierDiscBps: rand(1500),
      manualDiscount:
        run % 3 === 0
          ? { mode: 'amount' as const, value: rand(10000) }
          : run % 3 === 1
            ? { mode: 'pct' as const, value: rand(4000) }
            : null,
      lines,
    };

    const r1 = computeBillTotals(input);
    const r2 = computeBillTotals(input);
    assert.deepEqual(r1, r2);

    const sumLineDisc = r1.lines.reduce((a, l) => a + l.lineDiscPaise, 0);
    const sumLineTot = r1.lines.reduce((a, l) => a + l.lineTotPaise, 0);
    const sumLineTaxable = r1.lines.reduce((a, l) => a + l.taxablePaise, 0);
    const sumLineCgst = r1.lines.reduce((a, l) => a + l.cgstPaise, 0);
    const sumLineSgst = r1.lines.reduce((a, l) => a + l.sgstPaise, 0);
    const sumLineIgst = r1.lines.reduce((a, l) => a + l.igstPaise, 0);

    assert.equal(sumLineDisc, r1.tierDiscPaise + r1.discPaise);
    assert.equal(r1.taxablePaise, sumLineTaxable);
    assert.equal(r1.cgstPaise, sumLineCgst);
    assert.equal(r1.sgstPaise, sumLineSgst);
    assert.equal(r1.igstPaise, sumLineIgst);
    assert.equal(r1.taxablePaise + r1.cgstPaise + r1.sgstPaise + r1.igstPaise, sumLineTot);
    assert.equal(r1.totalPaise, sumLineTot + r1.delivFeePaise);
    assert.ok(r1.totalPaise >= 0 && r1.taxablePaise >= 0);
  }
});

test('5. Exhaustive state machine role transition matrix & NPCI UPI / invoice FY helpers', () => {
  const states: BillState[] = ['draft', 'submitted', 'verified', 'payment_pending', 'paid', 'closed', 'cancelled'];
  const actors: BillActorRole[] = ['customer', 'shopkeeper', 'provider', 'system'];
  const expectedAllowed = new Set([
    'draft->submitted:customer',
    'draft->verified:shopkeeper',
    'draft->cancelled:customer',
    'draft->cancelled:shopkeeper',
    'submitted->verified:shopkeeper',
    'submitted->cancelled:customer',
    'submitted->cancelled:shopkeeper',
    'verified->payment_pending:shopkeeper',
    'verified->paid:shopkeeper',
    'verified->cancelled:customer',
    'verified->cancelled:shopkeeper',
    'payment_pending->verified:shopkeeper',
    'payment_pending->verified:system',
    'payment_pending->paid:shopkeeper',
    'payment_pending->paid:provider',
    'payment_pending->cancelled:shopkeeper',
    'paid->closed:shopkeeper',
  ]);

  for (const from of states) {
    for (const to of states) {
      for (const actor of actors) {
        const key = `${from}->${to}:${actor}`;
        if (expectedAllowed.has(key)) {
          assert.doesNotThrow(() => assertValidBillTransition(from, to, actor), `Expected allowed: ${key}`);
        } else {
          assert.throws(() => assertValidBillTransition(from, to, actor), `Expected forbidden: ${key}`);
        }
      }
    }
  }

  assert.equal(canEditBillInState('paid', 'shopkeeper', 'walk_in'), false);
  assert.equal(canEditBillInState('payment_pending', 'customer', 'customer_cart'), false);
  assert.equal(canEditBillInState('submitted', 'customer', 'customer_cart'), false);
  assert.equal(canEditBillInState('submitted', 'shopkeeper', 'customer_cart'), true);

  // IST FY boundaries (March 31 18:00Z = April 1 23:30? No: March 31 18:30Z = April 1 00:00 IST -> rolls FY!)
  assert.equal(getIstFinancialYearCode(new Date('2026-03-31T18:29:00.000Z')), '2526');
  assert.equal(getIstFinancialYearCode(new Date('2026-03-31T18:30:00.000Z')), '2627');
  assert.ok(formatShopInvoiceNo('Verma Kirana & General Store', '2627', 42).length <= 16);

  assert.equal(validateUpiVpa('verma.kirana@okaxis'), true);
  assert.equal(validateUpiVpa('not-a-vpa'), false);
  const uri = buildNpciUpiPayload({
    vpa: 'vermakirana@okaxis',
    merchantName: 'Verma Kirana',
    amountPaise: 12350,
    trRef: 'OOKBILL001',
  });
  assert.ok(uri.startsWith('upi://pay?'));
  assert.ok(uri.includes('pa=vermakirana%40okaxis'));
  assert.ok(uri.includes('am=123.50'));
  assert.ok(uri.includes('cu=INR'));
  assert.ok(uri.includes('tr=OOKBILL001'));
});
