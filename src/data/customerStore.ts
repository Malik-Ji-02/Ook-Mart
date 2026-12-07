// Customer offline-first storage engine & mock intelligence data
// Uses localStorage with automatic fallback, persisting orders, digital bills,
// loyalty tiers, grocery planner depletion, and privacy-preserving QR tokens.

export type LoyaltyTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond';

export interface CustomerLoyalty {
  tier: LoyaltyTier;
  points: number;
  lifetimePoints: number;
  nextTierPoints: number;
  nextTierName: LoyaltyTier;
  perks: string[];
}

export interface DigitalBillItem {
  name: string;
  size: string;
  qty: number;
  price: number;
  originalPrice?: number;
}

export interface DigitalBill {
  id: string;
  invoiceNumber: string;
  shopId: string;
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  shopGst: string;
  date: string;
  time: string;
  items: DigitalBillItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  taxes: number;
  total: number;
  paymentMethod: 'Cash' | 'UPI' | 'Card' | 'Online';
  isOfflineSynced: boolean;
  loyaltyPointsEarned: number;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  shopId: string;
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  customerName: string;
  customerAddress: string;
  date: string;
  time: string;
  items: DigitalBillItem[];
  subtotal: number;
  deliveryFee: number;
  loyaltyDiscount: number;
  total: number;
  paymentMethod: string;
  fulfillmentType: 'Delivery' | 'Pickup';
  scheduledTime?: string;
  deliveryNotes?: string;
  status:
    | 'Order placed'
    | 'Waiting for shop confirmation'
    | 'Confirmed'
    | 'Preparing order'
    | 'Ready for pickup'
    | 'Out for delivery'
    | 'Delivered'
    | 'Cancelled';
  deliveryPerson?: {
    name: string;
    phone: string;
    vehicle: string;
  };
}

export interface ProductQualityInfo {
  productName: string;
  brand: string;
  manufacturer: string;
  countryOfOrigin: string;
  fssaiLicense: string;
  certifications: string[];
  ingredients: string[];
  shelfLife: string;
  batchTestingVerified: boolean;
  qualityEvidence: string;
  sourceOfInformation: string;
  qualityGrade: 'A+' | 'A' | 'B+' | 'B';
  valueScore: number; // 1-5
}

export interface ShoppingListItem {
  id: string;
  name: string;
  size: string;
  qty: number;
  checked: boolean;
  category: string;
  preferredBrand?: string;
}

export interface ShoppingList {
  id: string;
  name: string;
  icon: string;
  items: ShoppingListItem[];
  lastModified: string;
}

export interface DepletionItem {
  id: string;
  productName: string;
  category: string;
  packSize: string;
  daysRemaining: number;
  depletionRate: string; // e.g., "500ml / 2 days"
  suggestedQty: number;
  estimatedPrice: number;
  bestShop: string;
}

export interface CustomerPreferences {
  optimizationPriority: 'Cheapest Basket' | 'Best Quality' | 'Best Value' | 'Preferred Brands' | 'Fastest Delivery';
  allowMultiShopSplit: boolean;
  preferSingleShop: boolean;
  preferredFulfillment: 'Delivery' | 'Pickup';
  organicOnly: boolean;
  monthlyBudget: number;
  preferredBrands: string[];
}

// ---------------- DEFAULT SEED DATA ----------------

const DEFAULT_LOYALTY: CustomerLoyalty = {
  tier: 'Silver',
  points: 340,
  lifetimePoints: 1240,
  nextTierPoints: 500,
  nextTierName: 'Gold',
  perks: [
    '1.5x points on every order',
    'Free delivery on orders above ₹399',
    'Weekly digital receipt export',
    'Access to local festival offers',
  ],
};

const DEFAULT_BILLS: DigitalBill[] = [
  {
    id: 'bill-2026-001',
    invoiceNumber: 'INV-VK-8821',
    shopId: 'panipat-verma-kirana',
    shopName: 'Verma Kirana & General Store',
    shopAddress: 'Near Shivaji Stadium, Model Town, Panipat',
    shopPhone: '+91 98120 44521',
    shopGst: '06AAAAA0000A1Z5',
    date: '2026-11-26',
    time: '10:45 AM',
    items: [
      { name: 'Vita Full Cream Milk', size: '500 ml', qty: 2, price: 33, originalPrice: 35 },
      { name: 'Aashirvaad Shudh Chakki Atta', size: '5 kg', qty: 1, price: 245, originalPrice: 260 },
      { name: 'Kohinoor Traditional Basmati Rice', size: '1 kg', qty: 1, price: 142, originalPrice: 160 },
    ],
    subtotal: 453,
    discount: 30,
    deliveryFee: 0,
    taxes: 22,
    total: 445,
    paymentMethod: 'UPI',
    isOfflineSynced: true,
    loyaltyPointsEarned: 22,
  },
  {
    id: 'bill-2026-002',
    invoiceNumber: 'INV-KF-4190',
    shopId: 'panipat-kisan-fresh',
    shopName: 'Kisan Fresh Mandi Store',
    shopAddress: 'Sector 11-12, HUDA Commercial Market, Panipat',
    shopPhone: '+91 94160 33890',
    shopGst: '06KKKKK2222K1Z9',
    date: '2026-11-22',
    time: '08:30 AM',
    items: [
      { name: 'Fresh Farm Tomatoes (Desi)', size: '1 kg', qty: 2, price: 38, originalPrice: 45 },
      { name: 'Shimla Crisp Green Capsicum', size: '500 g', qty: 1, price: 35, originalPrice: 40 },
      { name: 'Kisan Fresh Coriander & Mint Bunch', size: '100 g', qty: 1, price: 15, originalPrice: 20 },
    ],
    subtotal: 126,
    discount: 10,
    deliveryFee: 15,
    taxes: 0,
    total: 131,
    paymentMethod: 'Cash',
    isOfflineSynced: true,
    loyaltyPointsEarned: 7,
  },
];

const DEFAULT_ORDERS: CustomerOrder[] = [
  {
    id: 'ord-1042',
    orderNumber: 'OOK-1042',
    shopId: 'panipat-verma-kirana',
    shopName: 'Verma Kirana & General Store',
    shopAddress: 'Near Shivaji Stadium, Model Town, Panipat',
    shopPhone: '+91 98120 44521',
    customerName: 'Ananya Sharma',
    customerAddress: 'House 42, Model Town, Panipat, Haryana 132103',
    date: 'Today',
    time: '07:15 PM',
    items: [
      { name: 'Vita Full Cream Milk', size: '500 ml', qty: 2, price: 33, originalPrice: 35 },
      { name: 'Vita Pure Desi Cow Ghee', size: '1 L', qty: 1, price: 630, originalPrice: 660 },
      { name: 'Tata Salt Vaccum Evaporated', size: '1 kg', qty: 1, price: 28, originalPrice: 30 },
    ],
    subtotal: 724,
    deliveryFee: 0,
    loyaltyDiscount: 25,
    total: 699,
    paymentMethod: 'UPI (GPay)',
    fulfillmentType: 'Delivery',
    scheduledTime: 'Immediate (20-25 mins)',
    deliveryNotes: 'Please ring bell twice, leave at gate if busy',
    status: 'Out for delivery',
    deliveryPerson: {
      name: 'Vikas Kumar',
      phone: '+91 98960 11223',
      vehicle: 'Hero Splendor (HR-06-AB-1234)',
    },
  },
  {
    id: 'ord-1038',
    orderNumber: 'OOK-1038',
    shopId: 'panipat-garg-supermarket',
    shopName: 'Garg Supermarket & Daily Needs',
    shopAddress: 'GT Road, Opp. Sanjay Chowk, Panipat',
    shopPhone: '+91 98960 77123',
    customerName: 'Ananya Sharma',
    customerAddress: 'House 42, Model Town, Panipat',
    date: '18 Nov 2026',
    time: '04:10 PM',
    items: [
      { name: 'Fortune Kachi Ghani Mustard Oil', size: '1 L', qty: 1, price: 168, originalPrice: 185 },
      { name: 'Madhur Pure & Hygienic Sugar', size: '1 kg', qty: 2, price: 54, originalPrice: 60 },
      { name: 'Brooke Bond Red Label Tea', size: '500 g', qty: 1, price: 285, originalPrice: 310 },
    ],
    subtotal: 561,
    deliveryFee: 0,
    loyaltyDiscount: 15,
    total: 546,
    paymentMethod: 'Cash on Delivery',
    fulfillmentType: 'Delivery',
    status: 'Delivered',
  },
];

const DEFAULT_QUALITY_DATABASE: Record<string, ProductQualityInfo> = {
  'Vita Full Cream Milk': {
    productName: 'Vita Full Cream Milk',
    brand: 'Vita Haryana',
    manufacturer: 'Haryana Dairy Development Cooperative Federation Ltd. (HDDCF)',
    countryOfOrigin: 'India (Haryana)',
    fssaiLicense: '10012064000109',
    certifications: ['FSSAI Certified', 'ISO 22000', 'State Cooperative Lab Tested'],
    ingredients: ['Pasteurised Full Cream Cow & Buffalo Milk', 'Minimum 6.0% Milk Fat', 'Minimum 9.0% SNF'],
    shelfLife: '48 hours from packing at 4°C',
    batchTestingVerified: true,
    qualityEvidence:
      'Certified daily cold-chain collection from over 2,800 village dairy societies across Haryana. Zero synthetic adulterants, urea, or detergent residues detected in Haryana State Public Health Laboratory audits.',
    sourceOfInformation: 'FSSAI Food Safety Compliance Registry & HDDCF Annual Quality Audit',
    qualityGrade: 'A+',
    valueScore: 4.9,
  },
  'Aashirvaad Shudh Chakki Atta': {
    productName: 'Aashirvaad Shudh Chakki Atta',
    brand: 'ITC Aashirvaad',
    manufacturer: 'ITC Limited - Foods Business Division',
    countryOfOrigin: 'India',
    fssaiLicense: '10012031000085',
    certifications: ['FSSAI Certified', 'AGMARK Grade Special', 'Whole Wheat Purity Certified'],
    ingredients: ['100% Whole Wheat Grain (Triticum aestivum)', '0% Maida', 'High Dietary Fibre (11.2g/100g)'],
    shelfLife: '6 months from packing',
    batchTestingVerified: true,
    qualityEvidence:
      'Stone chakki milled with natural wheat bran retained. AGMARK grade special certification verifies heavy metal contaminants (lead, cadmium) below detectable limits and 100% absence of bleach or chemical conditioners.',
    sourceOfInformation: 'AGMARK Central Laboratory Report & ITC Food Laboratory Standards',
    qualityGrade: 'A+',
    valueScore: 4.8,
  },
  'Vita Pure Desi Cow Ghee': {
    productName: 'Vita Pure Desi Cow Ghee',
    brand: 'Vita Haryana',
    manufacturer: 'Haryana Dairy Development Cooperative Federation Ltd.',
    countryOfOrigin: 'India (Haryana)',
    fssaiLicense: '10012064000109',
    certifications: ['AGMARK Special Grade (Green Seal)', 'FSSAI Certified Pure Ghee'],
    ingredients: ['100% Clarified Pure Cow Butterfat', 'Natural Beta-Carotene Vitamin A (2000 IU/100g)'],
    shelfLife: '9 months at room temperature',
    batchTestingVerified: true,
    qualityEvidence:
      'Baudouin test verified negative for vegetable fats (Vanaspati). Reichert-Meissl (RM) value certified at 28.5 (benchmark ≥ 26.0), confirming authentic dairy provenance and zero hydrogenated oils.',
    sourceOfInformation: 'National Dairy Research Institute (NDRI) Karnal Verified Report',
    qualityGrade: 'A+',
    valueScore: 5.0,
  },
  'Fortune Kachi Ghani Mustard Oil': {
    productName: 'Fortune Kachi Ghani Mustard Oil',
    brand: 'Fortune (Adani Wilmar)',
    manufacturer: 'Adani Wilmar Ltd.',
    countryOfOrigin: 'India',
    fssaiLicense: '10013021000861',
    certifications: ['FSSAI Certified', 'AGMARK Grade 1 (Raw Cold Pressed)'],
    ingredients: ['Cold Pressed Pure Mustard Oil', 'Fortified with Vitamin A & Vitamin D2'],
    shelfLife: '12 months from packing',
    batchTestingVerified: true,
    qualityEvidence:
      'Cold pressed from selected Indian mustard seeds. Natural pungency index (allyl isothiocyanate) verified at 0.32% w/w. Test verified free from Argemone Mexicana oil (nitric acid test pass).',
    sourceOfInformation: 'FSSAI Standards & Food Testing Lab Ahmedabad Certificate of Analysis',
    qualityGrade: 'A',
    valueScore: 4.7,
  },
};

const DEFAULT_SHOPPING_LISTS: ShoppingList[] = [
  {
    id: 'list-monthly',
    name: 'Monthly Kitchen Staples',
    icon: '🛒',
    lastModified: 'Yesterday',
    items: [
      { id: 'li-1', name: 'Aashirvaad Shudh Chakki Atta', size: '10 kg', qty: 1, checked: true, category: 'Atta, rice & dal', preferredBrand: 'ITC Aashirvaad' },
      { id: 'li-2', name: 'Fortune Kachi Ghani Mustard Oil', size: '2 L', qty: 1, checked: false, category: 'Home essentials', preferredBrand: 'Fortune' },
      { id: 'li-3', name: 'Madhur Pure & Hygienic Sugar', size: '5 kg', qty: 1, checked: false, category: 'Home essentials' },
      { id: 'li-4', name: 'Tata Salt Vaccum Evaporated', size: '1 kg', qty: 2, checked: true, category: 'Home essentials', preferredBrand: 'Tata Salt' },
      { id: 'li-5', name: 'Kohinoor Traditional Basmati Rice', size: '5 kg', qty: 1, checked: false, category: 'Atta, rice & dal' },
    ],
  },
  {
    id: 'list-weekly',
    name: 'Weekly Fresh & Dairy',
    icon: '🥬',
    lastModified: 'Today',
    items: [
      { id: 'li-6', name: 'Vita Full Cream Milk', size: '500 ml', qty: 4, checked: true, category: 'Dairy & eggs', preferredBrand: 'Vita Haryana' },
      { id: 'li-7', name: 'Fresh Farm Tomatoes (Desi)', size: '1 kg', qty: 1, checked: false, category: 'Fruits & vegetables' },
      { id: 'li-8', name: 'Amul Salted Makkhan (Butter)', size: '100 g', qty: 1, checked: false, category: 'Dairy & eggs', preferredBrand: 'Amul' },
      { id: 'li-9', name: 'Kisan Fresh Coriander & Mint Bunch', size: '100 g', qty: 1, checked: false, category: 'Fruits & vegetables' },
    ],
  },
];

const DEFAULT_DEPLETION_ITEMS: DepletionItem[] = [
  {
    id: 'dep-1',
    productName: 'Vita Full Cream Milk',
    category: 'Dairy & eggs',
    packSize: '500 ml',
    daysRemaining: 1,
    depletionRate: '1 packet daily',
    suggestedQty: 2,
    estimatedPrice: 66,
    bestShop: 'Verma Kirana & General Store',
  },
  {
    id: 'dep-2',
    productName: 'Aashirvaad Shudh Chakki Atta',
    category: 'Atta, rice & dal',
    packSize: '5 kg',
    daysRemaining: 3,
    depletionRate: '350g daily family consumption',
    suggestedQty: 1,
    estimatedPrice: 245,
    bestShop: 'Garg Supermarket & Daily Needs',
  },
  {
    id: 'dep-3',
    productName: 'Fortune Kachi Ghani Mustard Oil',
    category: 'Home essentials',
    packSize: '1 L',
    daysRemaining: 6,
    depletionRate: '70ml daily cooking',
    suggestedQty: 1,
    estimatedPrice: 168,
    bestShop: 'Verma Kirana & General Store',
  },
  {
    id: 'dep-4',
    productName: 'Madhur Pure & Hygienic Sugar',
    category: 'Home essentials',
    packSize: '1 kg',
    daysRemaining: 9,
    depletionRate: '100g daily tea & breakfast',
    suggestedQty: 2,
    estimatedPrice: 108,
    bestShop: 'Aggarwal Departmental Store',
  },
];

const DEFAULT_PREFERENCES: CustomerPreferences = {
  optimizationPriority: 'Best Value',
  allowMultiShopSplit: true,
  preferSingleShop: false,
  preferredFulfillment: 'Delivery',
  organicOnly: false,
  monthlyBudget: 8000,
  preferredBrands: ['Vita Haryana', 'ITC Aashirvaad', 'Amul', 'Fortune', 'Tata Salt'],
};

// ---------------- LOCAL STORAGE UTILS ----------------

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

// ---------------- PUBLIC API ----------------

export const customerStore = {
  // Orders
  getOrders(): CustomerOrder[] {
    return safeGet<CustomerOrder[]>('ook_customer_orders', DEFAULT_ORDERS);
  },
  saveOrder(newOrder: CustomerOrder): CustomerOrder[] {
    const list = this.getOrders();
    const updated = [newOrder, ...list.filter((o) => o.id !== newOrder.id)];
    safeSet('ook_customer_orders', updated);

    // Also automatically create a digital bill for this order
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
      paymentMethod: newOrder.paymentMethod.includes('UPI') ? 'UPI' : newOrder.paymentMethod.includes('Cash') ? 'Cash' : 'Online',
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

  // Digital Bills
  getBills(): DigitalBill[] {
    return safeGet<DigitalBill[]>('ook_customer_bills', DEFAULT_BILLS);
  },
  saveBill(bill: DigitalBill): DigitalBill[] {
    const list = this.getBills();
    const updated = [bill, ...list.filter((b) => b.id !== bill.id)];
    safeSet('ook_customer_bills', updated);
    return updated;
  },

  // Loyalty & Tiers
  getLoyalty(): CustomerLoyalty {
    return safeGet<CustomerLoyalty>('ook_customer_loyalty', DEFAULT_LOYALTY);
  },
  addPoints(amount: number): CustomerLoyalty {
    const current = this.getLoyalty();
    const newPoints = current.points + amount;
    const newLifetime = current.lifetimePoints + amount;

    // Determine tier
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

  // Customer Tokenized QR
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

  // Product Quality Info
  getProductQuality(productName: string): ProductQualityInfo | null {
    if (DEFAULT_QUALITY_DATABASE[productName]) {
      return DEFAULT_QUALITY_DATABASE[productName];
    }
    // Generic fallback for any item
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

  // Shopping Lists
  getShoppingLists(): ShoppingList[] {
    return safeGet<ShoppingList[]>('ook_customer_lists', DEFAULT_SHOPPING_LISTS);
  },
  saveShoppingLists(lists: ShoppingList[]): void {
    safeSet('ook_customer_lists', lists);
  },

  // Household Depletion
  getDepletionItems(): DepletionItem[] {
    return safeGet<DepletionItem[]>('ook_customer_depletion', DEFAULT_DEPLETION_ITEMS);
  },

  // Preferences & Budget
  getPreferences(): CustomerPreferences {
    return safeGet<CustomerPreferences>('ook_customer_prefs', DEFAULT_PREFERENCES);
  },
  savePreferences(prefs: CustomerPreferences): void {
    safeSet('ook_customer_prefs', prefs);
  },
};

