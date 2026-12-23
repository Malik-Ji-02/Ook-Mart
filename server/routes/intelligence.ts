import { Router } from 'express';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type AuthMiddlewareSet,
} from '../middleware/auth.js';
import type { ForecastService } from '../services/intelligence/forecastService.js';
import type { HouseholdListService } from '../services/intelligence/householdListService.js';
import type { RoleMapService } from '../services/intelligence/roleMapService.js';
import type { SmartCartService } from '../services/intelligence/smartCartService.js';

export function createIntelligenceRouter(
  smartCart: SmartCartService,
  forecasts: ForecastService,
  lists: HouseholdListService,
  roleMaps: RoleMapService,
  auth: AuthMiddlewareSet,
): Router {
  const router = Router();

  // Customer Smart Cart optimization + real draft cart creation
  router.post('/smart-cart/optimize', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await smartCart.optimize({
        lat: typeof body.lat === 'number' ? body.lat : undefined,
        lng: typeof body.lng === 'number' ? body.lng : undefined,
        radiusKm: typeof body.radiusKm === 'number' ? body.radiusKm : undefined,
        mode: body.mode === 'cheapest' || body.mode === 'nearest' || body.mode === 'balanced' ? body.mode : 'balanced',
        preferVerifiedQuality: Boolean(body.preferVerifiedQuality),
        fulfillMode: body.fulfillMode === 'pickup' ? 'pickup' : 'delivery',
        lines: Array.isArray(body.lines) ? body.lines : [],
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/smart-cart/create-carts', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await smartCart.createDraftCarts(req.auth!.userId, {
        fulfillMode: body.fulfillMode === 'pickup' ? 'pickup' : 'delivery',
        addressId: typeof body.addressId === 'string' ? body.addressId : null,
        carts: Array.isArray(body.carts) ? body.carts : [],
      });
      res.status(201).json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Shopkeeper 28-day moving average restock suggestions + wholesale offers
  router.get('/shop/restock-suggestions', auth.requireAuth, auth.requireShopOwner, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await forecasts.getShopRestockSuggestions(req.ownedShop!.id);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Customer real pantry depletion cycles & server-backed household lists
  router.get('/me/pantry-forecast', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await forecasts.getCustomerPantryForecast(req.auth!.userId);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/me/lists', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await lists.getUserLists(req.auth!.userId);
      res.json({ success: true, data: { lists: data } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/me/lists', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const list = await lists.createList(
        req.auth!.userId,
        String(body.title ?? ''),
        typeof body.budgetPaise === 'number' ? body.budgetPaise : 800000,
      );
      res.status(201).json({ success: true, data: { list } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/me/lists/:id', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await lists.updateList(req.auth!.userId, String(req.params.id ?? ''), {
        title: typeof body.title === 'string' ? body.title : undefined,
        budgetPaise: typeof body.budgetPaise === 'number' ? body.budgetPaise : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/me/lists/:id/items', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const item = await lists.addItem(req.auth!.userId, String(req.params.id ?? ''), {
        itemLabel: String(body.itemLabel ?? ''),
        sizeLabel: typeof body.sizeLabel === 'string' ? body.sizeLabel : null,
        qty: typeof body.qty === 'number' ? body.qty : 1,
        catItemId: typeof body.catItemId === 'string' ? body.catItemId : null,
      });
      res.status(201).json({ success: true, data: { item } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/me/list-items/:itemId', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await lists.toggleOrDeleteItem(req.auth!.userId, String(req.params.itemId ?? ''), 'patch', {
        isChecked: typeof body.isChecked === 'boolean' ? body.isChecked : undefined,
        qty: typeof body.qty === 'number' ? body.qty : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.delete('/me/list-items/:itemId', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await lists.toggleOrDeleteItem(req.auth!.userId, String(req.params.itemId ?? ''), 'delete');
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Shared 5-role scoped map endpoint
  router.get('/map/data', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const lat = req.query.lat ? Number(req.query.lat) : undefined;
      const lng = req.query.lng ? Number(req.query.lng) : undefined;
      const data = await roleMaps.getRoleMapData({
        userId: req.auth!.userId,
        activeRole: req.auth!.activeRole,
        lat,
        lng,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
