import type { Knex } from 'knex';
import { withTransaction } from '../db/knex.js';
import {
  mapNumber,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';
import type { CanonicalRoleCode, UserRecord } from '../repositories/interfaces.js';
import { UserRepo } from '../repositories/UserRepo.js';
import type { IOtpProvider } from './otpProvider.js';
import type { IRateLimiter, RateLimitConfig } from './rateLimiter.js';
import { hmacSha256Hex, resolveOtpHmacSecret, timingSafeEqualHex } from './tokenService.js';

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

  async requestOtp(rawPhone: unknown, clientIp: string): Promise<{ challengeId: string; expiresInSec: number }> {
    const phoneE164 = normalizeIndianPhone(rawPhone);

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
      throw new AuthError(429, 'OTP_COOLDOWN', `Please wait ${cooldownLim.retryAfterSec}s before requesting another OTP.`, cooldownLim.retryAfterSec);
    }

    const code = this.otpProvider.issueCode();
    try {
      await this.otpProvider.sendOtp(phoneE164, code);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OTP delivery unavailable';
      throw new AuthError(400, 'OTP_DELIVERY_BLOCKED', msg);
    }

    const challengeId = newUuid();
    const now = new Date();
    const expiresUtc = new Date(now.getTime() + 5 * 60 * 1000);
    const codeHash = hmacSha256Hex(`${challengeId}:${code}`, resolveOtpHmacSecret(this.env));

    await this.db('otp_challenge').insert({
      id: challengeId,
      phone_e164: phoneE164,
      code_hash: codeHash,
      expires_utc: expiresUtc,
      attempts: 0,
      consumed_utc: null,
      created_utc: now,
    });

    return { challengeId, expiresInSec: 300 };
  }

  async verifyChallengeAndResolveUser(params: {
    phone: unknown;
    code: unknown;
    challengeId?: unknown;
    fullName?: unknown;
  }): Promise<{
    user: UserRecord;
    activeRole: CanonicalRoleCode;
    roles: CanonicalRoleCode[];
    needsName: boolean;
  }> {
    const phoneE164 = normalizeIndianPhone(params.phone);
    const code = typeof params.code === 'string' ? params.code.trim() : '';
    if (!/^\d{6}$/.test(code)) {
      throw new AuthError(400, 'INVALID_OTP_FORMAT', 'OTP must be a 6-digit code.');
    }

    const challengeQuery = this.db('otp_challenge')
      .where({ phone_e164: phoneE164 })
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

    const cleanName = typeof params.fullName === 'string' ? params.fullName.trim() : '';
    return withTransaction(this.db, async (trx) => {
      await trx('otp_challenge').where({ id: chId }).update({ consumed_utc: new Date() });

      let user = await this.users.findByPhone(phoneE164, trx);
      let needsName = false;
      if (!user) {
        needsName = !cleanName;
        user = await this.users.upsertUser(
          {
            id: newUuid(),
            fullName: cleanName || 'Ook Mart Customer',
            phoneE164,
            isActive: true,
          },
          trx,
        );
        await this.users.grantRole(user.id, 'customer', trx);
      } else if (!user.isActive) {
        throw new AuthError(403, 'ACCOUNT_DISABLED', 'This account is inactive.');
      }

      const roleLinks = await this.users.listRoles(user.id, trx);
      const roles = roleLinks.filter((r) => r.isActive).map((r) => r.roleCode);
      const activeRole: CanonicalRoleCode = roles.includes('customer') ? 'customer' : roles[0] ?? 'customer';
      return { user, activeRole, roles, needsName };
    });
  }
}
