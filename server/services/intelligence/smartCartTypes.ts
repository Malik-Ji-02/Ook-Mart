import { normalizeQuantityUnit, normalizeTextTokens } from '../catalogNormalizer.js';

export type SmartCartMode = 'cheapest' | 'nearest' | 'balanced';

export interface SmartCartWantedItem {
  rawQuery: string;
  catItemId: string;
  itemName: string;
  brandName: string;
  packLabel: string;
  qty: number;
  verifyState: 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
  qualityScore: number;
}

export interface SmartCartShopStock {
  shopId: string;
  storeName: string;
  distKm: number;
  isDelivNow: boolean;
  minDelivFeePaise: number;
  minOrderPaise: number;
  itemsByCatId: Map<
    string,
    {
      invItemId: string;
      sellPaise: number;
      availableQty: number;
      hsnConf: boolean;
      verifyState: 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
    }
  >;
}

export interface OptimizedShopSplit {
  shopId: string;
  storeName: string;
  distKm: number;
  itemsSubtotalPaise: number;
  deliveryFeePaise: number;
  totalPaise: number;
  minOrderPaise: number;
  meetsMinOrder: boolean;
  items: Array<{
    invItemId: string;
    catItemId: string;
    itemName: string;
    packLabel: string;
    qty: number;
    unitSellPaise: number;
    lineTotalPaise: number;
    verifyState: 'ai_generated' | 'shopkeeper_confirmed' | 'admin_verified';
  }>;
}

export interface SmartCartOptimizationResult {
  mode: SmartCartMode;
  preferVerifiedQuality: boolean;
  fulfillMode: 'delivery' | 'pickup';
  qualityCaveat: string;
  matchedCount: number;
  unmatchedQueries: string[];
  recommended: {
    shops: OptimizedShopSplit[];
    itemsSubtotalPaise: number;
    deliveryFeesPaise: number;
    totalPaise: number;
    maxDistKm: number;
    verifiedSharePct: number;
    savingsVsSingleBestPaise: number;
    explanation: string;
  } | null;
  singleBestShop: {
    shopId: string;
    storeName: string;
    totalPaise: number;
    distKm: number;
  } | null;
}

export interface ISmartCartOptimizer {
  optimize(params: {
    wanted: SmartCartWantedItem[];
    shops: SmartCartShopStock[];
    mode: SmartCartMode;
    preferVerifiedQuality: boolean;
    fulfillMode: 'delivery' | 'pickup';
    maxShops?: number;
  }): SmartCartOptimizationResult;
}

export function verifyStateWeight(state: string): number {
  if (state === 'admin_verified') return 1.0;
  if (state === 'shopkeeper_confirmed') return 0.75;
  return 0.35;
}

export function parseRawShoppingToken(raw: string): {
  qty: number;
  normTokens: string;
  normQty: string | null;
  normUnit: string | null;
} {
  let clean = raw.trim();
  let qty = 1;
  const qtyPrefix = clean.match(/^(\d+)\s*(?:x|×|\*)\s+(.+)$/i);
  if (qtyPrefix) {
    qty = Math.max(1, Math.min(50, Number(qtyPrefix[1])));
    clean = qtyPrefix[2].trim();
  }
  const unitMatch = clean.match(/(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|ml|l|lt|ltr|litre|liter|pcs|pc|pack)\b/i);
  let normQty: string | null = null;
  let normUnit: string | null = null;
  if (unitMatch) {
    const parsed = normalizeQuantityUnit(unitMatch[1], unitMatch[2]);
    normQty = parsed.normQty;
    normUnit = parsed.normUnit;
  }
  const stripped = clean.replace(/\b\d+(?:\.\d+)?\s*(?:kg|kgs|g|gm|gms|ml|l|lt|ltr|litre|liter|pcs|pc|pack)\b/gi, ' ');
  return {
    qty,
    normTokens: normalizeTextTokens(stripped) || normalizeTextTokens(clean),
    normQty,
    normUnit,
  };
}
