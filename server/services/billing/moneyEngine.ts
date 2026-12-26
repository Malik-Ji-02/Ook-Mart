import type { BillCategory } from '../../repositories/interfaces.js';

/**
 * Pure integer-paise monetary, discount, GST, and invoice-number engine (WP-7a).
 *
 * Rounding & tax policy (`docs/DECISIONS.md` D-7a.1):
 * - All monetary values are integer paise; rates/discounts are integer basis points (100 bps = 1%).
 * - Back-calculated inclusive GST per line uses integer half-up rounding:
 *     tax = floor((netIncl * gstBps + floor((10000 + gstBps) / 2)) / (10000 + gstBps))
 * - Discount order: (1) customer tier discount (tierDiscBps on gross subtotal),
 *   then (2) optional shopkeeper discount (rupee amount or percentage on post-tier subtotal),
 *   capped so total discount never exceeds subtotalPaise (bill total never negative).
 * - Per-line pre-tax discount allocation uses the largest-remainder (Hamilton) method
 *   with line-index tie-breaker so allocations sum to total discount to the exact paisa.
 * - Intra-state CGST+SGST split: cgst = floor(tax / 2), sgst = tax - cgst
 *   (odd 1 paisa deterministically allocates to SGST so cgst + sgst === tax).
 */

export type FulfillMode = 'pickup' | 'delivery';

export interface ShopkeeperDiscountInput {
  mode: 'amount' | 'pct';
  value: number; // integer paise if 'amount', integer bps (0..10000) if 'pct'
}

export interface BillLineInput {
  invItemId: string;
  itemTitle: string;
  packLabel: string | null;
  hsnCode: string | null;
  hsnConf: boolean;
  qty: number;
  unitMrpPaise: number;
  unitSellPaise: number;
  catGstBps: number;
  gstBpsOvrd?: number | null;
}

export interface ComputeBillInput {
  billCat: BillCategory;
  shopVerified: boolean;
  shopGstin: string | null;
  shopStateCode: string | null;
  posStateCode: string | null;
  fulfillMode: FulfillMode;
  minDelivFeePaise: number;
  minOrderPaise: number;
  delivGstBps?: number;
  tierDiscBps?: number;
  manualDiscount?: ShopkeeperDiscountInput | null;
  allowUnconfirmedHsn?: boolean;
  lines: BillLineInput[];
}

export interface ComputedBillLine {
  invItemId: string;
  itemTitle: string;
  packLabel: string | null;
  hsnCode: string | null;
  qty: number;
  unitMrpPaise: number;
  unitSellPaise: number;
  lineGrossPaise: number;
  lineDiscPaise: number;
  gstBps: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotPaise: number;
}

export interface ComputedBillResult {
  subtotalPaise: number;
  tierDiscPaise: number;
  discPaise: number;
  delivFeePaise: number;
  delivGstBps: number;
  delivTaxPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  lines: ComputedBillLine[];
}

export class BillingRuleError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

/** Integer half-up rounding for non-negative numerators and positive denominators. */
export function roundHalfUp(numerator: number, denominator: number): number {
  if (denominator <= 0) throw new RangeError('Denominator must be positive');
  if (numerator <= 0) return 0;
  return Math.floor((numerator + Math.floor(denominator / 2)) / denominator);
}

const UPI_VPA_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;

export function validateUpiVpa(vpa: string): boolean {
  const clean = vpa.trim();
  if (!UPI_VPA_RE.test(clean) || clean.includes('..') || clean.startsWith('.') || clean.endsWith('.')) {
    return false;
  }
  const [, handle] = clean.split('@');
  return Boolean(handle && /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)*$/.test(handle));
}

export function maskUpiVpa(vpa: string | null): string | null {
  if (!vpa) return null;
  const parts = vpa.split('@');
  if (parts.length !== 2) return '***';
  const [user, bank] = parts;
  const head = user.slice(0, Math.min(2, user.length));
  return `${head}***@${bank}`;
}

/** Computes Indian April-March financial year code (e.g. '2627') from UTC Date using IST (UTC+05:30). */
export function getIstFinancialYearCode(now: Date = new Date()): string {
  const istMs = now.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1; // 1..12
  const fyStart = month >= 4 ? year : year - 1;
  return `${String(fyStart).slice(-2)}${String(fyStart + 1).slice(-2)}`;
}

/** Builds deterministic <=16-character per-shop sequential FY invoice number. */
export function formatShopInvoiceNo(shopName: string, fyCode: string, seq: number): string {
  const cleanAlpha = shopName.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const prefix = (cleanAlpha.slice(0, 4) || 'SHOP').padEnd(2, 'X').slice(0, 4);
  const seqStr = String(seq).padStart(6, '0');
  const inv = `${prefix}${fyCode}/${seqStr}`;
  if (inv.length <= 16) return inv;
  return `${prefix.slice(0, 3)}${fyCode}/${seqStr}`.slice(0, 16);
}

/** Computes all line and bill totals purely in integer paise. */
export function computeBillTotals(input: ComputeBillInput): ComputedBillResult {
  if (!input.lines || input.lines.length === 0) {
    throw new BillingRuleError(400, 'EMPTY_BILL', 'At least one item is required.');
  }

  for (const line of input.lines) {
    if (!Number.isInteger(line.qty) || line.qty <= 0) {
      throw new BillingRuleError(400, 'INVALID_QTY', `Quantity must be a positive integer for ${line.itemTitle}.`);
    }
    if (!Number.isInteger(line.unitMrpPaise) || line.unitMrpPaise <= 0) {
      throw new BillingRuleError(400, 'INVALID_PRICE', `MRP must be positive for ${line.itemTitle}.`);
    }
    if (!Number.isInteger(line.unitSellPaise) || line.unitSellPaise <= 0 || line.unitSellPaise > line.unitMrpPaise) {
      throw new BillingRuleError(
        400,
        'PRICE_EXCEEDS_MRP',
        `Selling price cannot exceed MRP for ${line.itemTitle}.`,
      );
    }
    if (input.billCat === 'gst' && !input.allowUnconfirmedHsn && (!line.hsnConf || !(line.hsnCode || '').trim())) {
      throw new BillingRuleError(
        400,
        'HSN_NOT_CONFIRMED',
        `Please confirm HSN and GST slab for "${line.itemTitle}" before generating a GST bill.`,
      );
    }
  }

  if (input.billCat === 'gst') {
    if (!input.shopVerified) {
      throw new BillingRuleError(400, 'SHOP_NOT_VERIFIED', 'Shop verification is required for GST billing.');
    }
    if (!input.shopGstin || input.shopGstin.trim().length !== 15 || !input.shopStateCode || input.shopStateCode.trim().length !== 2) {
      throw new BillingRuleError(400, 'INVALID_SHOP_GSTIN', 'Verified GSTIN and 2-digit state code are required for GST bills.');
    }
  }

  const lineGrosses = input.lines.map((l) => l.unitSellPaise * l.qty);
  const subtotalPaise = lineGrosses.reduce((a, b) => a + b, 0);

  if (input.fulfillMode === 'delivery') {
    if (subtotalPaise < input.minOrderPaise) {
      throw new BillingRuleError(
        400,
        'MIN_ORDER_NOT_MET',
        `Minimum order for delivery is ₹${(input.minOrderPaise / 100).toFixed(2)}.`,
      );
    }
    if (input.shopStateCode && input.posStateCode && input.shopStateCode !== input.posStateCode) {
      throw new BillingRuleError(
        400,
        'INTERSTATE_DELIVERY_UNSUPPORTED',
        'Local delivery is limited to your shop state in this version (CA review required).',
      );
    }
  }

  const tierBps = Math.max(0, Math.min(5000, Math.trunc(input.tierDiscBps ?? 0)));
  const rawTierDisc = roundHalfUp(subtotalPaise * tierBps, 10000);
  const tierDiscPaise = Math.min(subtotalPaise, rawTierDisc);
  const afterTier = subtotalPaise - tierDiscPaise;

  let rawManual = 0;
  if (input.manualDiscount) {
    if (input.manualDiscount.value < 0 || !Number.isFinite(input.manualDiscount.value)) {
      throw new BillingRuleError(400, 'INVALID_DISCOUNT', 'Discount value must be non-negative.');
    }
    if (input.manualDiscount.mode === 'amount') {
      rawManual = Math.round(input.manualDiscount.value);
    } else {
      const pctBps = Math.min(10000, Math.round(input.manualDiscount.value));
      rawManual = roundHalfUp(afterTier * pctBps, 10000);
    }
  }
  const discPaise = Math.min(afterTier, rawManual);
  const totalDiscPaise = tierDiscPaise + discPaise;

  // Proportional pre-tax discount allocation across lines (largest-remainder method)
  const lineDiscounts = new Array<number>(input.lines.length).fill(0);
  if (totalDiscPaise > 0 && subtotalPaise > 0) {
    let allocated = 0;
    const remainders: Array<{ idx: number; rem: number }> = [];
    for (let i = 0; i < lineGrosses.length; i++) {
      const numer = lineGrosses[i] * totalDiscPaise;
      const share = Math.floor(numer / subtotalPaise);
      lineDiscounts[i] = share;
      allocated += share;
      remainders.push({ idx: i, rem: numer % subtotalPaise });
    }
    remainders.sort((a, b) => b.rem - a.rem || a.idx - b.idx);
    let left = totalDiscPaise - allocated;
    for (let k = 0; k < remainders.length && left > 0; k++) {
      const idx = remainders[k].idx;
      if (lineDiscounts[idx] < lineGrosses[idx]) {
        lineDiscounts[idx] += 1;
        left -= 1;
      }
    }
  }

  const isIntraState =
    !input.shopStateCode || !input.posStateCode || input.shopStateCode === input.posStateCode;

  let sumTaxable = 0;
  let sumCgst = 0;
  let sumSgst = 0;
  let sumIgst = 0;
  let sumLineTot = 0;

  const lines: ComputedBillLine[] = input.lines.map((l, idx) => {
    const gross = lineGrosses[idx];
    const lineDisc = lineDiscounts[idx];
    const netIncl = gross - lineDisc;
    const effGstBps =
      input.billCat === 'local'
        ? 0
        : Math.max(0, Math.trunc(l.gstBpsOvrd ?? l.catGstBps ?? 0));

    let taxPaise = 0;
    if (input.billCat === 'gst' && effGstBps > 0 && netIncl > 0) {
      taxPaise = roundHalfUp(netIncl * effGstBps, 10000 + effGstBps);
    }

    const taxablePaise = netIncl - taxPaise;
    const cgstPaise = input.billCat === 'gst' && isIntraState ? Math.floor(taxPaise / 2) : 0;
    const sgstPaise = input.billCat === 'gst' && isIntraState ? taxPaise - cgstPaise : 0;
    const igstPaise = input.billCat === 'gst' && !isIntraState ? taxPaise : 0;

    sumTaxable += taxablePaise;
    sumCgst += cgstPaise;
    sumSgst += sgstPaise;
    sumIgst += igstPaise;
    sumLineTot += netIncl;

    return {
      invItemId: l.invItemId,
      itemTitle: l.itemTitle,
      packLabel: l.packLabel,
      hsnCode: input.billCat === 'local' ? null : l.hsnCode,
      qty: l.qty,
      unitMrpPaise: l.unitMrpPaise,
      unitSellPaise: l.unitSellPaise,
      lineGrossPaise: gross,
      lineDiscPaise: lineDisc,
      gstBps: effGstBps,
      taxablePaise,
      cgstPaise,
      sgstPaise,
      igstPaise,
      lineTotPaise: netIncl,
    };
  });

  const delivFeePaise = input.fulfillMode === 'delivery' ? Math.max(0, Math.trunc(input.minDelivFeePaise)) : 0;
  const delivGstBps =
    input.fulfillMode === 'delivery' && input.billCat === 'gst' ? Math.max(0, Math.trunc(input.delivGstBps ?? 0)) : 0;
  const delivTaxPaise =
    delivFeePaise > 0 && delivGstBps > 0 ? roundHalfUp(delivFeePaise * delivGstBps, 10000 + delivGstBps) : 0;

  return {
    subtotalPaise,
    tierDiscPaise,
    discPaise,
    delivFeePaise,
    delivGstBps,
    delivTaxPaise,
    taxablePaise: sumTaxable,
    cgstPaise: sumCgst,
    sgstPaise: sumSgst,
    igstPaise: sumIgst,
    totalPaise: sumLineTot + delivFeePaise,
    lines,
  };
}
