import { Router } from 'express';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type AuthMiddlewareSet,
} from '../middleware/auth.js';
import type { DriverStatusService } from '../services/onboarding/driverStatusService.js';

export function createDriverStatusRouter(
  driverStatus: DriverStatusService,
  auth: AuthMiddlewareSet,
): Router {
  const router = Router();

  router.get('/driver/status', auth.requireAuth, auth.requireRole('driver'), async (req: AuthenticatedRequest, res) => {
    try {
      const data = await driverStatus.getStatus(req.auth!.userId);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post('/driver/status', auth.requireAuth, auth.requireRole('driver'), async (req: AuthenticatedRequest, res) => {
    try {
      const isOnline = Boolean((req.body as Record<string, unknown> | undefined)?.isOnline);
      const data = await driverStatus.setOnlineStatus(req.auth!.userId, isOnline);
      res.json({ success: true, data });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
