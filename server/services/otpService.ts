import crypto from 'node:crypto';
import type { Knex } from 'knex';
import {
  mapNumber,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';
import { UserRepo } from '../repositories/UserRepo.js';
import type { IOtpProvider } from './otpProvider.js';
import type { IRateLimiter, RateLimitConfig } from './rateLimiter.js';
import { hmacSha256Hex, resolveOtpHmacSecret, timingSafeEqualHex } from './tokenService.js';

export type OtpPurpose = 'signup' | 'reset';

export class AuthError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSec?: number;

  constructor(status: number, code: string, message: string, retryAfterSec?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSec = retryAfterSec;
  }
}

export function normalizeIndianPhone(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new AuthError(400, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number.');
  }
  const digits = raw.replace(/[\s\-()]/g, '');
  let ten = digits;
  if (digits.startsWith('+91')) {
    ten = digits.slice(3);
  } else if (digits.startsWith('91') && digits.length === 12) {
    ten = digits.slice(2);
  }
  if (!/^[6-9]\d{9}$/.test(ten)) {
    throw new AuthError(400, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number starting with 6-9.');
  }
  return `+91${ten}`;
}

export function normalizeOtpPurpose(raw: unknown): OtpPurpose {
  if (raw === undefined || raw === null || raw === '') return 'signup';
  if (raw === 'signup' || raw === 'reset') return raw;
  throw new AuthError(400, 'INVALID_PURPOSE', 'OTP purpose must be signup or reset.');
}

export class OtpService {
  private readonly users: UserRepo;

  constructor(
    private readonly db: Knex,
    private readonly otpProvider: IOtpProvider,
    private readonly rateLimiter: IRateLimiter,
    private readonly rateConfig: RateLimitConfig,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    this.users = new UserRepo(db);
  }

  async requestOtp(
    rawPhone: unknown,
    clientIp: string,
    rawPurpose: unknown = 'signup',
  ): Promise<{ challengeId: string; expiresInSec: number; purpose: OtpPurpose }> {
    const phoneE164 = normalizeIndianPhone(rawPhone);
    const purpose = normalizeOtpPurpose(rawPurpose);

    const ipLim = await this.rateLimiter.consume(`otp:ip:${clientIp}`, this.rateConfig.otpIpDailyMax, 86_400);
    if (!ipLim.allowed) {
      throw new AuthError(429, 'RATE_LIMITED', 'Too many OTP requests from this network. Try later.', ipLim.retryAfterSec);
    }
    const phoneDayLim = await this.rateLimiter.consume(`otp:day:${phoneE164}`, this.rateConfig.otpDailyMax, 86_400);
    if (!phoneDayLim.allowed) {
      throw new AuthError(429, 'RATE_LIMITED', 'Daily OTP request limit reached for this number.', phoneDayLim.retryAfterSec);
    }
    const cooldownLim = await this.rateLimiter.consume(`otp:cd:${phoneE164}`, 1, this.rateConfig.otpCooldownSec);
    if (!cooldownLim.allowed) {
      throw new AuthError(
        429,
        'OTP_COOLDOWN',
        `Please wait ${cooldownLim.retryAfterSec}s before requesting another OTP.`,
        cooldownLim.retryAfterSec,
      );
    }

    // For forgot-password, never send an SMS if the phone does not exist, yet return an identical response.
    const shouldSendSms =
      purpose === 'signup' ? true : Boolean(await this.users.findByPhone(phoneE164));

    const code = this.otpProvider.issueCode();
    if (shouldSendSms) {
      try {
        await this.otpProvider.sendOtp(phoneE164, code);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'OTP delivery unavailable';
        throw new AuthError(400, 'OTP_DELIVERY_BLOCKED', msg);
      }
    }

    const challengeId = newUuid();
    const now = new Date();
    const expiresUtc = new Date(now.getTime() + 5 * 60 * 1000);
    const codeHash = hmacSha256Hex(`${challengeId}:${code}`, resolveOtpHmacSecret(this.env));

    await this.db('otp_challenge').insert({
      id: challengeId,
      phone_e164: phoneE164,
      purpose,
      code_hash: codeHash,
      expires_utc: expiresUtc,
      attempts: 0,
      consumed_utc: null,
      proof_token: null,
      proof_exp_utc: null,
      created_utc: now,
    });

    return { challengeId, expiresInSec: 300, purpose };
  }

  async verifyChallengeForProof(params: {
    phone: unknown;
    code: unknown;
    challengeId?: unknown;
    purpose?: unknown;
  }): Promise<{
    verified: true;
    purpose: OtpPurpose;
    alreadyRegistered: boolean;
    proofToken: string | null;
    expiresInSec: number;
  }> {
    const phoneE164 = normalizeIndianPhone(params.phone);
    const purpose = normalizeOtpPurpose(params.purpose);
    const code = typeof params.code === 'string' ? params.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      throw new AuthError(400, 'INVALID_OTP_FORMAT', 'OTP must be a 6-digit code.');
    }

    const challengeQuery = this.db('otp_challenge')
      .where({ phone_e164: phoneE164, purpose })
      .whereNull('consumed_utc')
      .orderBy('created_utc', 'desc');
    if (typeof params.challengeId === 'string' && params.challengeId.trim()) {
      challengeQuery.andWhere({ id: params.challengeId.trim() });
    }
    const ch = await challengeQuery.first();
    if (!ch) {
      throw new AuthError(401, 'INVALID_OTP', 'Invalid or expired OTP challenge.');
    }

    const chId = mapString(pickCol(ch, 'id'), 'id');
    const attempts = mapNumber(pickCol(ch, 'attempts'), 'attempts', { isInteger: true });
    const expiresIso = parseDbTimestampToUtcIso(pickCol(ch, 'expires_utc'));
    if (Date.parse(expiresIso) <= Date.now()) {
      throw new AuthError(401, 'OTP_EXPIRED', 'OTP has expired. Request a new code.');
    }
    if (attempts >= this.rateConfig.otpVerifyMaxAttempts) {
      throw new AuthError(429, 'OTP_ATTEMPTS_EXCEEDED', 'Maximum verification attempts exceeded. Request a new OTP.');
    }

    const expectedHash = mapString(pickCol(ch, 'code_hash'), 'code_hash');
    const suppliedHash = hmacSha256Hex(`${chId}:${code}`, resolveOtpHmacSecret(this.env));
    if (!timingSafeEqualHex(expectedHash, suppliedHash)) {
      await this.db('otp_challenge').where({ id: chId }).update({ attempts: attempts + 1 });
      if (attempts + 1 >= this.rateConfig.otpVerifyMaxAttempts) {
        throw new AuthError(429, 'OTP_ATTEMPTS_EXCEEDED', 'Maximum verification attempts exceeded. Request a new OTP.');
      }
      throw new AuthError(401, 'INVALID_OTP', 'Incorrect OTP code.');
    }

    const existingUser = await this.users.findByPhone(phoneE164);
    const now = new Date();
    if (purpose === 'signup' && existingUser) {
      await this.db('otp_challenge').where({ id: chId }).update({ consumed_utc: now });
      return {
        verified: true,
        purpose,
        alreadyRegistered: true,
        proofToken: null,
        expiresInSec: 0,
      };
    }

    const rawProof = crypto.randomBytes(32).toString('hex');
    const proofHash = hmacSha256Hex(rawProof, resolveOtpHmacSecret(this.env));
    const proofExp = new Date(now.getTime() + 15 * 60 * 1000);
    await this.db('otp_challenge').where({ id: chId }).update({
      consumed_utc: now,
      proof_token: proofHash,
      proof_exp_utc: proofExp,
    });

    return {
      verified: true,
      purpose,
      alreadyRegistered: false,
      proofToken: rawProof,
      expiresInSec: 900,
    };
  }

  async consumeProofToken(
    trx: Knex.Transaction,
    phoneE164: string,
    rawProofToken: unknown,
    expectedPurpose: OtpPurpose,
  ): Promise<void> {
    if (typeof rawProofToken !== 'string' || !rawProofToken.trim()) {
      throw new AuthError(401, 'INVALID_PROOF_TOKEN', 'Phone verification proof is missing or expired.');
    }
    const proofHash = hmacSha256Hex(rawProofToken.trim(), resolveOtpHmacSecret(this.env));
    const row = await trx('otp_challenge')
      .where({ phone_e164: phoneE164, purpose: expectedPurpose, proof_token: proofHash })
      .first();

    if (!row) {
      throw new AuthError(401, 'INVALID_PROOF_TOKEN', 'Phone verification proof is invalid or already used.');
    }
    const expIso = mapOptionalUtcIso(pickCol(row, 'proof_exp_utc'));
    if (!expIso || Date.parse(expIso) <= Date.now()) {
      throw new AuthError(401, 'PROOF_EXPIRED', 'Phone verification proof expired. Verify OTP again.');
    }
    await trx('otp_challenge')
      .where({ id: mapString(pickCol(row, 'id'), 'id') })
      .update({ proof_token: null, proof_exp_utc: null });
  }
}
