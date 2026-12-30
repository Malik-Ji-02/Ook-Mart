import type { Knex } from 'knex';
import { withTransaction } from '../db/knex.js';
import {
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  pickCol,
} from '../db/rowMapper.js';
import type { CanonicalRoleCode, UserRecord } from '../repositories/interfaces.js';
import { UserRepo } from '../repositories/UserRepo.js';
import { AuthError, normalizeIndianPhone, type OtpService } from './otpService.js';
import {
  hashPassword,
  validatePasswordPolicy,
  verifyDummyPassword,
  verifyPassword,
} from './passwordService.js';
import type { IRateLimiter } from './rateLimiter.js';
import { hmacSha256Hex, resolveOtpHmacSecret } from './tokenService.js';

export type SessionIssuer = (
  user: UserRecord,
  activeRole: CanonicalRoleCode,
  roles: CanonicalRoleCode[],
  familyId: string,
  trx: Knex.Transaction,
) => Promise<{
  accessToken: string;
  refreshToken: string;
  expiresInSec: number;
  activeRole: CanonicalRoleCode;
  roles: CanonicalRoleCode[];
  needsName: boolean;
  user: UserRecord;
}>;

export class PasswordAuthService {
  private readonly users: UserRepo;

  constructor(
    private readonly db: Knex,
    private readonly otpService: OtpService,
    private readonly rateLimiter: IRateLimiter,
    private readonly env: NodeJS.ProcessEnv = process.env,
    private readonly ensureQrRow: (userId: string, trx: Knex.Transaction) => Promise<unknown>,
  ) {
    this.users = new UserRepo(db);
  }

  async signupWithProof(
    params: { phone: unknown; name: unknown; password: unknown; proofToken: unknown; requestedRole?: unknown },
    issueSession: SessionIssuer,
  ) {
    const phoneE164 = normalizeIndianPhone(params.phone);
    const fullName = typeof params.name === 'string' ? params.name.trim() : '';
    if (fullName.length < 2 || fullName.length > 80) {
      throw new AuthError(400, 'INVALID_NAME', 'Full name must be between 2 and 80 characters.');
    }
    const requestedRole = params.requestedRole === undefined ? 'customer' : params.requestedRole;
    if (!['customer', 'shopkeeper', 'driver', 'wholesaler'].includes(String(requestedRole))) {
      throw new AuthError(400, 'INVALID_ROLE_REQUEST', 'Choose a valid account role.');
    }
    const password = typeof params.password === 'string' ? params.password : '';
    const policy = validatePasswordPolicy(password, { isAdmin: false, phone: phoneE164, name: fullName });
    if (!policy.valid) {
      throw new AuthError(400, 'WEAK_PASSWORD', policy.error || 'Password does not meet policy requirements.');
    }

    const pwHash = await hashPassword(password, this.env.PASSWORD_PEPPER);

    return withTransaction(this.db, async (trx) => {
      await this.otpService.consumeProofToken(trx, phoneE164, params.proofToken, 'signup');
      const existing = await this.users.findByPhone(phoneE164, trx);
      if (existing) {
        throw new AuthError(409, 'ACCOUNT_EXISTS', 'An account with this mobile number already exists. Please log in or reset password.');
      }

      const user = await this.users.upsertUser(
        {
          id: newUuid(),
          fullName,
          phoneE164,
          isActive: true,
        },
        trx,
      );
      await this.users.grantRole(user.id, 'customer', trx);
      if (requestedRole !== 'customer') {
        await this.users.requestPendingRole(user.id, requestedRole as 'shopkeeper' | 'driver' | 'wholesaler', trx);
      }
      await this.ensureQrRow(user.id, trx);

      const now = new Date();
      await trx('user_credential').insert({
        id: newUuid(),
        user_id: user.id,
        pw_hash: pwHash,
        pw_updated_utc: now,
        must_set_pw: 0,
        failed_count: 0,
        locked_until_utc: null,
        last_login_utc: now,
        reauth_until_utc: null,
      });

      await trx('bill_doc')
        .where({ cust_phone: phoneE164 })
        .whereNull('cust_user_id')
        .update({ cust_user_id: user.id });

      return issueSession(user, 'customer', ['customer'], newUuid(), trx);
    });
  }

  async loginWithPassword(
    params: { phone: unknown; password: unknown; clientIp: string },
    issueSession: SessionIssuer,
  ) {
    const phoneE164 = normalizeIndianPhone(params.phone);
    const password = typeof params.password === 'string' ? params.password : '';
    if (!password) {
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Incorrect phone number or password.');
    }

    const ipLim = await this.rateLimiter.consume(`pw:ip:${params.clientIp}`, 60, 60);
    if (!ipLim.allowed) {
      throw new AuthError(429, 'RATE_LIMITED', 'Too many login attempts from this network. Please wait.', ipLim.retryAfterSec);
    }

    const user = await this.users.findByPhone(phoneE164);
    const cred = user ? await this.db('user_credential').where({ user_id: user.id }).first() : null;
    const storedHash = cred ? mapOptionalString(pickCol(cred, 'pw_hash')) : null;
    const lockedIso = cred ? mapOptionalUtcIso(pickCol(cred, 'locked_until_utc')) : null;

    const mustSetPw = cred ? Number(pickCol(cred, 'must_set_pw') ?? 0) === 1 : false;
    const forceResetUtc = cred ? mapOptionalUtcIso(pickCol(cred, 'force_reset_utc')) : null;
    if (!user || !user.isActive || !cred || !storedHash || mustSetPw || forceResetUtc) {
      await verifyDummyPassword(password, this.env.PASSWORD_PEPPER);
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Incorrect phone number or password.');
    }

    if (lockedIso && Date.parse(lockedIso) > Date.now()) {
      await verifyDummyPassword(password, this.env.PASSWORD_PEPPER);
      const retrySec = Math.max(1, Math.ceil((Date.parse(lockedIso) - Date.now()) / 1000));
      throw new AuthError(429, 'ACCOUNT_LOCKED', 'Incorrect phone number or password.', retrySec);
    }

    const verified = await verifyPassword(password, storedHash, this.env.PASSWORD_PEPPER);
    if (!verified.ok) {
      const roles = (await this.users.listRoles(user.id)).filter((r) => r.isActive).map((r) => r.roleCode);
      const maxFails = roles.includes('admin') ? 3 : 5;
      const prevFails = mapNumber(pickCol(cred, 'failed_count'), 'failed_count', { isInteger: true });
      const nextFails = prevFails + 1;
      const updatePatch: Record<string, unknown> = { failed_count: nextFails };
      if (nextFails >= maxFails && nextFails % maxFails === 0) {
        const tier = Math.floor(nextFails / maxFails) - 1;
        const lockMinutes = Math.min(60, 15 * Math.pow(2, tier));
        updatePatch.locked_until_utc = new Date(Date.now() + lockMinutes * 60 * 1000);
      }
      await this.db('user_credential').where({ user_id: user.id }).update(updatePatch);
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Incorrect phone number or password.');
    }

    const nextHash = verified.needsRehash
      ? await hashPassword(password, this.env.PASSWORD_PEPPER)
      : storedHash;

    return withTransaction(this.db, async (trx) => {
      const now = new Date();
      await trx('user_credential')
        .where({ user_id: user.id })
        .update({
          pw_hash: nextHash,
          ...(verified.needsRehash ? { pw_updated_utc: now } : {}),
          failed_count: 0,
          locked_until_utc: null,
          last_login_utc: now,
        });

      const roles = (await this.users.listRoles(user.id, trx)).filter((r) => r.isActive).map((r) => r.roleCode);
      const activeRole: CanonicalRoleCode = roles.includes('customer') ? 'customer' : roles[0] ?? 'customer';
      if (roles.includes('customer')) {
        await this.ensureQrRow(user.id, trx);
      }

      await trx('bill_doc')
        .where({ cust_phone: user.phoneE164 })
        .whereNull('cust_user_id')
        .update({ cust_user_id: user.id });

      return issueSession(user, activeRole, roles, newUuid(), trx);
    });
  }

  async resetPasswordWithProof(params: { phone: unknown; newPassword: unknown; proofToken: unknown }) {
    const phoneE164 = normalizeIndianPhone(params.phone);
    const newPassword = typeof params.newPassword === 'string' ? params.newPassword : '';

    return withTransaction(this.db, async (trx) => {
      await this.otpService.consumeProofToken(trx, phoneE164, params.proofToken, 'reset');
      const user = await this.users.findByPhone(phoneE164, trx);
      if (!user || !user.isActive) {
        throw new AuthError(401, 'INVALID_PROOF_TOKEN', 'Unable to reset password for this phone.');
      }

      const roles = (await this.users.listRoles(user.id, trx)).filter((r) => r.isActive).map((r) => r.roleCode);
      const isAdmin = roles.includes('admin');
      const policy = validatePasswordPolicy(newPassword, { isAdmin, phone: phoneE164, name: user.fullName });
      if (!policy.valid) {
        throw new AuthError(400, 'WEAK_PASSWORD', policy.error || 'Password does not meet policy requirements.');
      }

      const pwHash = await hashPassword(newPassword, this.env.PASSWORD_PEPPER);
      const now = new Date();
      const existingCred = await trx('user_credential').where({ user_id: user.id }).first();
      if (existingCred) {
        await trx('user_credential')
          .where({ user_id: user.id })
          .update({
            pw_hash: pwHash,
            pw_updated_utc: now,
            must_set_pw: 0,
            force_reset_utc: null,
            force_reset_by: null,
            failed_count: 0,
            locked_until_utc: null,
          });
      } else {
        await trx('user_credential').insert({
          id: newUuid(),
          user_id: user.id,
          pw_hash: pwHash,
          pw_updated_utc: now,
          must_set_pw: 0,
          failed_count: 0,
          locked_until_utc: null,
          last_login_utc: null,
          reauth_until_utc: null,
        });
      }

      // Revoke ALL refresh tokens on password reset
      await trx('auth_refresh_token')
        .where({ user_id: user.id })
        .whereNull('revoked_utc')
        .update({ revoked_utc: now });

      return { reset: true };
    });
  }

  async changePassword(params: {
    userId: string;
    currentPassword: unknown;
    newPassword: unknown;
    currentRefreshToken?: string;
  }) {
    const currentPassword = typeof params.currentPassword === 'string' ? params.currentPassword : '';
    const newPassword = typeof params.newPassword === 'string' ? params.newPassword : '';
    const user = await this.users.findById(params.userId);
    if (!user) throw new AuthError(401, 'USER_NOT_FOUND', 'User not found.');

    const cred = await this.db('user_credential').where({ user_id: user.id }).first();
    const storedHash = cred ? mapOptionalString(pickCol(cred, 'pw_hash')) : null;
    if (!storedHash) {
      throw new AuthError(400, 'NO_PASSWORD_SET', 'Use forgot password to set your initial password.');
    }

    const verified = await verifyPassword(currentPassword, storedHash, this.env.PASSWORD_PEPPER);
    if (!verified.ok) {
      throw new AuthError(401, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect.');
    }

    const roles = (await this.users.listRoles(user.id)).filter((r) => r.isActive).map((r) => r.roleCode);
    const policy = validatePasswordPolicy(newPassword, {
      isAdmin: roles.includes('admin'),
      phone: user.phoneE164,
      name: user.fullName,
    });
    if (!policy.valid) {
      throw new AuthError(400, 'WEAK_PASSWORD', policy.error || 'New password does not meet policy requirements.');
    }

    const pwHash = await hashPassword(newPassword, this.env.PASSWORD_PEPPER);
    let keepFamilyId: string | null = null;
    if (params.currentRefreshToken) {
      const tokenHash = hmacSha256Hex(params.currentRefreshToken, resolveOtpHmacSecret(this.env));
      const row = await this.db('auth_refresh_token').select('family_id').where({ token_hash: tokenHash }).first();
      if (row) keepFamilyId = mapString(pickCol(row, 'family_id'), 'family_id');
    }

    await withTransaction(this.db, async (trx) => {
      const now = new Date();
      await trx('user_credential')
        .where({ user_id: user.id })
        .update({ pw_hash: pwHash, pw_updated_utc: now, must_set_pw: 0 });

      const revokeQuery = trx('auth_refresh_token').where({ user_id: user.id }).whereNull('revoked_utc');
      if (keepFamilyId) {
        revokeQuery.whereNot({ family_id: keepFamilyId });
      }
      await revokeQuery.update({ revoked_utc: now });
    });

    return { changed: true };
  }

  async verifyReauth(userId: string, rawPassword: unknown): Promise<{ reauthUntilUtc: string }> {
    const lockLim = await this.rateLimiter.consume(`reauth:check:${userId}`, 1000, 900);
    void lockLim;
    const failCountRow = await this.rateLimiter.consume(`reauth:probe:${userId}`, 1000, 1);
    void failCountRow;
    const password = typeof rawPassword === 'string' ? rawPassword : '';
    const cred = await this.db('user_credential').where({ user_id: userId }).first();
    const storedHash = cred ? mapOptionalString(pickCol(cred, 'pw_hash')) : null;
    const reauthLockIso = cred ? mapOptionalUtcIso(pickCol(cred, 'locked_until_utc')) : null;
    if (reauthLockIso && Date.parse(reauthLockIso) > Date.now()) {
      const retrySec = Math.max(1, Math.ceil((Date.parse(reauthLockIso) - Date.now()) / 1000));
      throw new AuthError(429, 'REAUTH_LOCKED', 'Too many wrong password attempts. Re-authentication locked for 15 minutes.', retrySec);
    }
    if (!storedHash) {
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Incorrect password.');
    }
    const verified = await verifyPassword(password, storedHash, this.env.PASSWORD_PEPPER);
    if (!verified.ok) {
      const failLim = await this.rateLimiter.consume(`reauth:fail:${userId}`, 4, 15 * 60);
      if (!failLim.allowed) {
        await this.db('user_credential').where({ user_id: userId }).update({
          locked_until_utc: new Date(Date.now() + 15 * 60 * 1000),
        });
        throw new AuthError(429, 'REAUTH_LOCKED', 'Too many wrong password attempts. Re-authentication locked for 15 minutes.', 900);
      }
      throw new AuthError(401, 'INVALID_CREDENTIALS', 'Incorrect password.');
    }
    const until = new Date(Date.now() + 5 * 60 * 1000);
    await this.db('user_credential').where({ user_id: userId }).update({ reauth_until_utc: until, failed_count: 0, locked_until_utc: null });
    return { reauthUntilUtc: until.toISOString() };
  }
}
