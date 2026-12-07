export interface DeliveryRouteItem {
  id: string;
  orderNumber: string;
  shopName: string;
  shopAddress: string;
  shopCoords: [number, number];
  shopPhone: string;
  customerName: string;
  customerAddress: string;
  customerCoords: [number, number];
  customerPhone: string;
  payout: number;
  paymentType: 'Prepaid UPI' | 'Cash on Delivery' | 'Prepaid Card';
  orderTotal: number;
  itemsSummary: string;
  distanceKm: number;
  etaMins: number;
  specialNote?: string;
  routeCoords: [number, number][];
}

// MOCK: replaced in WP-8b (live delivery jobs assigned via dispatch API)
export const panipatDeliveries: DeliveryRouteItem[] = [
  {
    id: '1042',
    orderNumber: '#OOK-1042',
    shopName: 'Sharma General Store',
    shopAddress: 'Model Town Market, Panipat',
    shopCoords: [29.3909, 76.9635],
    shopPhone: '+919812011223',
    customerName: 'Ananya Sharma',
    customerAddress: 'House 42, Sector 11, Panipat',
    customerCoords: [29.3820, 76.9540],
    customerPhone: '+919812345678',
    payout: 45,
    paymentType: 'Prepaid UPI',
    orderTotal: 450,
    itemsSummary: '4 items · Amul Butter, Wheat Atta, Fresh Milk, Salt',
    distanceKm: 2.1,
    etaMins: 12,
    specialNote: 'Leave at security gate if no answer on intercom',
    routeCoords: [
      [29.3955, 76.9685], // Rider origin
      [29.3935, 76.9660],
      [29.3909, 76.9635], // Shop
      [29.3875, 76.9595],
      [29.3845, 76.9565],
      [29.3820, 76.9540], // Drop
    ],
  },
  {
    id: '1045',
    orderNumber: '#OOK-1045',
    shopName: 'Gupta Supermarket',
    shopAddress: 'GT Road Near Bus Stand, Panipat',
    shopCoords: [29.3980, 76.9750],
    shopPhone: '+919812122334',
    customerName: 'Priya Nair',
    customerAddress: 'Flat 302, Assandh Road, Panipat',
    customerCoords: [29.3880, 76.9850],
    customerPhone: '+919812567890',
    payout: 55,
    paymentType: 'Cash on Delivery',
    orderTotal: 290,
    itemsSummary: '2 items · Basmati Rice 5kg, Fortune Sunflower Oil',
    distanceKm: 3.2,
    etaMins: 18,
    specialNote: 'Collect ₹290 Cash on Delivery upon drop-off',
    routeCoords: [
      [29.3955, 76.9685], // Rider origin
      [29.3970, 76.9715],
      [29.3980, 76.9750], // Shop
      [29.3945, 76.9790],
      [29.3915, 76.9820],
      [29.3880, 76.9850], // Drop
    ],
  },
  {
    id: '1048',
    orderNumber: '#OOK-1048',
    shopName: 'Fresh Farm Dairy & Bakery',
    shopAddress: 'Sukhdev Nagar Main Road, Panipat',
    shopCoords: [29.4040, 76.9610],
    shopPhone: '+919812233445',
    customerName: 'Rohan Verma',
    customerAddress: 'Villa 88, HUDA Sector 12, Panipat',
    customerCoords: [29.4120, 76.9720],
    customerPhone: '+919812789012',
    payout: 65,
    paymentType: 'Prepaid Card',
    orderTotal: 520,
    itemsSummary: '5 items · Organic Paneer, Brown Eggs, Bread, Curd, Milk',
    distanceKm: 2.8,
    etaMins: 15,
    specialNote: 'Fragile: Fresh eggs & bakery bread in package',
    routeCoords: [
      [29.3955, 76.9685], // Rider origin
      [29.3995, 76.9650],
      [29.4040, 76.9610], // Shop
      [29.4075, 76.9655],
      [29.4100, 76.9690],
      [29.4120, 76.9720], // Drop
    ],
  },
  {
    id: '1051',
    orderNumber: '#OOK-1051',
    shopName: 'Aggarwal Sweets & Snacks',
    shopAddress: 'Railway Road, Panipat',
    shopCoords: [29.3940, 76.9700],
    shopPhone: '+919812344556',
    customerName: 'Kavita Mehta',
    customerAddress: 'Block C, Ansals Sushant City, Panipat',
    customerCoords: [29.4150, 76.9890],
    customerPhone: '+919812901234',
    payout: 70,
    paymentType: 'Prepaid UPI',
    orderTotal: 680,
    itemsSummary: '3 items · Samosa 6-pack, Gulab Jamun Box, Dhokla',
    distanceKm: 4.1,
    etaMins: 22,
    specialNote: 'Keep bag upright for warm syrupy sweets',
    routeCoords: [
      [29.3955, 76.9685], // Rider origin
      [29.3940, 76.9700], // Shop
      [29.4010, 76.9770],
      [29.4085, 76.9835],
      [29.4150, 76.9890], // Drop
    ],
  },
];
