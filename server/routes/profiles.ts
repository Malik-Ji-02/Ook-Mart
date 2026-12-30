import { Router, type Response } from 'express';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type createAuthMiddleware,
} from '../middleware/auth.js';
import { AuthError } from '../services/otpService.js';
import type { Knex } from 'knex';
import type { ProfileService } from '../services/profileService.js';

export function createProfilesRouter(
  profileSvc: ProfileService,
  mw: ReturnType<typeof createAuthMiddleware>,
  db: Knex,
): Router {
  const router = Router();

  const readPreferences = async (userId: string) => {
    const row = await db('app_user').select('smart_mode', 'preferred_fulfillment', 'prefer_verified_quality').where({ id: userId }).first();
    return { mode: row?.smart_mode || 'balanced', fulfillment: row?.preferred_fulfillment || 'delivery',
      verifiedQuality: row?.prefer_verified_quality == null ? true : Number(row.prefer_verified_quality) === 1 };
  };
  router.get('/me/preferences', mw.requireAuth, async (req: AuthenticatedRequest, res) => {
    try { res.json({ success: true, data: await readPreferences(req.auth!.userId) }); }
    catch (err) { handleRouteError(res, err); }
  });
  router.put('/me/preferences', mw.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { mode, fulfillment, verifiedQuality } = req.body || {};
      if (!['balanced', 'cheapest', 'nearest'].includes(mode) || !['delivery', 'pickup'].includes(fulfillment) || typeof verifiedQuality !== 'boolean')
        throw new AuthError(400, 'INVALID_PREFERENCES', 'Invalid shopping preferences.');
      await db('app_user').where({ id: req.auth!.userId }).update({
        smart_mode: mode, preferred_fulfillment: fulfillment, prefer_verified_quality: verifiedQuality ? 1 : 0,
      });
      res.json({ success: true, data: await readPreferences(req.auth!.userId) });
    } catch (err) { handleRouteError(res, err); }
  });

  router.get('/me/profile', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const profile = await profileSvc.getCustomerProfile(req.auth!.userId);
      res.status(200).json({ success: true, data: { profile } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/me/profile', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const profile = await profileSvc.updateCustomerProfile(req.auth!.userId, {
        fullName: typeof body.fullName === 'string' ? body.fullName : undefined,
        email: body.email === null || typeof body.email === 'string' ? body.email : undefined,
        cityCode: undefined,
      });
      res.status(200).json({ success: true, data: { profile } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/shop/profile', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const profile = await profileSvc.getStoreProfile(req.ownedShop!.id);
      res.status(200).json({ success: true, data: { profile } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/shop/profile', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const profile = await profileSvc.updateStoreProfile(req.ownedShop!.id, req.auth!.userId, {
        storeName: typeof body.storeName === 'string' ? body.storeName : undefined,
        addrLine: typeof body.addrLine === 'string' ? body.addrLine : undefined,
        cityCode: undefined,
        delivRadM: typeof body.delivRadM === 'number' ? body.delivRadM : undefined,
        minDelivFeePaise: typeof body.minDelivFeePaise === 'number' ? body.minDelivFeePaise : undefined,
        minOrderPaise: typeof body.minOrderPaise === 'number' ? body.minOrderPaise : undefined,
        upiVpa: body.upiVpa === null || typeof body.upiVpa === 'string' ? body.upiVpa : undefined,
      });
      res.status(200).json({ success: true, data: { profile } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/shop/location', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const profile = await profileSvc.updateStoreLocation({
        shopId: req.ownedShop!.id,
        actorUserId: req.auth!.userId,
        latDec: typeof body.latDec === 'number' ? body.latDec : NaN,
        lngDec: typeof body.lngDec === 'number' ? body.lngDec : NaN,
        addrLine: typeof body.addrLine === 'string' ? body.addrLine : undefined,
      });
      res.status(200).json({ success: true, data: { profile } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch(
    '/admin/shops/:shopId/location',
    mw.requireAuth,
    mw.requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const profile = await profileSvc.updateStoreLocation({
          shopId: String(req.params.shopId),
          actorUserId: req.auth!.userId,
          latDec: typeof body.latDec === 'number' ? body.latDec : NaN,
          lngDec: typeof body.lngDec === 'number' ? body.lngDec : NaN,
          addrLine: typeof body.addrLine === 'string' ? body.addrLine : undefined,
          isAdminOverride: true,
          reason: typeof body.reason === 'string' ? body.reason : 'Admin location override',
        });
        res.status(200).json({ success: true, data: { profile } });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.get('/driver/profile', mw.requireAuth, mw.requireRole('driver'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const profile = await profileSvc.getDriverProfile(req.auth!.userId);
      res.status(200).json({ success: true, data: { profile } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/driver/profile', mw.requireAuth, mw.requireRole('driver'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const profile = await profileSvc.updateDriverProfile(req.auth!.userId, {
        vehicleKind: typeof body.vehicleKind === 'string' ? body.vehicleKind : undefined,
        vehicleReg: body.vehicleReg === null || typeof body.vehicleReg === 'string' ? body.vehicleReg : undefined,
      });
      res.status(200).json({ success: true, data: { profile } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
