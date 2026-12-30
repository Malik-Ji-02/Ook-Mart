import type { NextFunction, Request, Response } from 'express';
import type { Knex } from 'knex';
import type { CanonicalRoleCode, ShopStoreRecord } from '../repositories/interfaces.js';
import { ShopRepo } from '../repositories/ShopRepo.js';
import { AuthError, extractBearerToken } from '../services/authService.js';
import { mapFlag, mapOptionalString, mapOptionalUtcIso, mapString, pickCol } from '../db/rowMapper.js';
import { resolveJwtSecret, verifyAccessJwt } from '../services/tokenService.js';
import { ConsoleErrorReporter, type IErrorReporter } from '../services/errorReporter.js';

const defaultErrorReporter: IErrorReporter = new ConsoleErrorReporter();

export interface AuthContext {
  userId: string;
  activeRole: CanonicalRoleCode;
  roles: CanonicalRoleCode[];
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthContext;
  ownedShop?: ShopStoreRecord;
}

export const REQUIRE_AUTH_TAG = Symbol('ook.requireAuth');

export function sendApiError(res: Response, status: number, code: string, message: string, retryAfterSec?: number): void {
  if (retryAfterSec !== undefined) {
    res.setHeader('Retry-After', String(retryAfterSec));
  }
  res.status(status).json({
    success: false,
    error: { code, message },
  });
}

export function handleRouteError(res: Response, err: unknown, reporter: IErrorReporter = defaultErrorReporter): void {
  if (err instanceof AuthError) {
    sendApiError(res, err.status, err.code, err.message, err.retryAfterSec);
    return;
  }
  reporter.captureException(err, { statusCode: 500 });
  const isProd = (process.env.NODE_ENV || 'development').trim().toLowerCase() === 'production';
  const msg = isProd ? 'Internal server error.' : (err instanceof Error ? err.message : 'Internal server error');
  sendApiError(res, 500, 'INTERNAL_ERROR', msg);
}

export function createAuthMiddleware(db: Knex, env: NodeJS.ProcessEnv = process.env) {
  const shops = new ShopRepo(db);

  const requireAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      sendApiError(res, 401, 'UNAUTHENTICATED', 'Authentication required.');
      return;
    }
    try {
      const claims = verifyAccessJwt(token, resolveJwtSecret(env));
      const userRow = await db('app_user')
        .select('id', 'is_active', 'deact_utc', 'sessions_valid_after', 'city_code')
        .where({ id: claims.sub })
        .first();
      if (!userRow) {
        sendApiError(res, 401, 'INVALID_TOKEN', 'Invalid or expired access token.');
        return;
      }
      const ur = userRow as Record<string, unknown>;
      const isActive = mapFlag(pickCol(ur, 'is_active'));
      const deactUtc = mapOptionalUtcIso(pickCol(ur, 'deact_utc'));
      if (!isActive || deactUtc) {
        sendApiError(res, 401, 'ACCOUNT_SUSPENDED', 'Account is suspended or deactivated.');
        return;
      }
      const validAfter = mapOptionalUtcIso(pickCol(ur, 'sessions_valid_after'));
      if (validAfter && claims.iat * 1000 < Date.parse(validAfter)) {
        sendApiError(res, 401, 'SESSION_REVOKED', 'Session has been invalidated. Please log in again.');
        return;
      }
      const roleRows = await db('user_role_link')
        .select('role_code', 'is_active')
        .where({ user_id: claims.sub, is_active: 1 });
      const activeRoles = roleRows.map((r) => mapString(pickCol(r as Record<string, unknown>, 'role_code'), 'role_code') as CanonicalRoleCode);
      if (!activeRoles.includes(claims.activeRole)) {
        sendApiError(res, 403, 'ROLE_REVOKED', 'Active role is no longer enabled on this account.');
        return;
      }
      const path = req.originalUrl.split('?')[0];
      if (claims.activeRole !== 'admin' && path !== '/api/location' && !path.startsWith('/api/auth/')) {
        const cityCode = mapOptionalString(pickCol(ur, 'city_code'));
        const city = cityCode ? await db('service_city').where({ city_code: cityCode, is_active: 1 }).first() : null;
        if (!city) {
          sendApiError(res, 403, 'CITY_REQUIRED', 'Select an available city to continue.');
          return;
        }
      }
      req.auth = {
        userId: claims.sub,
        activeRole: claims.activeRole,
        roles: activeRoles,
      };
      next();
    } catch {
      sendApiError(res, 401, 'INVALID_TOKEN', 'Invalid or expired access token.');
    }
  };
  (requireAuth as unknown as Record<symbol, boolean>)[REQUIRE_AUTH_TAG] = true;

  const requireRole = (...allowedRoles: CanonicalRoleCode[]) => {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
      if (!req.auth) {
        sendApiError(res, 401, 'UNAUTHENTICATED', 'Authentication required.');
        return;
      }
      if (!allowedRoles.includes(req.auth.activeRole)) {
        sendApiError(res, 403, 'FORBIDDEN_ROLE', `Role "${req.auth.activeRole}" is not authorized for this resource.`);
        return;
      }
      next();
    };
  };

  const requireShopOwner = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.auth) {
      sendApiError(res, 401, 'UNAUTHENTICATED', 'Authentication required.');
      return;
    }
    if (req.auth.activeRole !== 'shopkeeper' && req.auth.activeRole !== 'wholesaler') {
      sendApiError(res, 403, 'FORBIDDEN_ROLE', 'Shopkeeper or wholesaler role required.');
      return;
    }
    try {
      const owned = await shops.findByOwner(req.auth.userId);
      const expectedKind = req.auth.activeRole === 'wholesaler' ? 'wholesale' : 'retail';
      const matching = owned.find((s) => s.storeKind === expectedKind) ?? owned[0];
      if (!matching) {
        sendApiError(res, 403, 'SHOP_NOT_FOUND', 'No shop owned by authenticated user.');
        return;
      }
      if (matching.isSusp) {
        sendApiError(res, 403, 'SHOP_SUSPENDED', 'Shop is currently suspended. Contact admin support.');
        return;
      }
      if (matching.appState !== 'approved' || matching.verifyState !== 'verified') {
        sendApiError(res, 403, 'SHOP_NOT_APPROVED', 'Shop application must be approved before managing operations.');
        return;
      }
      const requestedShopId =
        (typeof req.params?.shopId === 'string' && req.params.shopId) ||
        (req.body && typeof (req.body as Record<string, unknown>).shopId === 'string'
          ? String((req.body as Record<string, unknown>).shopId)
          : undefined);
      if (requestedShopId && requestedShopId !== matching.id) {
        sendApiError(res, 403, 'FORBIDDEN_SHOP_OWNERSHIP', 'You do not own the requested shop.');
        return;
      }
      req.ownedShop = matching;
      next();
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  const requireAdmin = requireRole('admin');

  return {
    requireAuth,
    requireRole,
    requireShopOwner,
    requireAdmin,
  };
}

export type AuthMiddlewareSet = ReturnType<typeof createAuthMiddleware>;
