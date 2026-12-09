import { validateUpiVpa } from '../billing/moneyEngine.js';

/**
 * Embedded Indian GST State / UT 2-digit codes.
 * Source: GST Portal (https://www.gst.gov.in/) — State/UT code directory.
 */
export const INDIAN_STATE_CODES: Readonly<Record<string, string>> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman & Diu (Merged)',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Pre-division)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
};

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const FSSAI_RE = /^\d{14}$/;
const VEH_REG_RE = /^[A-Z]{2}[0-9]{1,2}[A-Z0-9]{0,4}[0-9]{3,4}$/;
const DL_NUM_RE = /^[A-Z]{2}[0-9]{2}[A-Z0-9]{7,13}$/;
const RAW_AADHAAR_12_RE = /\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/;

export function computeGstinCheckDigit(first14: string): string {
  let factor = 1;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const codePoint = GSTIN_CHARS.indexOf(first14[i]);
    let digit = factor * codePoint;
    factor = factor === 2 ? 1 : 2;
    digit = Math.floor(digit / 36) + (digit % 36);
    sum += digit;
  }
  const rem = sum % 36;
  const checkCodePoint = (36 - rem) % 36;
  return GSTIN_CHARS[checkCodePoint];
}

export function validateGstin(raw: string): {
  valid: boolean;
  normalized: string;
  stateCode: string | null;
  error?: string;
} {
  const normalized = (raw || '').trim().toUpperCase();
  if (!GSTIN_RE.test(normalized)) {
    return { valid: false, normalized, stateCode: null, error: 'GSTIN must be 15 alphanumeric characters matching GST format.' };
  }
  const stateCode = normalized.slice(0, 2);
  if (!INDIAN_STATE_CODES[stateCode]) {
    return { valid: false, normalized, stateCode: null, error: `Invalid Indian state code prefix "${stateCode}".` };
  }
  const expected = computeGstinCheckDigit(normalized.slice(0, 14));
  if (normalized[14] !== expected) {
    return { valid: false, normalized, stateCode: null, error: 'GSTIN check digit mismatch.' };
  }
  return { valid: true, normalized, stateCode };
}

export function validatePan(raw: string): { valid: boolean; normalized: string; masked: string; error?: string } {
  const normalized = (raw || '').trim().toUpperCase();
  if (!PAN_RE.test(normalized)) {
    return { valid: false, normalized, masked: '', error: 'PAN must be 10 characters (5 letters, 4 digits, 1 letter).' };
  }
  return { valid: true, normalized, masked: maskPan(normalized) };
}

export function maskPan(pan: string): string {
  const clean = pan.trim().toUpperCase();
  if (clean.length !== 10) return '**********';
  return `${clean.slice(0, 2)}***${clean.slice(5)}`;
}

export function validateIfsc(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = (raw || '').trim().toUpperCase();
  if (!IFSC_RE.test(normalized)) {
    return { valid: false, normalized, error: 'IFSC must be 11 characters (4 bank letters, 0, and 6 branch chars).' };
  }
  return { valid: true, normalized };
}

export function maskBankAccount(acctRaw: string): { valid: boolean; masked: string; error?: string } {
  const digits = (acctRaw || '').replace(/[\s-]/g, '');
  if (!/^\d{9,18}$/.test(digits)) {
    return { valid: false, masked: '', error: 'Bank account number must be 9 to 18 digits.' };
  }
  return { valid: true, masked: `${'X'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}` };
}

export function validateFssai(
  raw: string,
  expiryIso?: string | null,
  now: Date = new Date(),
): { valid: boolean; normalized: string; error?: string } {
  const normalized = (raw || '').replace(/\s+/g, '');
  if (!FSSAI_RE.test(normalized)) {
    return { valid: false, normalized, error: 'FSSAI license/registration must be exactly 14 digits.' };
  }
  if (expiryIso) {
    const exp = Date.parse(expiryIso);
    if (!Number.isFinite(exp)) {
      return { valid: false, normalized, error: 'FSSAI expiry date is invalid.' };
    }
    if (exp <= now.getTime()) {
      return { valid: false, normalized, error: 'FSSAI license has expired.' };
    }
  }
  return { valid: true, normalized };
}

export function validateVehicleReg(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = (raw || '').replace(/[\s-]+/g, '').toUpperCase();
  if (!VEH_REG_RE.test(normalized)) {
    return { valid: false, normalized, error: 'Vehicle registration must match Indian RTO format (e.g. HR06AB1234).' };
  }
  return { valid: true, normalized };
}

export function validateDrivingLicence(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = (raw || '').replace(/[\s-]+/g, '').toUpperCase();
  if (!DL_NUM_RE.test(normalized)) {
    return { valid: false, normalized, error: 'Driving licence number must start with 2 state letters + RTO code + licence digits.' };
  }
  return { valid: true, normalized };
}

export { validateUpiVpa };

/**
 * Hard rule: Ook Mart v1 never collects raw 12-digit Aadhaar numbers or Aadhaar document images.
 */
import { AuthError } from '../otpService.js';

export function assertNoAadhaarData(payload: object): void {
  for (const [k, v] of Object.entries(payload)) {
    if (k.toLowerCase().includes('aadhaar') || k.toLowerCase().includes('aadhar')) {
      throw new AuthError(400, 'AADHAAR_PROHIBITED', 'Aadhaar collection is prohibited in v1.');
    }
    if (typeof v === 'string' && RAW_AADHAAR_12_RE.test(v)) {
      const lower = k.toLowerCase();
      // Allow known non-Aadhaar numeric identifiers (14-digit FSSAI, 9-18 digit bank accounts, UTRs, DL numbers).
      if (!lower.includes('fssai') && !lower.includes('acct') && !lower.includes('account') && !lower.includes('utr') && !lower.includes('dlnum')) {
        throw new AuthError(400, 'AADHAAR_PROHIBITED', 'Raw 12-digit Aadhaar-like identifiers cannot be submitted.');
      }
    }
  }
}
