import { AuthError } from '../otpService.js';
import {
  maskBankAccount,
  validateIfsc,
  validatePan,
  validateUpiVpa,
} from './validators.js';

export interface ParsedKycBankInputs {
  panMasked?: string;
  bankIfsc?: string;
  bankAcctMask?: string;
  upiVpa?: string | null;
}

export function parseOptionalKycAndBank(input: {
  panNumber?: string | null;
  bankIfsc?: string | null;
  bankAccountNumber?: string | null;
  upiVpa?: string | null;
}): ParsedKycBankInputs {
  const out: ParsedKycBankInputs = {};

  if (input.panNumber && input.panNumber.trim()) {
    const p = validatePan(input.panNumber);
    if (!p.valid) throw new AuthError(400, 'INVALID_PAN', p.error || 'Invalid PAN.');
    out.panMasked = p.masked;
  }

  if (input.bankIfsc && input.bankIfsc.trim()) {
    const b = validateIfsc(input.bankIfsc);
    if (!b.valid) throw new AuthError(400, 'INVALID_IFSC', b.error || 'Invalid IFSC.');
    out.bankIfsc = b.normalized;
  }

  if (input.bankAccountNumber && input.bankAccountNumber.trim()) {
    const acctRes = maskBankAccount(input.bankAccountNumber);
    if (!acctRes.valid) {
      throw new AuthError(400, 'INVALID_BANK_ACCOUNT', acctRes.error || 'Bank account number must have 9 to 18 digits.');
    }
    out.bankAcctMask = acctRes.masked;
  }

  if (input.upiVpa !== undefined) {
    if (input.upiVpa && input.upiVpa.trim()) {
      const normalizedVpa = input.upiVpa.trim().toLowerCase();
      if (!validateUpiVpa(normalizedVpa)) {
        throw new AuthError(400, 'INVALID_UPI_VPA', 'Invalid UPI VPA (expected user@bankhandle).');
      }
      out.upiVpa = normalizedVpa;
    } else {
      out.upiVpa = null;
    }
  }

  return out;
}
