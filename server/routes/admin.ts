import { Router } from 'express';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type AuthMiddlewareSet,
} from '../middleware/auth.js';
import type { AdminActionService, AdminDecision } from '../services/onboarding/adminActionService.js';
import type { AdminService } from '../services/onboarding/adminService.js';
import { AuthError } from '../services/otpService.js';

function parseDecision(raw: unknown): AdminDecision {
  if (raw === 'approve' || raw === 'reject' || raw === 'suspend' || raw === 'unsuspend') {
    return raw;
  }
  throw new AuthError(400, 'INVALID_DECISION', 'Decision must be approve, reject, suspend, or unsuspend.');
}

export function createAdminRouter(
  adminQueries: AdminService,
  adminActions: AdminActionService,
  auth: AuthMiddlewareSet,
): Router {
  const router = Router();
  const guard = [auth.requireAuth, auth.requireAdmin];

  router.get('/admin/overview', ...guard, async (_req, res) => {
    try {
      const data = await adminQueries.getOverviewCounts();
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/applications', ...guard, async (req, res) => {
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const data = await adminQueries.listApplications(state);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/applications/:kind/:id', ...guard, async (req, res) => {
    try {
      const kind = req.params.kind === 'driver' ? 'driver' : req.params.kind === 'shop' ? 'shop' : null;
      if (!kind) throw new AuthError(400, 'INVALID_KIND', 'kind must be shop or driver.');
      const data = await adminQueries.getApplicationDetail(kind, String(req.params.id ?? ''));
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/shops/:shopId/decision', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const billCat = body.billCat === 'gst' ? 'gst' : body.billCat === 'local' ? 'local' : undefined;
      const data = await adminActions.reviewShop({
        adminUserId: req.auth!.userId,
        shopId: String(req.params.shopId ?? ''),
        decision: parseDecision(body.decision),
        billCat,
        note: typeof body.note === 'string' ? body.note : null,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/drivers/:driverId/decision', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const data = await adminActions.reviewDriver({
        adminUserId: req.auth!.userId,
        driverId: String(req.params.driverId ?? ''),
        decision: parseDecision(body.decision),
        note: typeof body.note === 'string' ? body.note : null,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/docs/:scope/:docId/decision', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      const scope = req.params.scope === 'driver' ? 'driver' : req.params.scope === 'shop' ? 'shop' : null;
      if (!scope) throw new AuthError(400, 'INVALID_SCOPE', 'scope must be shop or driver.');
      const body = (req.body || {}) as Record<string, unknown>;
      const decision = body.decision === 'approved' ? 'approved' : body.decision === 'rejected' ? 'rejected' : null;
      if (!decision) throw new AuthError(400, 'INVALID_DECISION', 'Document decision must be approved or rejected.');
      const data = await adminActions.reviewDocument({
        adminUserId: req.auth!.userId,
        scope,
        docId: String(req.params.docId ?? ''),
        decision,
        reason: typeof body.reason === 'string' ? body.reason : null,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/catalog/reports', ...guard, async (_req, res) => {
    try {
      const data = await adminActions.listCatalogReports();
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/admin/catalog/:catItemId/moderate', ...guard, async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const action = body.action === 'admin_verify' ? 'admin_verify' : 'dismiss_report';
      const data = await adminActions.moderateCatalogItem({
        adminUserId: req.auth!.userId,
        catItemId: String(req.params.catItemId ?? ''),
        action,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/admin/audit-logs', ...guard, async (req, res) => {
    try {
      const data = await adminActions.listAuditLogs({
        actionCode: typeof req.query.actionCode === 'string' ? req.query.actionCode : undefined,
        entityKind: typeof req.query.entityKind === 'string' ? req.query.entityKind : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
