import { Router, type NextFunction, type Response } from 'express';
import type { Knex } from 'knex';
import {
  mapFlag,
  mapNumber,
  mapOptionalString,
  mapString,
  pickCol,
} from '../db/rowMapper.js';
import {
  handleRouteError,
  sendApiError,
  type AuthenticatedRequest,
  type AuthMiddlewareSet,
} from '../middleware/auth.js';
import type { BuyerShopContext, WholesaleBuyerService } from '../services/wholesale/wholesaleBuyerService.js';
import type { WholesaleOwnerService } from '../services/wholesale/wholesaleOwnerService.js';

interface WholesaleReq extends AuthenticatedRequest {
  approvedBuyerShop?: BuyerShopContext;
  approvedWholesaleShopId?: string;
}

export function createWholesaleRouter(
  db: Knex,
  buyerSvc: WholesaleBuyerService,
  ownerSvc: WholesaleOwnerService,
  auth: AuthMiddlewareSet,
): Router {
  const router = Router();

  const requireApprovedBuyer = async (req: WholesaleReq, res: Response, next: NextFunction) => {
    try {
      if (!req.auth || req.auth.activeRole !== 'shopkeeper') {
        sendApiError(res, 403, 'ROLE_FORBIDDEN', 'Approved retail shopkeeper access required.');
        return;
      }
      const shop = await db('shop_store')
        .where({
          owner_user_id: req.auth.userId,
          store_kind: 'retail',
          verify_state: 'verified',
          app_state: 'approved',
          is_susp: 0,
        })
        .first();
      if (!shop) {
        sendApiError(res, 403, 'APPROVED_SHOP_REQUIRED', 'Only approved retail shops can access wholesale sourcing.');
        return;
      }
      req.approvedBuyerShop = {
        id: mapString(pickCol(shop, 'id'), 'id'),
        storeName: mapString(pickCol(shop, 'store_name'), 'store_name'),
        gstinCode: mapOptionalString(pickCol(shop, 'gstin_code')),
        stateCode: mapOptionalString(pickCol(shop, 'state_code')),
        lat: mapNumber(pickCol(shop, 'lat_dec'), 'lat_dec'),
        lng: mapNumber(pickCol(shop, 'lng_dec'), 'lng_dec'),
      };
      next();
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  const requireApprovedWholesaler = async (req: WholesaleReq, res: Response, next: NextFunction) => {
    try {
      if (!req.auth || req.auth.activeRole !== 'wholesaler') {
        sendApiError(res, 403, 'ROLE_FORBIDDEN', 'Approved wholesaler access required.');
        return;
      }
      const ws = await db('shop_store')
        .where({
          owner_user_id: req.auth.userId,
          store_kind: 'wholesale',
          verify_state: 'verified',
          app_state: 'approved',
          is_susp: 0,
        })
        .first();
      if (!ws) {
        sendApiError(res, 403, 'APPROVED_WHOLESALER_REQUIRED', 'No active approved wholesale store found for account.');
        return;
      }
      if (mapFlag(pickCol(ws, 'is_susp') ?? 0)) {
        sendApiError(res, 403, 'SHOP_SUSPENDED', 'Wholesale store is suspended.');
        return;
      }
      req.approvedWholesaleShopId = mapString(pickCol(ws, 'id'), 'id');
      next();
    } catch (err) {
      handleRouteError(res, err);
    }
  };

  // Approved Retail Shopkeeper Sourcing Endpoints
  router.get('/wholesale/shops', auth.requireAuth, requireApprovedBuyer, async (req: WholesaleReq, res) => {
    try {
      const wholesalers = await buyerSvc.listApprovedWholesalers(req.approvedBuyerShop!);
      res.json({ success: true, data: { wholesalers } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/wholesale/shops/:wsId/catalogue', auth.requireAuth, requireApprovedBuyer, async (req: WholesaleReq, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const data = await buyerSvc.getWholesalerCatalogue(String(req.params.wsId ?? ''), q);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/shop/wholesale-orders', auth.requireAuth, requireApprovedBuyer, async (req: WholesaleReq, res) => {
    try {
      const orders = await buyerSvc.listBuyerOrders(req.approvedBuyerShop!.id);
      res.json({ success: true, data: { orders } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/wholesale-orders', auth.requireAuth, requireApprovedBuyer, async (req: WholesaleReq, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await buyerSvc.createWholesaleOrder({
        buyer: req.approvedBuyerShop!,
        actorUserId: req.auth!.userId,
        wsShopId: String(body.wsShopId ?? ''),
        buyerGstin: typeof body.buyerGstin === 'string' ? body.buyerGstin : null,
        payTerms: typeof body.payTerms === 'string' ? body.payTerms : null,
        items: Array.isArray(body.items) ? body.items : [],
      });
      res.status(201).json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/wholesale-orders/:id/cancel', auth.requireAuth, requireApprovedBuyer, async (req: WholesaleReq, res) => {
    try {
      const data = await buyerSvc.cancelBuyerOrder(
        req.approvedBuyerShop!.id,
        req.auth!.userId,
        String(req.params.id ?? ''),
        typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      );
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/wholesale-orders/:id/add-to-stock', auth.requireAuth, requireApprovedBuyer, async (req: WholesaleReq, res) => {
    try {
      const data = await buyerSvc.addDeliveredOrderToRetailStock(
        req.approvedBuyerShop!.id,
        req.auth!.userId,
        String(req.params.id ?? ''),
      );
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Wholesaler Dashboard & Lifecycle Endpoints
  router.get('/wholesale/me/dashboard', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      const data = await ownerSvc.getDashboard(req.approvedWholesaleShopId!);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/wholesale/me/settings', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      const data = await ownerSvc.updateSettings(req.approvedWholesaleShopId!, req.auth!.userId, (req.body || {}) as Record<string, unknown>);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  for (const action of ['accept', 'reject', 'dispatch', 'deliver', 'cancel'] as const) {
    router.post(`/wholesale/me/orders/:id/${action}`, auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
      try {
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
        const data = await ownerSvc.transitionOrder(
          req.approvedWholesaleShopId!,
          req.auth!.userId,
          String(req.params.id ?? ''),
          action,
          reason,
        );
        res.json({ success: true, data });
      } catch (err) {
        handleRouteError(res, err);
      }
    });
  }

  router.post('/wholesale/me/orders/:id/mark-paid', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      const data = await ownerSvc.markOrderPaid(
        req.approvedWholesaleShopId!,
        req.auth!.userId,
        String(req.params.id ?? ''),
        typeof req.body?.payTerms === 'string' ? req.body.payTerms : undefined,
      );
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
