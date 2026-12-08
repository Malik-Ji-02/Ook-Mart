const PROMO_WORDS = new Set([
  'pack', 'value', 'family', 'mega', 'super', 'jumbo', 'saver', 'offer',
  'combo', 'special', 'fresh', 'new', 'original', 'classic', 'pouch', 'box',
  'jar', 'bottle', 'tin', 'refill', 'pet', 'tetrapak', 'sachet', 'the', 'and',
]);

const BRAND_ALIASES: Record<string, string> = {
  'amul india': 'amul',
  'gcmmf': 'amul',
  'tata consumer': 'tata',
  'tata tea': 'tata tea',
  'hul': 'hindustan unilever',
  'itc': 'aashirvaad',
  'itc aashirvaad': 'aashirvaad',
  'mother dairy': 'mother dairy',
  'patanjali ayurved': 'patanjali',
};

const UNIT_CANON: Record<string, { unit: string; factor: number }> = {
  g: { unit: 'g', factor: 1 },
  gm: { unit: 'g', factor: 1 },
  gms: { unit: 'g', factor: 1 },
  gram: { unit: 'g', factor: 1 },
  grams: { unit: 'g', factor: 1 },
  kg: { unit: 'g', factor: 1000 },
  kgs: { unit: 'g', factor: 1000 },
  kilogram: { unit: 'g', factor: 1000 },
  kilograms: { unit: 'g', factor: 1000 },
  ml: { unit: 'ml', factor: 1 },
  millilitre: { unit: 'ml', factor: 1 },
  milliliter: { unit: 'ml', factor: 1 },
  l: { unit: 'ml', factor: 1000 },
  lt: { unit: 'ml', factor: 1000 },
  ltr: { unit: 'ml', factor: 1000 },
  ltrs: { unit: 'ml', factor: 1000 },
  liter: { unit: 'ml', factor: 1000 },
  liters: { unit: 'ml', factor: 1000 },
  litre: { unit: 'ml', factor: 1000 },
  litres: { unit: 'ml', factor: 1000 },
  pc: { unit: 'pcs', factor: 1 },
  pcs: { unit: 'pcs', factor: 1 },
  piece: { unit: 'pcs', factor: 1 },
  pieces: { unit: 'pcs', factor: 1 },
  unit: { unit: 'pcs', factor: 1 },
  units: { unit: 'pcs', factor: 1 },
  dozen: { unit: 'pcs', factor: 12 },
  doz: { unit: 'pcs', factor: 12 },
  tab: { unit: 'pcs', factor: 1 },
  tabs: { unit: 'pcs', factor: 1 },
};

export function normalizeTextTokens(raw: string): string {
  const cleaned = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’"`]/g, '')
    .replace(/[^a-z0-9\s.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = cleaned
    .split(' ')
    .filter((tok) => tok.length > 0 && !PROMO_WORDS.has(tok));
  return tokens.join(' ');
}

export function normalizeBrand(raw: string): string {
  const base = normalizeTextTokens(raw);
  return BRAND_ALIASES[base] ?? base;
}

export function normalizeItemName(raw: string): string {
  // Strip trailing inline quantity expressions like "500g" or "1 l" when duplicating packQty
  const withoutTrailingSize = raw.replace(/\b\d+(?:\.\d+)?\s*(?:kg|kgs|g|gm|gms|ml|l|lt|ltr|litre|litres|liter|pcs|pc|pack)\b/gi, ' ');
  return normalizeTextTokens(withoutTrailingSize) || normalizeTextTokens(raw);
}

export function normalizeQuantityUnit(rawQty: string | number, rawUnit: string): {
  normQty: string;
  normUnit: string;
} {
  const qtyStr = String(rawQty).trim();
  const combinedMatch = `${qtyStr} ${String(rawUnit || '').trim()}`
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?$/);

  const num = combinedMatch ? Number(combinedMatch[1]) : Number(qtyStr);
  const unitToken = (combinedMatch?.[2] || rawUnit || 'pcs').trim().toLowerCase().replace(/\./g, '');
  const spec = UNIT_CANON[unitToken];

  if (!Number.isFinite(num) || num <= 0) {
    return {
      normQty: normalizeTextTokens(qtyStr) || '1',
      normUnit: spec?.unit || unitToken || 'pcs',
    };
  }

  if (spec) {
    const baseNum = num * spec.factor;
    const rounded = Math.round(baseNum * 1000) / 1000;
    return {
      normQty: Number.isInteger(rounded) ? String(rounded) : String(rounded),
      normUnit: spec.unit,
    };
  }

  return {
    normQty: Number.isInteger(num) ? String(num) : String(Math.round(num * 1000) / 1000),
    normUnit: unitToken || 'pcs',
  };
}

export function normalizeCatalogSignature(input: {
  brand: string;
  itemName: string;
  packQty: string | number;
  packUnit: string;
}) {
  const { normQty, normUnit } = normalizeQuantityUnit(input.packQty, input.packUnit);
  let normBrand = normalizeBrand(input.brand);
  let normName = normalizeItemName(input.itemName);
  // Remove redundant leading brand prefix inside itemName if already captured in brand
  if (normBrand && normName.startsWith(`${normBrand} `)) {
    normName = normName.slice(normBrand.length + 1).trim();
  }
  if (normBrand === 'tata' && normName.startsWith('tea ')) {
    normBrand = 'tata tea';
    normName = normName.slice(4).trim();
  }
  return { normBrand, normName, normQty, normUnit };
}

export function cleanBarcodeEan(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 14) return null;
  return digits;
}

/** Hybrid Dice bigram + token Jaccard similarity in [0, 1] for fuzzy candidate scoring. */
export function computeCatalogSimilarity(a: string, b: string): number {
  const s1 = normalizeTextTokens(a);
  const s2 = normalizeTextTokens(b);
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  const t1 = new Set(s1.split(' '));
  const t2 = new Set(s2.split(' '));
  let interTokens = 0;
  for (const t of t1) if (t2.has(t)) interTokens++;
  const tokenJaccard = interTokens / new Set([...t1, ...t2]).size;

  const bigrams = (s: string) => {
    const arr: string[] = [];
    const compact = s.replace(/\s+/g, '');
    for (let i = 0; i < compact.length - 1; i++) arr.push(compact.slice(i, i + 2));
    return arr;
  };
  const b1 = bigrams(s1);
  const b2 = bigrams(s2);
  if (b1.length === 0 || b2.length === 0) return tokenJaccard;

  const counts = new Map<string, number>();
  for (const bg of b1) counts.set(bg, (counts.get(bg) || 0) + 1);
  let matches = 0;
  for (const bg of b2) {
    const c = counts.get(bg) || 0;
    if (c > 0) {
      counts.set(bg, c - 1);
      matches++;
    }
  }
  const dice = (2 * matches) / (b1.length + b2.length);
  return Math.round((tokenJaccard * 0.55 + dice * 0.45) * 1000) / 1000;
}
