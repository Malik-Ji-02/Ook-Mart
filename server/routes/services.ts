import { Router, type Response } from 'express';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type createAuthMiddleware,
} from '../middleware/auth.js';
import type { ShopServicesService } from '../services/shopServicesService.js';

export function createServicesRouter(
  servicesSvc: ShopServicesService,
  mw: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();

  router.get('/public/service-categories', async (_req, res: Response) => {
    try {
      const categories = await servicesSvc.listCategories();
      res.status(200).json({ success: true, data: { categories } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/public/services', async (req, res: Response) => {
    try {
      const services = await servicesSvc.listPublicServices({
        catId: typeof req.query.catId === 'string' ? req.query.catId : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
      });
      res.status(200).json({ success: true, data: { services } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/me/service-requests', mw.requireAuth, mw.requireRole('customer'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const requests = await servicesSvc.listCustomerRequests(req.auth!.userId);
      res.status(200).json({ success: true, data: { requests } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/me/service-requests', mw.requireAuth, mw.requireRole('customer'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const request = await servicesSvc.createServiceRequest(req.auth!.userId, {
        shopId: typeof body.shopId === 'string' ? body.shopId : '',
        catId: typeof body.catId === 'string' ? body.catId : '',
        serviceId: typeof body.serviceId === 'string' ? body.serviceId : null,
        noteText: typeof body.noteText === 'string' ? body.noteText : null,
        prefSlot: typeof body.prefSlot === 'string' ? body.prefSlot : null,
        addrLine: typeof body.addrLine === 'string' ? body.addrLine : null,
      });
      res.status(201).json({ success: true, data: { request } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/me/service-requests/:id/cancel', mw.requireAuth, mw.requireRole('customer'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const request = await servicesSvc.transitionRequest({
        reqId: String(req.params.id),
        actorRole: 'customer',
        actorUserId: req.auth!.userId,
        toState: 'cancelled',
      });
      res.status(200).json({ success: true, data: { request } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/shop/services', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const profile = await servicesSvc.getShopServicesProfile(req.ownedShop!.id);
      res.status(200).json({ success: true, data: profile });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/shop/service-settings', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      await servicesSvc.updateShopServiceSettings(req.ownedShop!.id, req.auth!.userId, {
        sellsProducts: typeof body.sellsProducts === 'boolean' ? body.sellsProducts : undefined,
        offersServices: typeof body.offersServices === 'boolean' ? body.offersServices : undefined,
        professionCatIds: Array.isArray(body.professionCatIds) ? body.professionCatIds.filter((x): x is string => typeof x === 'string') : undefined,
      });
      const profile = await servicesSvc.getShopServicesProfile(req.ownedShop!.id);
      res.status(200).json({ success: true, data: profile });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/services', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const service = await servicesSvc.createShopService(req.ownedShop!.id, {
        catId: typeof body.catId === 'string' ? body.catId : '',
        title: typeof body.title === 'string' ? body.title : '',
        descrText: typeof body.descrText === 'string' ? body.descrText : null,
        pricePaise: typeof body.pricePaise === 'number' ? body.pricePaise : null,
        priceUnit: typeof body.priceUnit === 'string' ? body.priceUnit : null,
      });
      res.status(201).json({ success: true, data: { service } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/shop/services/:id', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const service = await servicesSvc.updateShopService(req.ownedShop!.id, String(req.params.id), {
        title: typeof body.title === 'string' ? body.title : undefined,
        descrText: typeof body.descrText === 'string' ? body.descrText : undefined,
        pricePaise: body.pricePaise === null || typeof body.pricePaise === 'number' ? body.pricePaise : undefined,
        priceUnit: typeof body.priceUnit === 'string' ? body.priceUnit : undefined,
        isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
      });
      res.status(200).json({ success: true, data: { service } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/shop/service-requests', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const requests = await servicesSvc.listShopRequests(req.ownedShop!.id);
      res.status(200).json({ success: true, data: { requests } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/service-requests/:id/transition', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const toState = body.toState === 'accepted' || body.toState === 'completed' || body.toState === 'cancelled'
        ? body.toState
        : 'accepted';
      const request = await servicesSvc.transitionRequest({
        reqId: String(req.params.id),
        actorRole: 'shopkeeper',
        actorUserId: req.auth!.userId,
        ownedShopId: req.ownedShop!.id,
        toState,
        shopNote: typeof body.shopNote === 'string' ? body.shopNote : undefined,
      });
      res.status(200).json({ success: true, data: { request } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
