import { randomUUID } from 'node:crypto';
import { BillingRuleError } from './moneyEngine.js';

export type PaymentProviderCode = 'manual_confirm' | 'mock';
export type PayMethodCode = 'upi_qr' | 'cash' | 'online';

export interface UpiPayloadParams {
  vpa: string;
  merchantName: string;
  amountPaise: number;
  trRef: string;
  note?: string;
}

/**
 * Constructs an NPCI UPI Deep-Linking / QR Code specification URI (`docs/DECISIONS.md` D-7a.2):
 * upi://pay?pa=<VPA>&pn=<name>&am=<xx.xx>&cu=INR&tn=<note>&tr=<txn_ref>
 */
export function buildNpciUpiPayload(params: UpiPayloadParams): string {
  const vpa = params.vpa.trim();
  const merchantName = params.merchantName.trim().slice(0, 60) || 'OokMart Merchant';
  const amount = (params.amountPaise / 100).toFixed(2);
  const trRef = params.trRef.replace(/[^A-Za-z0-9]/g, '').slice(0, 35) || randomUUID().replace(/-/g, '');
  const cleanNote = (params.note || `OokMart ${trRef}`).replace(/[^A-Za-z0-9 .-]/g, '').slice(0, 50);

  const query = [
    `pa=${encodeURIComponent(vpa)}`,
    `pn=${encodeURIComponent(merchantName)}`,
    `am=${encodeURIComponent(amount)}`,
    'cu=INR',
    `tn=${encodeURIComponent(cleanNote)}`,
    `tr=${encodeURIComponent(trRef)}`,
  ].join('&');

  return `upi://pay?${query}`;
}

export interface InitiatePaymentResult {
  providerCode: PaymentProviderCode;
  payMethod: PayMethodCode;
  txnRef: string;
  qrPayload: string | null;
}

export interface ConfirmPaymentInput {
  expectedAmountPaise: number;
  confirmedAmountPaise: number;
  utrRef?: string | null;
  actorRole: 'shopkeeper' | 'provider' | 'customer';
}

export interface ConfirmPaymentVerification {
  providerCode: PaymentProviderCode;
  verified: boolean;
  utrRef: string | null;
}

export interface IPaymentProvider {
  readonly code: PaymentProviderCode;
  initiateUpiQr(params: {
    billId: string;
    vpa: string | null;
    merchantName: string;
    amountPaise: number;
  }): InitiatePaymentResult;
  verifyConfirmation(input: ConfirmPaymentInput): ConfirmPaymentVerification;
}

export class ManualConfirmProvider implements IPaymentProvider {
  readonly code: PaymentProviderCode = 'manual_confirm';

  initiateUpiQr(params: {
    billId: string;
    vpa: string | null;
    merchantName: string;
    amountPaise: number;
  }): InitiatePaymentResult {
    if (!params.vpa || !params.vpa.trim()) {
      throw new BillingRuleError(
        400,
        'UPI_VPA_MISSING',
        'Configure your shop UPI VPA in Store Settings before generating a payment QR.',
      );
    }
    const trRef = `OOK${params.billId.replace(/-/g, '').slice(0, 20).toUpperCase()}${Date.now().toString(36).toUpperCase()}`.slice(0, 35);
    const qrPayload = buildNpciUpiPayload({
      vpa: params.vpa,
      merchantName: params.merchantName,
      amountPaise: params.amountPaise,
      trRef,
      note: `Bill ${trRef.slice(0, 14)}`,
    });
    return {
      providerCode: 'manual_confirm',
      payMethod: 'upi_qr',
      txnRef: trRef,
      qrPayload,
    };
  }

  verifyConfirmation(input: ConfirmPaymentInput): ConfirmPaymentVerification {
    if (input.actorRole !== 'shopkeeper') {
      throw new BillingRuleError(403, 'PAYMENT_CONFIRM_FORBIDDEN', 'Only the shopkeeper can confirm payment receipt.');
    }
    if (input.confirmedAmountPaise !== input.expectedAmountPaise) {
      throw new BillingRuleError(
        400,
        'AMOUNT_MISMATCH',
        `Confirmed amount (${input.confirmedAmountPaise} paise) must match exact bill total (${input.expectedAmountPaise} paise).`,
      );
    }
    const utr = input.utrRef?.trim() || null;
    if (utr && utr.length > 64) {
      throw new BillingRuleError(400, 'INVALID_UTR', 'UTR reference must be at most 64 characters.');
    }
    return { providerCode: 'manual_confirm', verified: true, utrRef: utr };
  }
}

export class MockPaymentProvider implements IPaymentProvider {
  readonly code: PaymentProviderCode = 'mock';

  initiateUpiQr(params: {
    billId: string;
    vpa: string | null;
    merchantName: string;
    amountPaise: number;
  }): InitiatePaymentResult {
    const fallbackVpa = params.vpa?.trim() || 'mockmerchant@okaxis';
    const trRef = `MOCK${params.billId.replace(/-/g, '').slice(0, 18).toUpperCase()}${Date.now().toString(36).toUpperCase()}`.slice(0, 35);
    return {
      providerCode: 'mock',
      payMethod: 'online',
      txnRef: trRef,
      qrPayload: buildNpciUpiPayload({
        vpa: fallbackVpa,
        merchantName: params.merchantName,
        amountPaise: params.amountPaise,
        trRef,
        note: `Mock ${trRef.slice(0, 12)}`,
      }),
    };
  }

  verifyConfirmation(input: ConfirmPaymentInput): ConfirmPaymentVerification {
    if (input.actorRole !== 'shopkeeper' && input.actorRole !== 'provider') {
      throw new BillingRuleError(403, 'PAYMENT_CONFIRM_FORBIDDEN', 'Customers cannot mark bills as paid.');
    }
    if (input.confirmedAmountPaise !== input.expectedAmountPaise) {
      throw new BillingRuleError(400, 'AMOUNT_MISMATCH', 'Confirmed amount must match exact bill total.');
    }
    return {
      providerCode: 'mock',
      verified: true,
      utrRef: input.utrRef?.trim() || `MOCKUTR${Date.now()}`,
    };
  }
}

export function resolvePaymentProvider(env: NodeJS.ProcessEnv = process.env): IPaymentProvider {
  const isProd = (env.NODE_ENV || 'development').trim().toLowerCase() === 'production';
  const useMock = !isProd && (env.MOCK_PAYMENT_PROVIDER || '').trim().toLowerCase() === 'true';
  return useMock ? new MockPaymentProvider() : new ManualConfirmProvider();
}
