export interface CatalogTemplate {
  cat: string;
  hsn: string;
  gstBps: number;
  brand: string;
  baseName: string;
  variants: Array<[string, string, number]>;
  hasFssai: boolean;
}

export const CATALOG_TEMPLATES: CatalogTemplate[] = [
  { cat: 'dairy', hsn: '0401', gstBps: 0, brand: 'Vita Demo Dairy', baseName: 'Pasteurized Full Cream Milk', variants: [['500', 'ml', 3300], ['1', 'L', 6500], ['12', 'pack', 76000]], hasFssai: true },
  { cat: 'dairy', hsn: '0401', gstBps: 0, brand: 'Amul Demo Dairy', baseName: 'Taaza Toned Milk', variants: [['500', 'ml', 2800], ['1', 'L', 5500], ['12', 'pack', 64000]], hasFssai: true },
  { cat: 'dairy', hsn: '0405', gstBps: 1200, brand: 'Amul Demo Dairy', baseName: 'Pasteurized Table Butter', variants: [['100', 'g', 5800], ['500', 'g', 28000], ['20', 'pack', 530000]], hasFssai: true },
  { cat: 'ghee_oils', hsn: '0405', gstBps: 1200, brand: 'Vita Demo Dairy', baseName: 'Pure Desi Cow Ghee', variants: [['200', 'ml', 14500], ['500', 'ml', 35000], ['1', 'L', 68000]], hasFssai: true },
  { cat: 'ghee_oils', hsn: '1515', gstBps: 500, brand: 'Fortune Demo Foods', baseName: 'Kachi Ghani Mustard Oil', variants: [['500', 'ml', 9500], ['1', 'L', 18000], ['5', 'L', 87500]], hasFssai: true },
  { cat: 'staples', hsn: '1101', gstBps: 0, brand: 'Aashirvaad Demo Mills', baseName: 'Shudh Chakki Atta', variants: [['1', 'kg', 5400], ['5', 'kg', 25500], ['10', 'kg', 48500]], hasFssai: true },
  { cat: 'staples', hsn: '1101', gstBps: 0, brand: 'Sharbati Demo Harvest', baseName: 'MP Sharbati Wheat Flour', variants: [['5', 'kg', 27000], ['10', 'kg', 52000], ['25', 'kg', 124000]], hasFssai: true },
  { cat: 'staples', hsn: '1006', gstBps: 500, brand: 'Kohinoor Demo Grains', baseName: 'Traditional Basmati Rice', variants: [['1', 'kg', 15500], ['5', 'kg', 74000], ['10', 'kg', 142000]], hasFssai: true },
  { cat: 'pulses', hsn: '0713', gstBps: 500, brand: 'Tata Sampann Demo', baseName: 'Unpolished Toor Dal', variants: [['500', 'g', 9600], ['1', 'kg', 18500], ['5', 'kg', 89500]], hasFssai: true },
  { cat: 'pulses', hsn: '0713', gstBps: 500, brand: 'Rajdhani Demo Pulses', baseName: 'Desi Chana Dal Split', variants: [['500', 'g', 5800], ['1', 'kg', 11200], ['5', 'kg', 54000]], hasFssai: true },
  { cat: 'staples', hsn: '1701', gstBps: 500, brand: 'Madhur Demo Sugars', baseName: 'Pure Sulphurless Sugar', variants: [['1', 'kg', 5800], ['5', 'kg', 28000], ['10', 'kg', 54000]], hasFssai: true },
  { cat: 'beverages', hsn: '0902', gstBps: 500, brand: 'Tata Tea Demo', baseName: 'Premium Desi Chai Leaves', variants: [['250', 'g', 15000], ['500', 'g', 29500], ['1', 'kg', 57000]], hasFssai: true },
  { cat: 'beverages', hsn: '2101', gstBps: 1800, brand: 'Bru Demo Roasters', baseName: 'Rich Roast Instant Coffee', variants: [['50', 'g', 13500], ['100', 'g', 26000], ['200', 'g', 49500]], hasFssai: true },
  { cat: 'snacks', hsn: '2106', gstBps: 1200, brand: 'Haldiram Demo Snacks', baseName: 'Nagpur Classic Bhujia Sev', variants: [['200', 'g', 5800], ['400', 'g', 11000], ['1', 'kg', 26500]], hasFssai: true },
  { cat: 'snacks', hsn: '1905', gstBps: 1800, brand: 'Britannia Demo Bakers', baseName: 'Marie Gold Crunchy Biscuits', variants: [['120', 'g', 2000], ['250', 'g', 4000], ['24', 'pack', 46000]], hasFssai: true },
  { cat: 'spices', hsn: '0910', gstBps: 500, brand: 'MDH Demo Spices', baseName: 'Haldi Powder Agmark', variants: [['100', 'g', 4200], ['200', 'g', 8000], ['500', 'g', 19200]], hasFssai: true },
  { cat: 'spices', hsn: '0910', gstBps: 500, brand: 'Everest Demo Spices', baseName: 'Garam Masala Blend', variants: [['50', 'g', 4800], ['100', 'g', 9200], ['10', 'pack', 88000]], hasFssai: true },
  { cat: 'personal_care', hsn: '3401', gstBps: 1800, brand: 'Dettol Demo Hygiene', baseName: 'Original Handwash Refill', variants: [['175', 'ml', 9900], ['675', 'ml', 21900], ['1500', 'ml', 44900]], hasFssai: false },
  { cat: 'personal_care', hsn: '3306', gstBps: 1800, brand: 'Colgate Demo Care', baseName: 'Strong Teeth Dental Cream', variants: [['100', 'g', 6800], ['200', 'g', 12800], ['12', 'pack', 78000]], hasFssai: false },
  { cat: 'home_care', hsn: '3402', gstBps: 1800, brand: 'Surf Excel Demo Care', baseName: 'Easy Wash Detergent Powder', variants: [['500', 'g', 7800], ['1', 'kg', 15000], ['4', 'kg', 56000]], hasFssai: false },
  { cat: 'home_care', hsn: '3402', gstBps: 1800, brand: 'Vim Demo Clean', baseName: 'Lemon Dishwash Gel', variants: [['250', 'ml', 5800], ['750', 'ml', 16500], ['2', 'L', 39900]], hasFssai: false },
  { cat: 'produce', hsn: '0803', gstBps: 0, brand: 'FarmFresh Demo Agro', baseName: 'Desi Yellow Bananas', variants: [['500', 'g', 3600], ['1', 'kg', 6800], ['5', 'kg', 32000]], hasFssai: true },
  { cat: 'produce', hsn: '0708', gstBps: 0, brand: 'Mandi Demo Greens', baseName: 'Fresh Green Peas Matar', variants: [['500', 'g', 4500], ['1', 'kg', 8500], ['5', 'kg', 40000]], hasFssai: true },
  { cat: 'bakery', hsn: '1905', gstBps: 500, brand: 'Harvest Demo Bakery', baseName: 'Whole Wheat Brown Bread', variants: [['400', 'g', 5000], ['800', 'g', 9500], ['10', 'pack', 46000]], hasFssai: true },
  { cat: 'noodles_pasta', hsn: '1902', gstBps: 1200, brand: 'Maggi Demo Foods', baseName: 'Masala Instant Noodles', variants: [['70', 'g', 1500], ['280', 'g', 5800], ['560', 'g', 11200]], hasFssai: true },
];
