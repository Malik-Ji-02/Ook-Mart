import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanBarcodeEan,
  computeCatalogSimilarity,
  normalizeCatalogSignature,
  normalizeQuantityUnit,
} from '../../server/services/catalogNormalizer.js';

const EQUIVALENT_PAIRS: Array<[
  { brand: string; itemName: string; packQty: string | number; packUnit: string },
  { brand: string; itemName: string; packQty: string | number; packUnit: string },
]> = [
  [{ brand: 'Amul', itemName: 'Amul Gold Full Cream Milk', packQty: '1', packUnit: 'L' }, { brand: 'GCMMF', itemName: 'Gold Full Cream Milk 1L', packQty: 1000, packUnit: 'ml' }],
  [{ brand: 'Vita', itemName: 'Full Cream Milk', packQty: '500', packUnit: 'ml' }, { brand: 'vita', itemName: 'Full Cream Milk (New Pack)', packQty: 0.5, packUnit: 'litre' }],
  [{ brand: 'Aashirvaad', itemName: 'Shudh Chakki Atta', packQty: '5', packUnit: 'kg' }, { brand: 'ITC Aashirvaad', itemName: 'Aashirvaad Shudh Chakki Atta 5kg', packQty: 5000, packUnit: 'gms' }],
  [{ brand: 'Tata', itemName: 'Tata Salt Vacuum Evaporated', packQty: '1', packUnit: 'kg' }, { brand: 'TATA', itemName: 'Salt Vacuum Evaporated', packQty: 1000, packUnit: 'grams' }],
  [{ brand: 'Fortune', itemName: 'Kachi Ghani Mustard Oil', packQty: 1, packUnit: 'Ltr' }, { brand: 'Fortune', itemName: 'Kachi Ghani Mustard Oil Family Pack', packQty: 1000, packUnit: 'ml' }],
  [{ brand: 'Daawat', itemName: 'Super Basmati Rice', packQty: 5, packUnit: 'kgs' }, { brand: 'daawat', itemName: 'Super Basmati Rice Value Pack', packQty: 5000, packUnit: 'g' }],
  [{ brand: 'Patanjali', itemName: 'Cow Ghee Jar', packQty: 500, packUnit: 'ml' }, { brand: 'Patanjali Ayurved', itemName: 'Cow Ghee', packQty: 0.5, packUnit: 'ltr' }],
  [{ brand: 'MDH', itemName: 'Deggi Mirch', packQty: 100, packUnit: 'gm' }, { brand: 'mdh', itemName: 'Deggi Mirch 100g Box', packQty: 0.1, packUnit: 'kg' }],
  [{ brand: 'Mother Dairy', itemName: 'Toned Milk Pouch', packQty: 1, packUnit: 'Liter' }, { brand: 'Mother Dairy', itemName: 'Toned Milk', packQty: 1000, packUnit: 'millilitre' }],
  [{ brand: 'Haldiram', itemName: 'Aloo Bhujia', packQty: 400, packUnit: 'g' }, { brand: 'Haldiram', itemName: 'Aloo Bhujia Saver Pack', packQty: 0.4, packUnit: 'kg' }],
  [{ brand: 'Britannia', itemName: 'Good Day Cashew Cookies', packQty: 200, packUnit: 'gm' }, { brand: 'Britannia', itemName: 'Good Day Cashew Cookies Combo', packQty: 200, packUnit: 'g' }],
  [{ brand: 'Maggi', itemName: '2-Minute Masala Noodles', packQty: 280, packUnit: 'g' }, { brand: 'Maggi', itemName: '2 Minute Masala Noodles', packQty: 280, packUnit: 'gms' }],
  [{ brand: 'Parle', itemName: 'Parle-G Gold Biscuits', packQty: 1, packUnit: 'kg' }, { brand: 'Parle', itemName: 'G Gold Biscuits 1000g', packQty: 1000, packUnit: 'g' }],
  [{ brand: 'Surf Excel', itemName: 'Easy Wash Detergent Powder', packQty: 1.5, packUnit: 'kg' }, { brand: 'Surf Excel', itemName: 'Easy Wash Detergent Powder', packQty: 1500, packUnit: 'gram' }],
  [{ brand: 'Dove', itemName: 'Cream Beauty Bathing Bar', packQty: 125, packUnit: 'gm' }, { brand: 'Dove', itemName: 'Cream Beauty Bathing Bar New', packQty: 125, packUnit: 'g' }],
  [{ brand: 'Colgate', itemName: 'MaxFresh Gel Toothpaste', packQty: 150, packUnit: 'g' }, { brand: 'Colgate', itemName: 'MaxFresh Gel Toothpaste', packQty: 0.15, packUnit: 'kg' }],
  [{ brand: 'Tata Tea', itemName: 'Gold Assam Leaves', packQty: 250, packUnit: 'gms' }, { brand: 'Tata Consumer', itemName: 'Tata Tea Gold Assam Leaves', packQty: 0.25, packUnit: 'kg' }],
  [{ brand: 'Saffola', itemName: 'Gold Blended Oil', packQty: 2, packUnit: 'Litres' }, { brand: 'Saffola', itemName: 'Gold Blended Oil Jar', packQty: 2000, packUnit: 'ml' }],
  [{ brand: 'Dettol', itemName: 'Antiseptic Liquid', packQty: 550, packUnit: 'ml' }, { brand: 'Dettol', itemName: 'Antiseptic Liquid Bottle', packQty: 0.55, packUnit: 'lt' }],
  [{ brand: 'Lizol', itemName: 'Citrus Disinfectant Floor Cleaner', packQty: 2, packUnit: 'L' }, { brand: 'Lizol', itemName: 'Citrus Disinfectant Floor Cleaner Bottle', packQty: 2000, packUnit: 'ml' }],
  [{ brand: 'Harpic', itemName: 'Power Plus Original', packQty: 1, packUnit: 'litre' }, { brand: 'Harpic', itemName: 'Power Plus Original', packQty: 1000, packUnit: 'ml' }],
  [{ brand: 'Red Label', itemName: 'Natural Care Tea', packQty: 500, packUnit: 'g' }, { brand: 'Red Label', itemName: 'Natural Care Tea Family Pack', packQty: 0.5, packUnit: 'kg' }],
  [{ brand: 'Bournvita', itemName: 'Health Drink Refill', packQty: 750, packUnit: 'gm' }, { brand: 'Bournvita', itemName: 'Health Drink', packQty: 0.75, packUnit: 'kg' }],
  [{ brand: 'Pears', itemName: 'Pure & Gentle Soap', packQty: 125, packUnit: 'gms' }, { brand: 'Pears', itemName: 'Pure Gentle Soap', packQty: 125, packUnit: 'g' }],
  [{ brand: 'India Gate', itemName: 'Feast Rozzana Rice', packQty: 5, packUnit: 'kg' }, { brand: 'India Gate', itemName: 'Feast Rozzana Rice', packQty: 5000, packUnit: 'g' }],
  [{ brand: 'Everest', itemName: 'Garam Masala', packQty: 100, packUnit: 'g' }, { brand: 'Everest', itemName: 'Garam Masala Special Box', packQty: 100, packUnit: 'gm' }],
  [{ brand: 'Nestle', itemName: 'a+ Nourish Dahi', packQty: 400, packUnit: 'g' }, { brand: 'Nestle', itemName: 'a Nourish Dahi', packQty: 400, packUnit: 'gram' }],
  [{ brand: 'Real', itemName: 'Fruit Power Mixed Fruit', packQty: 1, packUnit: 'L' }, { brand: 'Real', itemName: 'Fruit Power Mixed Fruit TetraPak', packQty: 1000, packUnit: 'ml' }],
  [{ brand: 'Tropicana', itemName: '100% Orange Juice', packQty: 1, packUnit: 'L' }, { brand: 'Tropicana', itemName: '100 Orange Juice Offer', packQty: 1000, packUnit: 'ml' }],
  [{ brand: 'Kissan', itemName: 'Fresh Tomato Ketchup', packQty: 950, packUnit: 'gm' }, { brand: 'Kissan', itemName: 'Fresh Tomato Ketchup', packQty: 0.95, packUnit: 'kg' }],
  [{ brand: 'Farm Fresh', itemName: 'Brown Eggs Tray', packQty: 1, packUnit: 'dozen' }, { brand: 'Farm Fresh', itemName: 'Brown Eggs Tray', packQty: 12, packUnit: 'pcs' }],
  [{ brand: 'Vim', itemName: 'Dishwash Gel Lemon', packQty: 750, packUnit: 'ml' }, { brand: 'Vim', itemName: 'Dishwash Gel Lemon Bottle', packQty: 0.75, packUnit: 'l' }],
  [{ brand: 'Gowardhan', itemName: 'Pure Cow Ghee', packQty: 1, packUnit: 'Litre' }, { brand: 'Gowardhan', itemName: 'Pure Cow Ghee Tin', packQty: 1000, packUnit: 'ml' }],
  [{ brand: 'Fortune', itemName: 'Sunlite Refined Sunflower Oil', packQty: 5, packUnit: 'ltr' }, { brand: 'Fortune', itemName: 'Sunlite Refined Sunflower Oil', packQty: 5000, packUnit: 'ml' }],
  [{ brand: 'Catch', itemName: 'Turmeric Powder Haldi', packQty: 200, packUnit: 'g' }, { brand: 'Catch', itemName: 'Turmeric Powder Haldi 200g', packQty: 0.2, packUnit: 'kg' }],
  [{ brand: 'Dairy Milk', itemName: 'Cadbury Silk Chocolate', packQty: 60, packUnit: 'gm' }, { brand: 'Dairy Milk', itemName: 'Cadbury Silk Chocolate', packQty: 60, packUnit: 'g' }],
  [{ brand: 'Nivea', itemName: 'Soft Light Moisturising Cream', packQty: 300, packUnit: 'ml' }, { brand: 'Nivea', itemName: 'Soft Light Moisturising Cream Jar', packQty: 0.3, packUnit: 'L' }],
  [{ brand: 'GoodKnight', itemName: 'Gold Flash Refill', packQty: 45, packUnit: 'ml' }, { brand: 'GoodKnight', itemName: 'Gold Flash', packQty: 45, packUnit: 'milliliter' }],
  [{ brand: 'Ariel', itemName: 'Matic Front Load Detergent', packQty: 4, packUnit: 'kg' }, { brand: 'Ariel', itemName: 'Matic Front Load Detergent Jumbo', packQty: 4000, packUnit: 'g' }],
  [{ brand: 'Paper Boat', itemName: 'Aamras Mango Drink', packQty: 250, packUnit: 'ml' }, { brand: 'Paper Boat', itemName: 'Aamras Mango Drink Pouch', packQty: 0.25, packUnit: 'l' }],
];

const DISTINCT_PAIRS: Array<[
  { brand: string; itemName: string; packQty: string | number; packUnit: string },
  { brand: string; itemName: string; packQty: string | number; packUnit: string },
]> = [
  [{ brand: 'Amul', itemName: 'Gold Milk', packQty: 500, packUnit: 'ml' }, { brand: 'Amul', itemName: 'Gold Milk', packQty: 1, packUnit: 'L' }],
  [{ brand: 'Amul', itemName: 'Gold Milk', packQty: 500, packUnit: 'ml' }, { brand: 'Amul', itemName: 'Taaza Toned Milk', packQty: 500, packUnit: 'ml' }],
  [{ brand: 'Tata', itemName: 'Rock Salt', packQty: 1, packUnit: 'kg' }, { brand: 'Tata', itemName: 'Iodised Salt', packQty: 1, packUnit: 'kg' }],
  [{ brand: 'Fortune', itemName: 'Mustard Oil', packQty: 1, packUnit: 'L' }, { brand: 'Fortune', itemName: 'Soyabean Oil', packQty: 1, packUnit: 'L' }],
];

test('1. Equivalent product normalization matches across 40+ Indian FMCG unit & fluff variations', () => {
  assert.ok(EQUIVALENT_PAIRS.length >= 40);
  for (let i = 0; i < EQUIVALENT_PAIRS.length; i++) {
    const [a, b] = EQUIVALENT_PAIRS[i];
    assert.deepEqual(
      normalizeCatalogSignature(a),
      normalizeCatalogSignature(b),
      `Expected pair #${i + 1} (${a.itemName} vs ${b.itemName}) to produce identical canonical signature`,
    );
  }
});

test('2. Distinct variants / pack sizes remain strictly separate signatures', () => {
  for (const [a, b] of DISTINCT_PAIRS) {
    assert.notDeepEqual(normalizeCatalogSignature(a), normalizeCatalogSignature(b));
  }
  assert.equal(cleanBarcodeEan('890-1030-894121'), '8901030894121');
  assert.equal(cleanBarcodeEan('1234'), null);
  assert.deepEqual(normalizeQuantityUnit('1', 'L'), { normQty: '1000', normUnit: 'ml' });
  assert.ok(computeCatalogSimilarity('Amul Gold Milk', 'Amul Gold Full Cream') > 0.45);
});
