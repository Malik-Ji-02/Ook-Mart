import { getIstFinancialYearCode } from '../billing/moneyEngine.js';
import { AuthError } from '../otpService.js';
import { validateGstin } from '../onboarding/validators.js';

export interface WholesaleLineInput {
  invItemId: string;
  catItemId: string;
  itemTitle: string;
  qty: number;
  unitPaise: number;
  priceInclTax: boolean;
  gstBps: number;
}

export interface ComputedWholesaleLine {
  invItemId: string;
  catItemId: string;
  itemTitle: string;
  qty: number;
  unitPaise: number;
  priceInclTax: boolean;
  gstBps: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  lineTotPaise: number;
}

export interface ComputedWholesaleOrder {
  subtotalPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  gstPaise: number;
  totalPaise: number;
  isIntraState: boolean;
  lines: ComputedWholesaleLine[];
}

function halfUpDiv(numer: number, denom: number): number {
  if (numer <= 0 || denom <= 0) return 0;
  return Math.floor((numer + Math.floor(denom / 2)) / denom);
}

/**
 * Pure B2B wholesale pricing & GST engine supporting both exclusive (default) and inclusive pricing.
 * Open statutory formatting rules remain marked "CA review required" per docs/PLAN.md.
 */
export function computeWholesaleOrder(params: {
  wsGstin: string | null;
  wsStateCode: string | null;
  buyerGstin: string | null;
  posStateCode: string | null;
  minOrderPaise: number;
  requireBuyerGstinForGst?: boolean;
  lines: WholesaleLineInput[];
}): ComputedWholesaleOrder {
  if (!params.lines || params.lines.length === 0) {
    throw new AuthError(400, 'EMPTY_WHOLESALE_ORDER', 'Wholesale order requires at least one item.');
  }

  const anyTaxableRate = params.lines.some((l) => l.gstBps > 0);
  let cleanBuyerGstin = params.buyerGstin?.trim().toUpperCase() || null;
  if (cleanBuyerGstin) {
    const check = validateGstin(cleanBuyerGstin);
    if (!check.valid) {
      throw new AuthError(400, 'INVALID_BUYER_GSTIN', check.error || 'Buyer GSTIN is invalid.');
    }
  } else if (params.requireBuyerGstinForGst !== false && params.wsGstin && anyTaxableRate) {
    throw new AuthError(
      400,
      'BUYER_GSTIN_REQUIRED',
      'A valid 15-character buyer GSTIN is required for B2B wholesale GST tax invoices (CA review required).',
    );
  }

  const resolvedPosState =
    params.posStateCode?.trim() ||
    (cleanBuyerGstin ? cleanBuyerGstin.slice(0, 2) : null) ||
    params.wsStateCode ||
    '06';
  const isIntraState = !params.wsStateCode || params.wsStateCode === resolvedPosState;

  let taxablePaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;
  let totalPaise = 0;

  const computedLines: ComputedWholesaleLine[] = params.lines.map((line) => {
    if (!Number.isInteger(line.qty) || line.qty <= 0) {
      throw new AuthError(400, 'INVALID_QTY', 'Wholesale order quantity must be a positive integer.');
    }
    if (!Number.isInteger(line.unitPaise) || line.unitPaise <= 0) {
      throw new AuthError(400, 'INVALID_PRICE', 'Wholesale unit price must be a positive integer in paise.');
    }

    const base = line.unitPaise * line.qty;
    let tax = 0;
    let lineTaxable = base;
    let lineTotal = base;

    if (line.gstBps > 0) {
      if (line.priceInclTax) {
        tax = halfUpDiv(base * line.gstBps, 10000 + line.gstBps);
        lineTaxable = base - tax;
        lineTotal = base;
      } else {
        tax = halfUpDiv(base * line.gstBps, 10000);
        lineTaxable = base;
        lineTotal = base + tax;
      }
    }

    const lCgst = isIntraState ? Math.floor(tax / 2) : 0;
    const lSgst = isIntraState ? tax - lCgst : 0;
    const lIgst = isIntraState ? 0 : tax;

    taxablePaise += lineTaxable;
    cgstPaise += lCgst;
    sgstPaise += lSgst;
    igstPaise += lIgst;
    totalPaise += lineTotal;

    return {
      ...line,
      taxablePaise: lineTaxable,
      cgstPaise: lCgst,
      sgstPaise: lSgst,
      igstPaise: lIgst,
      taxPaise: tax,
      lineTotPaise: lineTotal,
    };
  });

  if (params.minOrderPaise > 0 && totalPaise < params.minOrderPaise) {
    throw new AuthError(
      400,
      'MIN_WHOLESALE_ORDER_NOT_MET',
      `Order total ₹${(totalPaise / 100).toFixed(2)} is below wholesaler minimum ₹${(params.minOrderPaise / 100).toFixed(2)}.`,
    );
  }

  return {
    subtotalPaise: taxablePaise,
    taxablePaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    gstPaise: cgstPaise + sgstPaise + igstPaise,
    totalPaise,
    isIntraState,
    lines: computedLines,
  };
}

export function formatWholesaleSeqNo(prefix: string, fyCode: string, seqNum: number): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'WS';
  const candidate = `${cleanPrefix}${fyCode}/${String(seqNum).padStart(6, '0')}`;
  return candidate.slice(0, 16);
}

export { getIstFinancialYearCode as computeIstFyCode };
