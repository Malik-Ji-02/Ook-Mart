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
  depletionRate: string;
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
