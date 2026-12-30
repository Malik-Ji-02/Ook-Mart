import type { Knex } from 'knex';
import { withTransaction } from '../db/knex.js';
import {
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
  toDbString,
} from '../db/rowMapper.js';
import type { CanonicalRoleCode, UserRecord } from '../repositories/interfaces.js';
import { ShopRepo } from '../repositories/ShopRepo.js';
import { UserRepo } from '../repositories/UserRepo.js';
import type { IOtpProvider } from './otpProvider.js';
import { AuthError, normalizeIndianPhone, OtpService } from './otpService.js';
import { requireCity } from './serviceCity.js';
import { PasswordAuthService } from './passwordAuthService.js';
import type { IRateLimiter, RateLimitConfig } from './rateLimiter.js';
import {
  generateCustomerQrToken,
  generateOpaqueRefreshToken,
  hmacSha256Hex,
  resolveJwtSecret,
  resolveOtpHmacSecret,
  signAccessJwt,
} from './tokenService.js';

export { AuthError, normalizeIndianPhone };

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  expiresInSec: number;
  activeRole: CanonicalRoleCode;
  roles: CanonicalRoleCode[];
  needsName: boolean;
  user: UserRecord;
}

export class AuthService {
  private readonly users: UserRepo;
  private readonly shops: ShopRepo;
  private readonly otpService: OtpService;
  private readonly passwordAuth: PasswordAuthService;

  constructor(
    private readonly db: Knex,
    otpProvider: IOtpProvider,
    rateLimiter: IRateLimiter,
    rateConfig: RateLimitConfig,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    this.users = new UserRepo(db);
    this.shops = new ShopRepo(db);
    this.otpService = new OtpService(db, otpProvider, rateLimiter, rateConfig, env);
    this.passwordAuth = new PasswordAuthService(
      db,
      this.otpService,
      rateLimiter,
      env,
      (userId, trx) => this.ensureCustomerQrRow(userId, trx),
    );
  }

  private accessTtlSec(role?: CanonicalRoleCode): number {
    const n = Number(this.env.ACCESS_TOKEN_TTL_SEC);
    const base = Number.isFinite(n) && n >= 1 ? Math.floor(n) : 900;
    return role === 'admin' ? Math.min(base, 1800) : base;
  }

  private refreshTtlMs(role?: CanonicalRoleCode): number {
    return role === 'admin' ? 8 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
  }

  requestOtp(rawPhone: unknown, clientIp: string, purpose: unknown = 'signup') {
    return this.otpService.requestOtp(rawPhone, clientIp, purpose);
  }

  verifyOtpForProof(params: { phone: unknown; code: unknown; challengeId?: unknown; purpose?: unknown }) {
    return this.otpService.verifyChallengeForProof(params);
  }

  signupWithPassword(params: { phone: unknown; name: unknown; password: unknown; proofToken: unknown; requestedRole?: unknown }): Promise<AuthSessionResult> {
    return this.passwordAuth.signupWithProof(params, (u, r, roles, fid, trx) => this.issueSessionTokens(u, r, roles, fid, trx));
  }

  loginWithPassword(params: { phone: unknown; password: unknown; clientIp: string }): Promise<AuthSessionResult> {
    return this.passwordAuth.loginWithPassword(params, (u, r, roles, fid, trx) => this.issueSessionTokens(u, r, roles, fid, trx));
  }

  resetPasswordWithProof(params: { phone: unknown; newPassword: unknown; proofToken: unknown }) {
    return this.passwordAuth.resetPasswordWithProof(params);
  }

  changePassword(params: {
    userId: string;
    currentPassword: unknown;
    newPassword: unknown;
    currentRefreshToken?: string;
  }) {
    return this.passwordAuth.changePassword(params);
  }

  verifyReauth(userId: string, rawPassword: unknown) {
    return this.passwordAuth.verifyReauth(userId, rawPassword);
  }

  async refreshSession(rawRefreshToken: string, preferredRole?: CanonicalRoleCode): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new AuthError(401, 'MISSING_REFRESH_TOKEN', 'Refresh token is missing.');
    }
    const tokenHash = hmacSha256Hex(rawRefreshToken, resolveOtpHmacSecret(this.env));

    const outcome = await withTransaction(this.db, async (trx) => {
      const row = await trx('auth_refresh_token').where({ token_hash: tokenHash }).first();
      if (!row) {
        return { kind: 'error' as const, err: new AuthError(401, 'INVALID_REFRESH_TOKEN', 'Session expired or invalid.') };
      }
      const tokenId = mapString(pickCol(row, 'id'), 'id');
      const userId = mapString(pickCol(row, 'user_id'), 'user_id');
      const familyId = mapString(pickCol(row, 'family_id'), 'family_id');
      const revokedIso = mapOptionalUtcIso(pickCol(row, 'revoked_utc'));
      const expiresIso = parseDbTimestampToUtcIso(pickCol(row, 'expires_utc'));

      if (revokedIso !== null) {
        await trx('auth_refresh_token')
          .where({ family_id: familyId })
          .whereNull('revoked_utc')
          .update({ revoked_utc: new Date() });
        return {
          kind: 'error' as const,
          err: new AuthError(401, 'TOKEN_REUSE_DETECTED', 'Session revoked for security. Please log in again.'),
        };
      }
      if (Date.parse(expiresIso) <= Date.now()) {
        return { kind: 'error' as const, err: new AuthError(401, 'REFRESH_EXPIRED', 'Refresh token expired. Please log in again.') };
      }

      const user = await this.users.findById(userId, trx);
      if (!user || !user.isActive) {
        return { kind: 'error' as const, err: new AuthError(401, 'USER_UNAVAILABLE', 'Account unavailable.') };
      }
      const roles = (await this.users.listRoles(user.id, trx)).filter((r) => r.isActive).map((r) => r.roleCode);
      const activeRole = preferredRole && roles.includes(preferredRole) ? preferredRole : roles[0] ?? 'customer';

      if (activeRole !== 'admin' && user.cityCode) await requireCity(trx, user.cityCode);
      const createdIso = parseDbTimestampToUtcIso(pickCol(row, 'created_utc'));
      if (activeRole === 'admin' && Date.now() - Date.parse(createdIso) > 30 * 60 * 1000) {
        await trx('auth_refresh_token')
          .where({ family_id: familyId })
          .whereNull('revoked_utc')
          .update({ revoked_utc: new Date() });
        return {
          kind: 'error' as const,
          err: new AuthError(401, 'ADMIN_IDLE_TIMEOUT', 'Admin session timed out after 30 minutes of inactivity. Please log in again.'),
        };
      }

      const newRefresh = generateOpaqueRefreshToken();
      const newTokenId = newUuid();
      const now = new Date();

      await trx('auth_refresh_token').where({ id: tokenId }).update({
        revoked_utc: now,
        replaced_by: newTokenId,
      });
      await trx('auth_refresh_token').insert({
        id: newTokenId,
        user_id: user.id,
        token_hash: hmacSha256Hex(newRefresh, resolveOtpHmacSecret(this.env)),
        family_id: familyId,
        expires_utc: new Date(now.getTime() + this.refreshTtlMs(activeRole)),
        revoked_utc: null,
        replaced_by: null,
        created_utc: now,
      });

      const expiresInSec = this.accessTtlSec(activeRole);
      const accessToken = signAccessJwt(
        { sub: user.id, activeRole, roles },
        resolveJwtSecret(this.env),
        expiresInSec,
      );
      return {
        kind: 'ok' as const,
        session: { accessToken, refreshToken: newRefresh, expiresInSec, activeRole, roles, needsName: false, user },
      };
    });

    if (outcome.kind === 'error') {
      throw outcome.err;
    }
    return outcome.session;
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hmacSha256Hex(rawRefreshToken, resolveOtpHmacSecret(this.env));
    const row = await this.db('auth_refresh_token').select('family_id').where({ token_hash: tokenHash }).first();
    if (!row) return;
    const familyId = mapString(pickCol(row, 'family_id'), 'family_id');
    await this.db('auth_refresh_token')
      .where({ family_id: familyId })
      .whereNull('revoked_utc')
      .update({ revoked_utc: new Date() });
  }

  async switchRole(userId: string, targetRole: CanonicalRoleCode) {
    const roles = (await this.users.listRoles(userId)).filter((r) => r.isActive).map((r) => r.roleCode);
    if (!roles.includes(targetRole)) {
      throw new AuthError(403, 'ROLE_NOT_HELD', `Account does not hold role "${targetRole}".`);
    }
    const expiresInSec = this.accessTtlSec(targetRole);
    const accessToken = signAccessJwt(
      { sub: userId, activeRole: targetRole, roles },
      resolveJwtSecret(this.env),
      expiresInSec,
    );
    return { accessToken, expiresInSec, activeRole: targetRole, roles };
  }

  async getMe(userId: string, activeRole: CanonicalRoleCode) {
    const user = await this.users.findById(userId);
    if (!user) throw new AuthError(401, 'USER_NOT_FOUND', 'User not found.');
    const roles = (await this.users.listRoles(userId)).filter((r) => r.isActive).map((r) => r.roleCode);
    const ownedShops = await this.shops.findByOwner(userId);
    return { user, activeRole, roles, ownedShops };
  }

  async updateMe(userId: string, patch: { fullName?: string; emailAddr?: string | null; cityCode?: string | null }) {
    const existing = await this.users.findById(userId);
    if (!existing) throw new AuthError(401, 'USER_NOT_FOUND', 'User not found.');
    const nextName = patch.fullName !== undefined ? patch.fullName.trim() : existing.fullName;
    if (nextName.length < 2 || nextName.length > 80) {
      throw new AuthError(400, 'INVALID_NAME', 'Full name must be between 2 and 80 characters.');
    }
    return this.users.upsertUser({
      id: existing.id,
      fullName: nextName,
      phoneE164: existing.phoneE164,
      emailAddr: patch.emailAddr !== undefined ? toDbString(patch.emailAddr) : existing.emailAddr,
      cityCode: patch.cityCode !== undefined ? toDbString(patch.cityCode) : existing.cityCode,
      isActive: existing.isActive,
    });
  }

  async getOrCreateQrToken(userId: string): Promise<{ tokenCode: string; rotatedUtc: string }> {
    const roles = (await this.users.listRoles(userId)).filter((r) => r.isActive).map((r) => r.roleCode);
    if (!roles.includes('customer')) {
      throw new AuthError(403, 'FORBIDDEN_ROLE', 'Customer role required to access customer QR pass.');
    }
    return withTransaction(this.db, (trx) => this.ensureCustomerQrRow(userId, trx));
  }

  async rotateQrToken(userId: string): Promise<{ tokenCode: string; rotatedUtc: string }> {
    const roles = (await this.users.listRoles(userId)).filter((r) => r.isActive).map((r) => r.roleCode);
    if (!roles.includes('customer')) {
      throw new AuthError(403, 'FORBIDDEN_ROLE', 'Customer role required to rotate customer QR pass.');
    }
    return withTransaction(this.db, async (trx) => {
      const nextCode = generateCustomerQrToken();
      const now = new Date();
      const existing = await trx('cust_qr_token').where({ user_id: userId }).first();
      if (existing) {
        await trx('cust_qr_token').where({ user_id: userId }).update({
          token_code: nextCode,
          is_active: 1,
          rotated_utc: now,
        });
      } else {
        await trx('cust_qr_token').insert({
          id: newUuid(),
          user_id: userId,
          token_code: nextCode,
          is_active: 1,
          rotated_utc: now,
        });
      }
      return { tokenCode: nextCode, rotatedUtc: now.toISOString() };
    });
  }

  private async ensureCustomerQrRow(
    userId: string,
    trx: Knex.Transaction,
  ): Promise<{ tokenCode: string; rotatedUtc: string }> {
    const existing = await trx('cust_qr_token').where({ user_id: userId }).first();
    if (existing) {
      const code = mapString(pickCol(existing, 'token_code'), 'token_code');
      const isAct = Number(pickCol(existing, 'is_active')) === 1;
      if (!isAct) {
        const nextCode = generateCustomerQrToken();
        const now = new Date();
        await trx('cust_qr_token').where({ user_id: userId }).update({ token_code: nextCode, is_active: 1, rotated_utc: now });
        return { tokenCode: nextCode, rotatedUtc: now.toISOString() };
      }
      return { tokenCode: code, rotatedUtc: parseDbTimestampToUtcIso(pickCol(existing, 'rotated_utc')) };
    }
    const nextCode = generateCustomerQrToken();
    const now = new Date();
    await trx('cust_qr_token').insert({
      id: newUuid(),
      user_id: userId,
      token_code: nextCode,
      is_active: 1,
      rotated_utc: now,
    });
    return { tokenCode: nextCode, rotatedUtc: now.toISOString() };
  }

  private async issueSessionTokens(
    user: UserRecord,
    activeRole: CanonicalRoleCode,
    roles: CanonicalRoleCode[],
    familyId: string,
    trx: Knex.Transaction,
  ): Promise<AuthSessionResult> {
    if (activeRole !== 'admin' && user.cityCode) await requireCity(trx, user.cityCode);
    const refreshToken = generateOpaqueRefreshToken();
    const now = new Date();
    await trx('auth_refresh_token').insert({
      id: newUuid(),
      user_id: user.id,
      token_hash: hmacSha256Hex(refreshToken, resolveOtpHmacSecret(this.env)),
      family_id: familyId,
      expires_utc: new Date(now.getTime() + this.refreshTtlMs(activeRole)),
      revoked_utc: null,
      replaced_by: null,
      created_utc: now,
    });

    const uRow = await trx('app_user').select('sessions_valid_after').where({ id: user.id }).first();
    const validAfterRaw = uRow ? (uRow as Record<string, unknown>).sessions_valid_after : null;
    const minIatSec = validAfterRaw ? Math.ceil(new Date(validAfterRaw as string | Date).getTime() / 1000) : undefined;
    const expiresInSec = this.accessTtlSec(activeRole);
    const accessToken = signAccessJwt(
      { sub: user.id, activeRole, roles },
      resolveJwtSecret(this.env),
      expiresInSec,
      minIatSec,
    );
    return { accessToken, refreshToken, expiresInSec, activeRole, roles, needsName: false, user };
  }
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function normalizeRoleParam(raw: unknown): CanonicalRoleCode {
  const val = mapOptionalString(typeof raw === 'string' ? raw.trim().toLowerCase() : null);
  const valid: CanonicalRoleCode[] = ['customer', 'shopkeeper', 'driver', 'wholesaler', 'admin'];
  if (!val || !valid.includes(val as CanonicalRoleCode)) {
    throw new AuthError(400, 'INVALID_ROLE', 'Unsupported role code.');
  }
  return val as CanonicalRoleCode;
}
