import { Router, type Response } from 'express';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type createAuthMiddleware,
} from '../middleware/auth.js';
import type { ProfileService } from '../services/profileService.js';

export function createProfilesRouter(
  profileSvc: ProfileService,
  mw: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();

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
        cityCode: body.cityCode === null || typeof body.cityCode === 'string' ? body.cityCode : undefined,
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
        cityCode: body.cityCode === null || typeof body.cityCode === 'string' ? body.cityCode : undefined,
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
