import type { BillDocDto } from './billingApi';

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
  getCachedPaidBills(userId?: string | null): BillDocDto[] {
    return userId ? safeGet<BillDocDto[]>(OFFLINE_BILLS_CACHE_KEY + ':' + userId, []) : [];
  },
  saveCachedPaidBills(bills: BillDocDto[], userId?: string | null): BillDocDto[] {
    const paidOnly = bills
      .filter((b) => b.billState === 'paid' || b.billState === 'closed')
      .slice(0, OFFLINE_BILLS_CACHE_LIMIT);
    if (userId) safeSet(OFFLINE_BILLS_CACHE_KEY + ':' + userId, paidOnly);
    return paidOnly;
  },
  clearCachedPaidBills(userId?: string | null): void {
    try {
      if (userId) localStorage.removeItem(OFFLINE_BILLS_CACHE_KEY + ':' + userId);
      localStorage.removeItem(OFFLINE_BILLS_CACHE_KEY);
      localStorage.removeItem('ook_customer_bills');
      localStorage.removeItem('ook_customer_orders');
    } catch {
      // ignore storage errors
    }
  },

};
