import { Router } from 'express';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type AuthMiddlewareSet,
} from '../middleware/auth.js';
import type { DeliveryLifecycleService } from '../services/delivery/deliveryLifecycleService.js';
import type { DeliveryQueryService } from '../services/delivery/deliveryQueryService.js';
import type { DispatchService } from '../services/delivery/dispatchService.js';
import type { LocationTrackingService } from '../services/delivery/locationTrackingService.js';

export function createDeliveryRouter(
  dispatch: DispatchService,
  lifecycle: DeliveryLifecycleService,
  queries: DeliveryQueryService,
  tracking: LocationTrackingService,
  auth: AuthMiddlewareSet,
): Router {
  const router = Router();

  // Shopkeeper delivery & ledger endpoints
  router.get('/shop/deliveries', auth.requireAuth, auth.requireShopOwner, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await queries.getShopDeliveriesAndLedger(req.ownedShop!.id);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/deliveries/:jobId/broadcast', auth.requireAuth, auth.requireShopOwner, async (req: AuthenticatedRequest, res) => {
    try {
      const ringIdx = typeof req.body?.ringIdx === 'number' ? req.body.ringIdx : 0;
      const data = await dispatch.broadcastToRing({
        jobId: String(req.params.jobId ?? ''),
        shopId: req.ownedShop!.id,
        actorRole: 'shopkeeper',
        ringIdx,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/deliveries/:jobId/own-delivery', auth.requireAuth, auth.requireShopOwner, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await lifecycle.startOwnDelivery({
        jobId: String(req.params.jobId ?? ''),
        shopId: req.ownedShop!.id,
        actorUserId: req.auth!.userId,
        etaMins: Number(req.body?.etaMins ?? 25),
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/deliveries/:jobId/complete', auth.requireAuth, auth.requireShopOwner, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await lifecycle.completeDelivery({
        jobId: String(req.params.jobId ?? ''),
        actorRole: 'shopkeeper',
        actorUserId: req.auth!.userId,
        shopId: req.ownedShop!.id,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/deliveries/:jobId/cancel', auth.requireAuth, auth.requireShopOwner, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await lifecycle.cancelJob({
        jobId: String(req.params.jobId ?? ''),
        shopId: req.ownedShop!.id,
        actorUserId: req.auth!.userId,
        reason: String(req.body?.reason ?? ''),
        refundNote: String(req.body?.refundNote ?? ''),
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/shop/driver-ledger/:ledgerId/settle', auth.requireAuth, auth.requireShopOwner, async (req: AuthenticatedRequest, res) => {
    try {
      const data = await lifecycle.settleLedgerRow(
        req.ownedShop!.id,
        String(req.params.ledgerId ?? ''),
        req.auth!.userId,
        typeof req.body?.note === 'string' ? req.body.note : undefined,
      );
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Driver dispatch & completion endpoints
  router.get('/driver/dispatch', auth.requireAuth, auth.requireRole('driver'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await queries.getDriverFeed(req.auth!.userId);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/driver/offers/:jobId/accept', auth.requireAuth, auth.requireRole('driver'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await dispatch.acceptOffer(String(req.params.jobId ?? ''), req.auth!.userId);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/driver/offers/:jobId/decline', auth.requireAuth, auth.requireRole('driver'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await dispatch.declineOffer(String(req.params.jobId ?? ''), req.auth!.userId);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/driver/jobs/:jobId/pickup', auth.requireAuth, auth.requireRole('driver'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await lifecycle.driverMarkPickedUp(String(req.params.jobId ?? ''), req.auth!.userId);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/driver/jobs/:jobId/deliver', auth.requireAuth, auth.requireRole('driver'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await lifecycle.completeDelivery({
        jobId: String(req.params.jobId ?? ''),
        actorRole: 'driver',
        actorUserId: req.auth!.userId,
        pinCode: String(req.body?.code ?? ''),
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/driver/location/ping', auth.requireAuth, auth.requireRole('driver'), async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await tracking.recordDriverPing({
        driverUserId: req.auth!.userId,
        jobId: String(body.jobId ?? ''),
        lat: Number(body.lat),
        lng: Number(body.lng),
        timestampUtc: typeof body.timestampUtc === 'string' ? body.timestampUtc : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Customer order tracking & delivery PIN endpoint
  router.get('/me/deliveries/:billId', auth.requireAuth, auth.requireRole('customer'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await queries.getCustomerDeliveryForBill(String(req.params.billId ?? ''), req.auth!.userId);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
