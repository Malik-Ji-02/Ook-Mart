import crypto from 'node:crypto';

export const SEED_PHONE_REGEX = /^\+9190000000\d{2}$/;

export interface IOtpProvider {
  readonly kind: 'dev' | 'production';
  issueCode(): string;
  sendOtp(phoneE164: string, code: string): Promise<void>;
}

/**
 * Dev-only OTP provider issuing fixed code `123456` with zero network/SMS transmission.
 * Allowed strictly when NODE_ENV === 'development' AND ALLOW_DEV_AUTH === 'true'.
 */
export class DevOtpProvider implements IOtpProvider {
  readonly kind = 'dev' as const;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    const nodeEnv = (env.NODE_ENV || '').trim().toLowerCase();
    const allowDev = (env.ALLOW_DEV_AUTH || '').trim().toLowerCase() === 'true';
    if (nodeEnv !== 'development' || !allowDev) {
      throw new Error('DevOtpProvider is only permitted when NODE_ENV=development and ALLOW_DEV_AUTH=true.');
    }
  }

  issueCode(): string {
    return '123456';
  }

  async sendOtp(_phoneE164: string, _code: string): Promise<void> {
    // Intentionally a no-op; never dispatches external SMS.
  }
}

/**
 * Production SMS provider stub (replace with TRAI DLT MSG91/Kaleyra adapter in launch prep).
 * Hard-blocks synthetic seeded numbers (+91 90000 000NN) and throws when unconfigured.
 */
export class ProductionOtpProvider implements IOtpProvider {
  readonly kind = 'production' as const;

  issueCode(): string {
    return String(crypto.randomInt(100000, 1000000));
  }

  async sendOtp(phoneE164: string, _code: string): Promise<void> {
    if (SEED_PHONE_REGEX.test(phoneE164)) {
      throw new Error('SMS delivery blocked for synthetic seeded phone numbers');
    }
    throw new Error('SMS provider not configured');
  }
}

export function resolveOtpProvider(env: NodeJS.ProcessEnv = process.env): IOtpProvider {
  const nodeEnv = (env.NODE_ENV || 'development').trim().toLowerCase();
  const allowDev = (env.ALLOW_DEV_AUTH || '').trim().toLowerCase() === 'true';
  if (nodeEnv === 'development' && allowDev) {
    return new DevOtpProvider(env);
  }
  return new ProductionOtpProvider();
}
