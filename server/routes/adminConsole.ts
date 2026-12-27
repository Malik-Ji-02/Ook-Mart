import { Router, type Response } from 'express';
import type { Knex } from 'knex';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type AuthMiddlewareSet,
} from '../middleware/auth.js';
import { AdminCatalogOpsService } from '../services/admin/adminCatalogOpsService.js';
import { AdminOpsService } from '../services/admin/adminOpsService.js';
import { AdminOverviewService } from '../services/admin/adminOverviewService.js';
import { parsePageQuery } from '../services/admin/adminTypes.js';
import { AdminUserService } from '../services/admin/adminUserService.js';
import { AuthError } from '../services/otpService.js';
import type { SseHub } from '../services/sseHub.js';

export function createAdminConsoleRouter(
  db: Knex,
  auth: AuthMiddlewareSet,
  env: NodeJS.ProcessEnv = process.env,
  sseHub?: SseHub,
): Router {
  const router = Router();
  const guard = [auth.requireAuth, auth.requireAdmin];
  const overview = new AdminOverviewService(db);
  const users = new AdminUserService(db, sseHub);
  const ops = new AdminOpsService(db);
  const catOps = new AdminCatalogOpsService(db);

  // 1. Overview analytics + charts
  router.get('/admin/analytics', ...guard, async (_req, res) => {
    try {
      res.json({ success: true, data: await overview.getAnalyticsOverview() });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 2. Users module
  router.get('/admin/users', ...guard, async (req, res) => {
    try {
      const q = parsePageQuery(req.query as Record<string, unknown>, ['created_utc', 'full_name']);
      const data = await users.listUsers({
        ...q,
        role: typeof req.query.role === 'string' ? req.query.role : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/users/:userId', ...guard, async (req, res) => {
    try {
      res.json({ success: true, data: await users.getUserDetail(String(req.params.userId ?? '')) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/users/:userId/suspend', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ success: true, data: await users.suspendUser(req.auth!.userId, String(req.params.userId ?? ''), req.body?.reason) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/users/:userId/unsuspend', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ success: true, data: await users.unsuspendUser(req.auth!.userId, String(req.params.userId ?? ''), req.body?.reason) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/users/:userId/force-reset', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ success: true, data: await users.forcePasswordReset(req.auth!.userId, String(req.params.userId ?? ''), req.body?.reason) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/users/:userId/cancel-force-reset', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ success: true, data: await users.cancelForcedReset(req.auth!.userId, String(req.params.userId ?? ''), req.body?.reason) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/admin/users/:userId', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ success: true, data: await users.updateUserProfile(req.auth!.userId, String(req.params.userId ?? ''), req.body || {}) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/users/:userId/roles', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      const action = req.body?.action === 'remove' ? 'remove' : 'add';
      res.json({ success: true, data: await users.setNonAdminRole(req.auth!.userId, String(req.params.userId ?? ''), req.body?.roleCode, action, req.body?.reason) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/users/:userId/deactivate', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ success: true, data: await users.deactivateUser(req.auth!.userId, String(req.params.userId ?? ''), req.body?.reason) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 3. Shops & Wholesalers
  router.get('/admin/shops', ...guard, async (req, res) => {
    try {
      const q = parsePageQuery(req.query as Record<string, unknown>, ['created_utc']);
      const data = await ops.listShops({
        ...q,
        storeKind: typeof req.query.storeKind === 'string' ? req.query.storeKind : undefined,
        appState: typeof req.query.appState === 'string' ? req.query.appState : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/shops/:shopId/detail', ...guard, async (req, res) => {
    try {
      res.json({ success: true, data: await ops.getShopFullDetail(String(req.params.shopId ?? '')) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/admin/shops/:shopId/compliance', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      const shopId = String(req.params.shopId ?? '');
      const data = await ops.updateShopCompliance(req.auth!.userId, shopId, req.body || {});
      sseHub?.emitPublicRetail('shop.status', { shopId });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 4. Drivers
  router.get('/admin/drivers', ...guard, async (req, res) => {
    try {
      const q = parsePageQuery(req.query as Record<string, unknown>, ['created_utc']);
      res.json({ success: true, data: await ops.listDrivers({ ...q, appState: typeof req.query.appState === 'string' ? req.query.appState : undefined }) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/drivers/:driverId/detail', ...guard, async (req, res) => {
    try {
      res.json({ success: true, data: await ops.getDriverFullDetail(String(req.params.driverId ?? '')) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 5. Orders & Bills
  router.get('/admin/bills', ...guard, async (req, res) => {
    try {
      const q = parsePageQuery(req.query as Record<string, unknown>, ['created_utc']);
      res.json({
        success: true,
        data: await ops.listBills({
          ...q,
          billState: typeof req.query.billState === 'string' ? req.query.billState : undefined,
          billCat: typeof req.query.billCat === 'string' ? req.query.billCat : undefined,
        }),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/bills/:billId/detail', ...guard, async (req, res) => {
    try {
      res.json({ success: true, data: await ops.getBillFullDetail(String(req.params.billId ?? '')) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/bills/:billId/cancel', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      const billId = String(req.params.billId ?? '');
      const data = await ops.cancelNonPaidBill(req.auth!.userId, billId, req.body?.reason);
      sseHub?.emitPublicRetail('inventory.updated', { billId });
      sseHub?.emitPublicRetail('bill:updated', { billId, billState: 'cancelled' });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 6. Deliveries & Dispatch
  router.get('/admin/deliveries', ...guard, async (req, res) => {
    try {
      const q = parsePageQuery(req.query as Record<string, unknown>, ['created_utc']);
      res.json({
        success: true,
        data: await ops.listDeliveries({
          ...q,
          delivState: typeof req.query.delivState === 'string' ? req.query.delivState : undefined,
          delivMode: typeof req.query.delivMode === 'string' ? req.query.delivMode : undefined,
        }),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/deliveries/:jobId/detail', ...guard, async (req, res) => {
    try {
      res.json({ success: true, data: await ops.getDeliveryDetail(String(req.params.jobId ?? '')) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/deliveries/:jobId/state', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      const target = req.body?.state === 'failed' ? 'failed' : req.body?.state === 'cancelled' ? 'cancelled' : null;
      if (!target) throw new AuthError(400, 'INVALID_STATE', 'State must be failed or cancelled.');
      res.json({ success: true, data: await ops.failOrCancelDelivery(req.auth!.userId, String(req.params.jobId ?? ''), target, req.body?.reason) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 7. Catalog & 11. Enrichment Jobs
  router.get('/admin/catalog/items', ...guard, async (req, res) => {
    try {
      const q = parsePageQuery(req.query as Record<string, unknown>, ['created_utc']);
      res.json({ success: true, data: await catOps.listCatalog({ ...q, verifyState: typeof req.query.verifyState === 'string' ? req.query.verifyState : undefined }) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/admin/catalog/items/:catItemId', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ success: true, data: await catOps.updateCatalogItem(req.auth!.userId, String(req.params.catItemId ?? ''), req.body || {}) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/enrichment-jobs', ...guard, async (req, res) => {
    try {
      const q = parsePageQuery(req.query as Record<string, unknown>, ['created_utc']);
      res.json({ success: true, data: await catOps.listEnrichmentJobs({ ...q, jobState: typeof req.query.jobState === 'string' ? req.query.jobState : undefined }) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/enrichment-jobs/:jobId/retry', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ success: true, data: await catOps.retryEnrichmentJob(req.auth!.userId, String(req.params.jobId ?? '')) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 8. Wholesale Orders
  router.get('/admin/wholesale-orders', ...guard, async (req, res) => {
    try {
      const q = parsePageQuery(req.query as Record<string, unknown>, ['created_utc']);
      res.json({ success: true, data: await catOps.listWholesaleOrders({ ...q, orderState: typeof req.query.orderState === 'string' ? req.query.orderState : undefined }) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 9. Support / Complaints
  router.get('/admin/tickets', ...guard, async (req, res) => {
    try {
      const q = parsePageQuery(req.query as Record<string, unknown>, ['created_utc']);
      res.json({ success: true, data: await catOps.listTickets({ ...q, ticketState: typeof req.query.ticketState === 'string' ? req.query.ticketState : undefined }) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.patch('/admin/tickets/:ticketId', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      const ticketId = String(req.params.ticketId ?? '');
      const data = await catOps.updateTicket(req.auth!.userId, ticketId, req.body || {});
      sseHub?.emitPublicRetail('ticket.updated', { ticketId });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // 12. Platform Settings
  router.get('/admin/settings', ...guard, async (_req, res) => {
    try {
      res.json({ success: true, data: await catOps.getSettings(env) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.put('/admin/settings', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      res.json({ success: true, data: await catOps.updateSettings(req.auth!.userId, (req.body || {}) as Record<string, unknown>) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // CSV Export (capped 10,000 rows, audited)
  router.get('/admin/export/:resource', ...guard, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const resource = String(req.params.resource ?? '');
      const bigQ = parsePageQuery({ ...req.query, page: 1, limit: 100 }, ['created_utc']);
      bigQ.limit = 10000;
      let rows: Array<Record<string, unknown>> = [];
      let cols: string[] = [];
      if (resource === 'users') {
        rows = (await users.listUsers(bigQ)).items;
        cols = ['id', 'fullName', 'phoneE164', 'emailAddr', 'isActive', 'createdUtc', 'lastLoginUtc'];
      } else if (resource === 'shops') {
        rows = (await ops.listShops(bigQ)).items;
        cols = ['id', 'shopName', 'storeKind', 'billCat', 'gstin', 'appState', 'isOpen', 'isSusp', 'ownerName', 'ownerPhone'];
      } else if (resource === 'bills') {
        rows = (await ops.listBills(bigQ)).items;
        cols = ['id', 'billNo', 'billState', 'billCat', 'fulfillMode', 'totalPaise', 'shopName', 'custName', 'createdUtc'];
      } else if (resource === 'drivers') {
        rows = (await ops.listDrivers(bigQ)).items;
        cols = ['id', 'fullName', 'phoneE164', 'vehKind', 'vehRegNo', 'appState', 'isApproved', 'isOnline', 'isSusp'];
      } else if (resource === 'tickets') {
        rows = (await catOps.listTickets(bigQ)).items;
        cols = ['id', 'userName', 'userPhone', 'roleCode', 'subject', 'ticketState', 'createdUtc'];
      } else {
        throw new AuthError(400, 'INVALID_RESOURCE', 'Unsupported CSV export resource.');
      }
      const csv = await catOps.exportCsv(req.auth!.userId, resource, rows, cols);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="ookmart-${resource}.csv"`);
      res.send(csv);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
