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
import type { WholesaleAnalyticsService } from '../services/wholesale/wholesaleAnalyticsService.js';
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
  analyticsSvc?: WholesaleAnalyticsService,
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
  router.get('/wholesale/analytics', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      if (!analyticsSvc) {
        sendApiError(res, 501, 'NOT_CONFIGURED', 'Wholesale analytics service not configured.');
        return;
      }
      const range = typeof req.query.range === 'string' ? req.query.range : undefined;
      const data = await analyticsSvc.getAnalytics(req.approvedWholesaleShopId!, range);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/wholesale/orders/export', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      if (!analyticsSvc) {
        sendApiError(res, 501, 'NOT_CONFIGURED', 'Wholesale analytics service not configured.');
        return;
      }
      const csv = await analyticsSvc.exportOrdersCsv(req.approvedWholesaleShopId!, req.auth!.userId, {
        state: typeof req.query.state === 'string' ? req.query.state : undefined,
        kind: typeof req.query.kind === 'string' ? req.query.kind : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="wholesale-orders.csv"');
      res.status(200).send(csv);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/wholesale/me/dashboard', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      const data = await ownerSvc.getDashboard(req.approvedWholesaleShopId!);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/wholesale/me/orders/:id', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      const data = await ownerSvc.getOrderDetail(req.approvedWholesaleShopId!, String(req.params.id ?? ''));
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/wholesale/me/orders/:id/lines', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      const lines = Array.isArray(req.body?.lines) ? req.body.lines : [];
      const data = await ownerSvc.adjustOrderLines(
        req.approvedWholesaleShopId!,
        req.auth!.userId,
        String(req.params.id ?? ''),
        lines,
      );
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

  router.post('/wholesale/buyer-lookup', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await ownerSvc.lookupBuyerByQrOrPhone(req.approvedWholesaleShopId!, {
        qrToken: typeof body.qrToken === 'string' ? body.qrToken : undefined,
        phone: typeof body.phone === 'string' ? body.phone : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/wholesale/me/counter-bills', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await ownerSvc.createCounterOrRawBill(req.approvedWholesaleShopId!, req.auth!.userId, {
        buyerShopId: typeof body.buyerShopId === 'string' ? body.buyerShopId : null,
        rawBuyerName: typeof body.rawBuyerName === 'string' ? body.rawBuyerName : null,
        rawBuyerPhone: typeof body.rawBuyerPhone === 'string' ? body.rawBuyerPhone : null,
        orderKind: body.orderKind === 'raw' ? 'raw' : 'counter',
        paymentMethod: body.paymentMethod === 'upi' || body.paymentMethod === 'pay_later' ? body.paymentMethod : 'cash',
        items: Array.isArray(body.items) ? body.items : [],
      });
      res.status(201).json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/wholesale/me/catalogue/:invItemId', auth.requireAuth, requireApprovedWholesaler, async (req: WholesaleReq, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await ownerSvc.updateCatalogueItem(
        req.approvedWholesaleShopId!,
        req.auth!.userId,
        String(req.params.invItemId ?? ''),
        {
          unitPaise: typeof body.unitPaise === 'number' ? body.unitPaise : undefined,
          mrpPaise: typeof body.mrpPaise === 'number' ? body.mrpPaise : undefined,
          stockQty: typeof body.stockQty === 'number' ? body.stockQty : undefined,
          lowThresh: typeof body.lowThresh === 'number' ? body.lowThresh : undefined,
          isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
          sellingUnit: typeof body.sellingUnit === 'string' ? body.sellingUnit : undefined,
          retailUnitsPerUnit: typeof body.retailUnitsPerUnit === 'number' ? body.retailUnitsPerUnit : undefined,
          minOrderQty: typeof body.minOrderQty === 'number' ? body.minOrderQty : undefined,
          gstBpsOvrd: body.gstBpsOvrd === null || typeof body.gstBpsOvrd === 'number' ? body.gstBpsOvrd : undefined,
        },
      );
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
