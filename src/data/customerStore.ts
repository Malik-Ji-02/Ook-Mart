import type { BillDocDto } from './billingApi';
import type { CustomerPreferences } from './customerTypes';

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

  getPreferences(): CustomerPreferences {
    return safeGet<CustomerPreferences>('ook_customer_prefs', {
      optimizationPriority: 'Best Value',
      allowMultiShopSplit: true,
      preferSingleShop: false,
      preferredFulfillment: 'Delivery',
      organicOnly: false,
      monthlyBudget: 0,
      preferredBrands: [],
    });
  },
  savePreferences(prefs: CustomerPreferences): void {
    safeSet('ook_customer_prefs', prefs);
  },
};
