// TODO(WP-7a): Replace SeedCalculator with production server/services/gstCalculator.ts once WP-7a lands.

export type BillCategory = 'local' | 'gst';

export interface SeedBillLineInput {
  invItemId: string;
  itemTitle: string;
  packLabel: string | null;
  hsnCode: string | null;
  qty: number;
  unitMrpPaise: number;
  unitSellPaise: number;
  gstBps: number;
}

export interface CalculatedBillLine extends SeedBillLineInput {
  lineDiscPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotPaise: number;
}

export interface CalculatedRetailBill {
  subtotalPaise: number;
  discPaise: number;
  tierDiscPaise: number;
  delivFeePaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  lines: CalculatedBillLine[];
}

export interface SeedWholesaleLineInput {
  invItemId: string;
  itemTitle: string;
  qty: number;
  unitPaise: number;
  priceInclTax: boolean;
  gstBps: number;
}

export interface CalculatedWholesaleLine extends SeedWholesaleLineInput {
  taxPaise: number;
  lineTotPaise: number;
}

export interface CalculatedWholesaleOrder {
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
  lines: CalculatedWholesaleLine[];
}

/**
 * Deterministic integer-paise tax & discount calculator used by WP-2 seeders and tests.
 * Follows docs/PLAN.md GST back-calculation rules:
 * - Retail sell/MRP prices are tax-inclusive.
 * - Line & tier discounts are allocated proportionally per line BEFORE tax calculation.
 * - `local` bills always compute 0 GST; `gst` bills back-calculate CGST+SGST (intra-state) or IGST (inter-state).
 */
export class SeedCalculator {
  static calculateRetailBill(params: {
    billCat: BillCategory;
    shopStateCode: string | null;
    posStateCode: string | null;
    lines: SeedBillLineInput[];
    discPaise?: number;
    tierDiscPaise?: number;
    delivFeePaise?: number;
  }): CalculatedRetailBill {
    const subtotalPaise = params.lines.reduce((acc, l) => acc + l.unitSellPaise * l.qty, 0);
    const rawDisc = Math.max(0, Math.round(params.discPaise ?? 0));
    const rawTierDisc = Math.max(0, Math.round(params.tierDiscPaise ?? 0));
    const cappedTotalDisc = Math.min(subtotalPaise, rawDisc + rawTierDisc);
    const discPaise = Math.min(rawDisc, cappedTotalDisc);
    const tierDiscPaise = cappedTotalDisc - discPaise;
    const delivFeePaise = Math.max(0, Math.round(params.delivFeePaise ?? 0));

    // Proportional integer-paise pre-tax discount allocation with exact remainder preservation
    const lineGrosses = params.lines.map((l) => l.unitSellPaise * l.qty);
    const lineDiscounts = new Array<number>(params.lines.length).fill(0);

    if (cappedTotalDisc > 0 && subtotalPaise > 0) {
      let allocated = 0;
      const remainders: { idx: number; rem: number }[] = [];
      for (let i = 0; i < lineGrosses.length; i++) {
        const numer = lineGrosses[i] * cappedTotalDisc;
        const floorShare = Math.floor(numer / subtotalPaise);
        lineDiscounts[i] = floorShare;
        allocated += floorShare;
        remainders.push({ idx: i, rem: numer % subtotalPaise });
      }
      remainders.sort((a, b) => b.rem - a.rem || a.idx - b.idx);
      let left = cappedTotalDisc - allocated;
      for (let k = 0; k < remainders.length && left > 0; k++) {
        if (lineDiscounts[remainders[k].idx] < lineGrosses[remainders[k].idx]) {
          lineDiscounts[remainders[k].idx] += 1;
          left -= 1;
        }
      }
    }

    const isIntraState =
      !params.shopStateCode || !params.posStateCode || params.shopStateCode === params.posStateCode;

    let sumTaxable = 0;
    let sumCgst = 0;
    let sumSgst = 0;
    let sumIgst = 0;

    const calculatedLines: CalculatedBillLine[] = params.lines.map((l, idx) => {
      const gross = lineGrosses[idx];
      const lineDisc = lineDiscounts[idx];
      const netIncl = gross - lineDisc;

      if (params.billCat === 'local' || l.gstBps <= 0) {
        sumTaxable += netIncl;
        return {
          ...l,
          gstBps: params.billCat === 'local' ? 0 : l.gstBps,
          lineDiscPaise: lineDisc,
          taxablePaise: netIncl,
          cgstPaise: 0,
          sgstPaise: 0,
          igstPaise: 0,
          lineTotPaise: netIncl,
        };
      }

      const taxPaise = Math.round((netIncl * l.gstBps) / (10000 + l.gstBps));
      const taxablePaise = netIncl - taxPaise;
      const cgstPaise = isIntraState ? Math.floor(taxPaise / 2) : 0;
      const sgstPaise = isIntraState ? taxPaise - cgstPaise : 0;
      const igstPaise = isIntraState ? 0 : taxPaise;

      sumTaxable += taxablePaise;
      sumCgst += cgstPaise;
      sumSgst += sgstPaise;
      sumIgst += igstPaise;

      return {
        ...l,
        lineDiscPaise: lineDisc,
        taxablePaise,
        cgstPaise,
        sgstPaise,
        igstPaise,
        lineTotPaise: netIncl,
      };
    });

    const totalPaise = subtotalPaise - discPaise - tierDiscPaise + delivFeePaise;
    return {
      subtotalPaise,
      discPaise,
      tierDiscPaise,
      delivFeePaise,
      taxablePaise: sumTaxable,
      cgstPaise: sumCgst,
      sgstPaise: sumSgst,
      igstPaise: sumIgst,
      totalPaise,
      lines: calculatedLines,
    };
  }

  static calculateWholesaleOrder(lines: SeedWholesaleLineInput[]): CalculatedWholesaleOrder {
    let subtotalPaise = 0;
    let gstPaise = 0;
    let totalPaise = 0;

    const calculatedLines: CalculatedWholesaleLine[] = lines.map((l) => {
      const base = l.unitPaise * l.qty;
      let taxPaise = 0;
      let lineTotPaise = base;
      let taxablePart = base;

      if (l.gstBps > 0) {
        if (l.priceInclTax) {
          taxPaise = Math.round((base * l.gstBps) / (10000 + l.gstBps));
          taxablePart = base - taxPaise;
          lineTotPaise = base;
        } else {
          taxPaise = Math.round((base * l.gstBps) / 10000);
          taxablePart = base;
          lineTotPaise = base + taxPaise;
        }
      }

      subtotalPaise += taxablePart;
      gstPaise += taxPaise;
      totalPaise += lineTotPaise;

      return {
        ...l,
        taxPaise,
        lineTotPaise,
      };
    });

    return {
      subtotalPaise,
      gstPaise,
      totalPaise,
      lines: calculatedLines,
    };
  }
}
