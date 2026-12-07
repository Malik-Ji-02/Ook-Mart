import type {
  CustomerLoyalty,
  CustomerOrder,
  CustomerPreferences,
  DepletionItem,
  DigitalBill,
  LoyaltyTier,
  ProductQualityInfo,
  ShoppingList,
} from './customerTypes';
import {
  DEFAULT_BILLS,
  DEFAULT_DEPLETION_ITEMS,
  DEFAULT_LOYALTY,
  DEFAULT_ORDERS,
  DEFAULT_PREFERENCES,
  DEFAULT_QUALITY_DATABASE,
  DEFAULT_SHOPPING_LISTS,
} from './customerMockData';

export type {
  LoyaltyTier,
  CustomerLoyalty,
  DigitalBillItem,
  DigitalBill,
  CustomerOrder,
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

export const customerStore = {
  getOrders(): CustomerOrder[] {
    return safeGet<CustomerOrder[]>('ook_customer_orders', DEFAULT_ORDERS);
  },
  saveOrder(newOrder: CustomerOrder): CustomerOrder[] {
    const list = this.getOrders();
    const updated = [newOrder, ...list.filter((o) => o.id !== newOrder.id)];
    safeSet('ook_customer_orders', updated);

    const bill: DigitalBill = {
      id: `bill-${Date.now()}`,
      invoiceNumber: `INV-${newOrder.orderNumber}`,
      shopId: newOrder.shopId,
      shopName: newOrder.shopName,
      shopAddress: newOrder.shopAddress,
      shopPhone: newOrder.shopPhone,
      shopGst: '06AAAAA0000A1Z5',
      date: new Date().toISOString().split('T')[0],
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      items: newOrder.items,
      subtotal: newOrder.subtotal,
      discount: newOrder.loyaltyDiscount,
      deliveryFee: newOrder.deliveryFee,
      taxes: Math.round(newOrder.subtotal * 0.05),
      total: newOrder.total,
      paymentMethod: newOrder.paymentMethod.includes('UPI')
        ? 'UPI'
        : newOrder.paymentMethod.includes('Cash')
          ? 'Cash'
          : 'Online',
      isOfflineSynced: true,
      loyaltyPointsEarned: Math.max(5, Math.round(newOrder.total * 0.05)),
    };
    this.saveBill(bill);
    this.addPoints(bill.loyaltyPointsEarned);
    return updated;
  },
  // TODO(WP-7c): Stopgap adapter for MultiShopCart until WP-7c replaces localStorage checkout with server cart/bill API.
  createOrder(input: {
    shopName: string;
    deliveryAddress: string;
    paymentMethod: string;
    items: { name: string; qty: number; price: number; size?: string }[];
    total: number;
  }): CustomerOrder {
    const subtotal = input.items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const loyaltyDiscount = subtotal >= 300 ? 25 : 0;
    const isPickup = input.paymentMethod.toLowerCase().includes('pickup');
    const order: CustomerOrder = {
      id: `ord-${Date.now()}`,
      orderNumber: `OOK-${Math.floor(1000 + Math.random() * 9000)}`,
      shopId: 'panipat-verma-kirana',
      shopName: input.shopName,
      shopAddress: 'Model Town, Panipat',
      shopPhone: '+91 98120 44521',
      customerName: 'Ananya Sharma',
      customerAddress: input.deliveryAddress,
      date: 'Today',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      items: input.items.map((item) => ({
        name: item.name,
        size: item.size || '1 unit',
        qty: item.qty,
        price: item.price,
      })),
      subtotal,
      deliveryFee: Math.max(0, input.total - (subtotal - loyaltyDiscount + Math.round(subtotal * 0.05))),
      loyaltyDiscount,
      total: input.total,
      paymentMethod: input.paymentMethod,
      fulfillmentType: isPickup ? 'Pickup' : 'Delivery',
      status: 'Order placed',
    };
    this.saveOrder(order);
    return order;
  },

  getBills(): DigitalBill[] {
    return safeGet<DigitalBill[]>('ook_customer_bills', DEFAULT_BILLS);
  },
  saveBill(bill: DigitalBill): DigitalBill[] {
    const list = this.getBills();
    const updated = [bill, ...list.filter((b) => b.id !== bill.id)];
    safeSet('ook_customer_bills', updated);
    return updated;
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
