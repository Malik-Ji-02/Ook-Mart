import { Router, type Response } from 'express';
import {
  handleRouteError,
  sendApiError,
  type AuthenticatedRequest,
  type createAuthMiddleware,
} from '../middleware/auth.js';
import type { ShopAnalyticsService, AnalyticsRange } from '../services/shopAnalyticsService.js';
import type { ShopService } from '../services/shopService.js';
import type { SseHub } from '../services/sseHub.js';
import type { ISuggestionProvider, TierCode, TierConfigInput } from '../services/suggestionProvider.js';

export function createShopOwnerRouter(
  shopService: ShopService,
  mw: ReturnType<typeof createAuthMiddleware>,
  sseHub: SseHub,
  suggestionProvider: ISuggestionProvider,
  analyticsService?: ShopAnalyticsService,
): Router {
  const router = Router();

  router.patch('/shop/me', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const shop = req.ownedShop!;
      const body = (req.body || {}) as Record<string, unknown>;
      const updated = await shopService.updateOwnedShopStatus(shop.id, req.auth!.userId, {
        isOpen: typeof body.isOpen === 'boolean' ? body.isOpen : undefined,
        isDelivNow: typeof body.isDelivNow === 'boolean' ? body.isDelivNow : undefined,
        ownDelivOnly: typeof body.ownDelivOnly === 'boolean' ? body.ownDelivOnly : undefined,
        minDelivFeePaise: typeof body.minDelivFeePaise === 'number' ? body.minDelivFeePaise : undefined,
        minOrderPaise: typeof body.minOrderPaise === 'number' ? body.minOrderPaise : undefined,
        upiVpa: body.upiVpa === null || typeof body.upiVpa === 'string' ? body.upiVpa : undefined,
        delivGstBps: typeof body.delivGstBps === 'number' ? body.delivGstBps : undefined,
      });

      if (updated.storeKind === 'retail' && updated.verifyState === 'verified') {
        sseHub.emitPublicRetail('shop.status', {
          shopId: updated.id,
          isOpen: updated.isOpen,
          isDelivNow: updated.isDelivNow,
          ownDelivOnly: updated.ownDelivOnly,
          minDelivFeePaise: updated.minDelivFeePaise,
          minOrderPaise: updated.minOrderPaise,
        });
      }

      res.status(200).json({ success: true, data: { shop: updated } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/shop/inventory', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const items = await shopService.listShopInventory(req.ownedShop!.id, { publicOnly: false });
      res.status(200).json({ success: true, data: { items } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch(
    '/shop/inventory/:invItemId',
    mw.requireAuth,
    mw.requireShopOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const shop = req.ownedShop!;
        const body = (req.body || {}) as Record<string, unknown>;
        const updated = await shopService.adjustInventoryItem(shop.id, String(req.params.invItemId || ''), req.auth!.userId, {
          sellPaise: typeof body.sellPaise === 'number' ? body.sellPaise : undefined,
          mrpPaise: typeof body.mrpPaise === 'number' ? body.mrpPaise : undefined,
          stockQty: typeof body.stockQty === 'number' ? body.stockQty : undefined,
          lowThresh: typeof body.lowThresh === 'number' ? body.lowThresh : undefined,
          isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
        });

        if (shop.storeKind === 'retail' && shop.verifyState === 'verified') {
          sseHub.emitPublicRetail('inventory.updated', {
            shopId: shop.id,
            invItemId: updated.id,
            stockQty: updated.stockQty,
            availableQty: updated.availableQty,
            sellPaise: updated.sellPaise,
            mrpPaise: updated.mrpPaise,
            isActive: updated.isActive,
          });
        }

        res.status(200).json({ success: true, data: { item: updated } });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.get('/shop/tiers', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tiers = await shopService.getShopTierConfigs(req.ownedShop!.id);
      res.status(200).json({ success: true, data: { tiers } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.put('/shop/tiers', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const tiers = body.tiers as TierConfigInput[] | undefined;
      if (!tiers) {
        sendApiError(res, 400, 'MISSING_TIERS', 'Request body must contain tiers array.');
        return;
      }
      const saved = await shopService.updateShopTierConfigs(req.ownedShop!.id, req.auth!.userId, tiers);
      res.status(200).json({ success: true, data: { tiers: saved } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/shop/customers', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const customers = await shopService.listShopCustomers(req.ownedShop!.id);
      res.status(200).json({ success: true, data: { customers } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.put(
    '/shop/customers/:customerId/tier',
    mw.requireAuth,
    mw.requireShopOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const shop = req.ownedShop!;
        const body = (req.body || {}) as Record<string, unknown>;
        const tierCode = String(body.tierCode || '').trim().toLowerCase() as TierCode;
        const reason = typeof body.reason === 'string' ? body.reason : undefined;
        const isManualOvrd = typeof body.isManualOvrd === 'boolean' ? body.isManualOvrd : true;

        const updated = await shopService.overrideCustomerTier({
          shopId: shop.id,
          custUserId: String(req.params.customerId || ''),
          actorUserId: req.auth!.userId,
          tierCode,
          reason,
          isManualOvrd,
        });

        sseHub.emitTierUpdated({
          shopId: shop.id,
          custUserId: updated.custUserId,
          payload: updated,
        });

        res.status(200).json({ success: true, data: { customerTier: updated } });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.post(
    '/shop/tier-suggestions',
    mw.requireAuth,
    mw.requireShopOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const shopId = req.ownedShop!.id;
        const [tiers, customers] = await Promise.all([
          shopService.getShopTierConfigs(shopId),
          shopService.listShopCustomers(shopId),
        ]);
        const suggestions = await suggestionProvider.suggestTierAdjustments({
          shopId,
          tiers,
          customers: customers.map((c) => ({
            custUserId: c.custUserId,
            fullName: c.fullName,
            tierCode: c.tierCode,
            totalSpendPaise: c.totalSpendPaise,
            pointsBal: c.pointsBal,
            isManualOvrd: c.isManualOvrd,
          })),
        });
        res.status(200).json({ success: true, data: { suggestions, advisoryOnly: true } });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.get('/shop/analytics', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!analyticsService) {
        sendApiError(res, 503, 'ANALYTICS_UNAVAILABLE', 'Analytics service not initialized.');
        return;
      }
      const rawRange = typeof req.query.range === 'string' ? req.query.range : '7d';
      const range: AnalyticsRange = rawRange === 'today' || rawRange === '30d' ? rawRange : '7d';
      const analytics = await analyticsService.getShopAnalytics(req.ownedShop!.id, range);
      res.status(200).json({ success: true, data: { analytics } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/shop/bills/export', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!analyticsService) {
        sendApiError(res, 503, 'ANALYTICS_UNAVAILABLE', 'Analytics service not initialized.');
        return;
      }
      const { csv } = await analyticsService.exportShopBillsCsv(req.ownedShop!.id, req.auth!.userId, {
        state: typeof req.query.state === 'string' ? req.query.state : undefined,
        cat: typeof req.query.cat === 'string' ? req.query.cat : undefined,
        fromUtc: typeof req.query.fromUtc === 'string' ? req.query.fromUtc : undefined,
        toUtc: typeof req.query.toUtc === 'string' ? req.query.toUtc : undefined,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="shop-bills.csv"');
      res.status(200).send(csv);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
