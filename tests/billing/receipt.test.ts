import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BillDocDto } from '../../src/data/billingApi.js';
import { I18nProvider } from '../../src/i18n/I18nContext.js';
import { PaymentSuccessReceiptModal } from '../../src/roles/customer/components/PaymentSuccessReceiptModal.js';

function makeBill(overrides: Partial<BillDocDto>): BillDocDto {
  return {
    id: '00000000-0000-4000-8000-000000009991',
    billNo: 'VERM2627/000099',
    shopId: '00000000-0000-4000-8000-000000000101',
    shopName: 'Verma Kirana & General Store',
    shopAddr: 'Model Town, Panipat',
    custUserId: '00000000-0000-4000-8000-000000000011',
    custPhone: '+919000000011',
    billCat: 'gst',
    billState: 'paid',
    fulfillMode: 'pickup',
    originKind: 'customer_cart',
    shopGstin: '06AABCU9603R1ZM',
    posStateCode: '06',
    dropAddr: null,
    dropLat: null,
    dropLng: null,
    cancelReason: null,
    needsCustAck: false,
    custSnapJson: null,
    subtotalPaise: 10500,
    discPaise: 0,
    tierDiscPaise: 0,
    delivFeePaise: 0,
    delivGstBps: 0,
    delivTaxPaise: 0,
    taxablePaise: 10000,
    cgstPaise: 250,
    sgstPaise: 250,
    igstPaise: 0,
    totalPaise: 10500,
    isImmutable: true,
    createdUtc: '2026-12-08T10:00:00.000Z',
    paidUtc: '2026-12-08T10:05:00.000Z',
    closedUtc: null,
    lines: [
      {
        id: 'line-1',
        invItemId: 'inv-1',
        itemTitle: 'Desi Chana Dal',
        packLabel: '1 kg',
        hsnCode: '0713',
        qty: 1,
        unitMrpPaise: 11200,
        unitSellPaise: 10500,
        lineDiscPaise: 0,
        gstBps: 500,
        taxablePaise: 10000,
        cgstPaise: 250,
        sgstPaise: 250,
        igstPaise: 0,
        lineTotPaise: 10500,
      },
    ],
    activePayment: {
      id: 'pay-1',
      providerCode: 'manual_confirm',
      payMethod: 'upi_qr',
      payState: 'captured',
      amountPaise: 10500,
      qrPayload: null,
      txnRef: 'TXN123',
      utrRef: 'UTR123456789012',
      expiresUtc: null,
      capturedUtc: '2026-12-08T10:05:00.000Z',
    },
    ...overrides,
  };
}

test('1. PaymentSuccessReceiptModal renders TAX INVOICE, GSTIN, HSN & CGST/SGST for gst bills + empty WP-11 ad container', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      null,
      React.createElement(PaymentSuccessReceiptModal, {
        bill: makeBill({ billCat: 'gst' }),
        onClose: () => {},
        notify: () => {},
        showAdPlaceholder: true,
      }),
    ),
  );
  assert.match(html, /TAX INVOICE/);
  assert.match(html, /GSTIN: 06AABCU9603R1ZM/);
  assert.match(html, /HSN 0713/);
  assert.match(html, /CGST/);
  assert.match(html, /SGST/);
  assert.match(html, /UTR123456789012/);
  assert.match(html, /<section data-ad-slot-placeholder="wp-11"[^>]*><\/section>/);
});

test('2. PaymentSuccessReceiptModal omits all GST/Tax Invoice/GSTIN/HSN text on local receipts', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      null,
      React.createElement(PaymentSuccessReceiptModal, {
        bill: makeBill({
          billCat: 'local',
          billNo: 'GUPT2627/000012',
          shopName: 'Gupta Corner Mart',
          shopGstin: null,
          taxablePaise: 10500,
          cgstPaise: 0,
          sgstPaise: 0,
          igstPaise: 0,
          lines: [
            {
              id: 'l-local',
              invItemId: 'inv-2',
              itemTitle: 'Loose Flour',
              packLabel: '1 kg',
              hsnCode: null,
              qty: 1,
              unitMrpPaise: 11000,
              unitSellPaise: 10500,
              lineDiscPaise: 0,
              gstBps: 0,
              taxablePaise: 10500,
              cgstPaise: 0,
              sgstPaise: 0,
              igstPaise: 0,
              lineTotPaise: 10500,
            },
          ],
        }),
        onClose: () => {},
        notify: () => {},
        showAdPlaceholder: false,
      }),
    ),
  );
  assert.match(html, /DIGITAL RECEIPT/);
  assert.doesNotMatch(html, /\b(GST|GSTIN|CGST|SGST|IGST|HSN|TAX INVOICE)\b/i);
  assert.doesNotMatch(html, /data-ad-slot-placeholder/);
});
