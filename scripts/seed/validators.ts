const GSTIN_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Computes the official GSTIN mod-36 check character for a 14-char prefix.
 */
export function computeGstinCheckChar(prefix14: string): string {
  if (!/^[0-9A-Z]{14}$/.test(prefix14)) {
    throw new Error(`Invalid GSTIN 14-char prefix: ${prefix14}`);
  }
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const codePoint = GSTIN_ALPHABET.indexOf(prefix14[i]);
    if (codePoint < 0) {
      throw new Error(`Invalid character in GSTIN: ${prefix14[i]}`);
    }
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }
  const remainder = sum % 36;
  const checkCodePoint = (36 - remainder) % 36;
  return GSTIN_ALPHABET[checkCodePoint];
}

/** Verifies whether a 15-character GSTIN string passes the mod-36 check digit rule. */
export function isValidGstinChecksum(gstin: string): boolean {
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
    return false;
  }
  return computeGstinCheckChar(gstin.slice(0, 14)) === gstin[14];
}

/**
 * Generates a synthetic 15-char GSTIN with:
 * - Valid 2-digit state code & valid mod-36 check digit
 * - Invalid 4th PAN holder character ('X', never assigned to real taxpayers)
 */
export function makeSyntheticGstin(stateCode: string, fourDigits: string, entityNo = '1'): string {
  const paddedDigits = fourDigits.padStart(4, '0').slice(-4);
  // 2-digit state + 5-letter synthetic PAN ('TSTXM', 4th PAN char 'X' is invalid/unassigned) + 4 digits + 'Z' + entity + 'Z'
  const first14 = `${stateCode}TSTXM${paddedDigits}Z${entityNo}Z`;
  const checkChar = computeGstinCheckChar(first14);
  return `${first14}${checkChar}`;
}

/** Returns true if a GSTIN passes checksum AND carries synthetic test marker ('X' in 4th PAN char). */
export function isSyntheticTestGstin(gstin: string): boolean {
  return isValidGstinChecksum(gstin) && gstin[5] === 'X';
}

/** Computes exact EAN-13 mod-10 check digit for a 12-digit payload. */
export function computeEan13CheckDigit(digits12: string): string {
  if (!/^\d{12}$/.test(digits12)) {
    throw new Error(`Expected 12 digits for EAN-13 prefix, got "${digits12}"`);
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = Number(digits12[i]);
    sum += i % 2 === 0 ? d : d * 3;
  }
  return String((10 - (sum % 10)) % 10);
}

/**
 * Generates a valid-checksum synthetic EAN-13 barcode strictly in GS1 internal prefix 20-29
 * so dev barcodes never collide with real commercial GTINs.
 */
export function makeSyntheticEan13(index: number): string {
  const prefix2 = 20 + (index % 10);
  const body10 = String(1000000 + index).padStart(10, '0');
  const d12 = `${prefix2}${body10}`;
  return `${d12}${computeEan13CheckDigit(d12)}`;
}

export function isValidEan13(ean: string): boolean {
  if (!/^\d{13}$/.test(ean)) return false;
  return computeEan13CheckDigit(ean.slice(0, 12)) === ean[12];
}
