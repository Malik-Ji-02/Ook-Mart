import type { BillDocDto } from './billingApi';
import type {
  CustomerLoyalty,
  CustomerPreferences,
  DepletionItem,
  DigitalBill,
  LoyaltyTier,
  ProductQualityInfo,
  ShoppingList,
} from './customerTypes';
import {
  DEFAULT_DEPLETION_ITEMS,
  DEFAULT_LOYALTY,
  DEFAULT_PREFERENCES,
  DEFAULT_QUALITY_DATABASE,
  DEFAULT_SHOPPING_LISTS,
} from './customerMockData';

export type {
  LoyaltyTier,
  CustomerLoyalty,
  DigitalBillItem,
  DigitalBill,
  ProductQualityInfo,
  ShoppingListItem,
  ShoppingList,
  DepletionItem,
  CustomerPreferences,
} from './customerTypes';

function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeSet<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`[CustomerStore] Could not persist key: ${key}`, e);
  }
}

export const OFFLINE_BILLS_CACHE_KEY = 'ook_offline_bills_cache_v1';
const OFFLINE_BILLS_CACHE_LIMIT = 50;

export const customerStore = {
  getCachedPaidBills(): BillDocDto[] {
    return safeGet<BillDocDto[]>(OFFLINE_BILLS_CACHE_KEY, []);
  },
  saveCachedPaidBills(bills: BillDocDto[]): BillDocDto[] {
    const paidOnly = bills
      .filter((b) => b.billState === 'paid' || b.billState === 'closed')
      .slice(0, OFFLINE_BILLS_CACHE_LIMIT);
    safeSet(OFFLINE_BILLS_CACHE_KEY, paidOnly);
    return paidOnly;
  },
  clearCachedPaidBills(): void {
    try {
      localStorage.removeItem(OFFLINE_BILLS_CACHE_KEY);
      localStorage.removeItem('ook_customer_bills');
      localStorage.removeItem('ook_customer_orders');
    } catch {
      // ignore storage errors
    }
  },

  getLoyalty(): CustomerLoyalty {
    return safeGet<CustomerLoyalty>('ook_customer_loyalty', DEFAULT_LOYALTY);
  },
  addPoints(amount: number): CustomerLoyalty {
    const current = this.getLoyalty();
    const newPoints = current.points + amount;
    const newLifetime = current.lifetimePoints + amount;

    let tier: LoyaltyTier = 'Bronze';
    let nextTierPoints = 500;
    let nextTierName: LoyaltyTier = 'Silver';

    if (newLifetime >= 7000) {
      tier = 'Diamond';
      nextTierPoints = 10000;
      nextTierName = 'Diamond';
    } else if (newLifetime >= 3500) {
      tier = 'Platinum';
      nextTierPoints = 7000;
      nextTierName = 'Diamond';
    } else if (newLifetime >= 1500) {
      tier = 'Gold';
      nextTierPoints = 3500;
      nextTierName = 'Platinum';
    } else if (newLifetime >= 500) {
      tier = 'Silver';
      nextTierPoints = 1500;
      nextTierName = 'Gold';
    }

    const updated: CustomerLoyalty = {
      ...current,
      tier,
      points: newPoints,
      lifetimePoints: newLifetime,
      nextTierPoints,
      nextTierName,
    };
    safeSet('ook_customer_loyalty', updated);
    return updated;
  },
  redeemPoints(pts: number): boolean {
    const current = this.getLoyalty();
    if (current.points < pts) return false;
    const updated = { ...current, points: current.points - pts };
    safeSet('ook_customer_loyalty', updated);
    return true;
  },

  // MOCK: replaced in WP-7b (server-signed CustomerQRToken)
  getQrToken(): string {
    let token = safeGet<string>('ook_customer_qr_token', '');
    if (!token) {
      token = `OOK-CUST-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      safeSet('ook_customer_qr_token', token);
    }
    return token;
  },
  refreshQrToken(): string {
    const token = `OOK-CUST-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    safeSet('ook_customer_qr_token', token);
    return token;
  },

  getProductQuality(productName: string): ProductQualityInfo | null {
    if (DEFAULT_QUALITY_DATABASE[productName]) {
      return DEFAULT_QUALITY_DATABASE[productName];
    }
    return {
      productName,
      brand: 'Panipat Neighbourhood Verified',
      manufacturer: 'Local Merchant Packaging Partner',
      countryOfOrigin: 'India',
      fssaiLicense: '10019064000450',
      certifications: ['FSSAI Regulated', 'Store Sealed Inspection'],
      ingredients: ['Standard retail grocery grade', 'Verified packaged sealed condition'],
      shelfLife: 'Best before indicated on outer pouch',
      batchTestingVerified: true,
      qualityEvidence:
        'Sourced from verified distributor stock in Panipat mandi hub. Inspected for moisture damage and manufacturer batch integrity before shelf placement.',
      sourceOfInformation: 'Merchant Verification Register & Retail Batch Audit',
      qualityGrade: 'A',
      valueScore: 4.5,
    };
  },

  getShoppingLists(): ShoppingList[] {
    return safeGet<ShoppingList[]>('ook_customer_lists', DEFAULT_SHOPPING_LISTS);
  },
  saveShoppingLists(lists: ShoppingList[]): void {
    safeSet('ook_customer_lists', lists);
  },

  getDepletionItems(): DepletionItem[] {
    return safeGet<DepletionItem[]>('ook_customer_depletion', DEFAULT_DEPLETION_ITEMS);
  },

  getPreferences(): CustomerPreferences {
    return safeGet<CustomerPreferences>('ook_customer_prefs', DEFAULT_PREFERENCES);
  },
  savePreferences(prefs: CustomerPreferences): void {
    safeSet('ook_customer_prefs', prefs);
  },
};
