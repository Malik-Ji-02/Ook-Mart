import { Router, type Response } from 'express';
import { handleRouteError, type AuthenticatedRequest, type createAuthMiddleware } from '../middleware/auth.js';
import type { ShopService } from '../services/shopService.js';

export function createCustomerTiersRouter(
  shopService: ShopService,
  mw: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();

  router.get('/me/tiers', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tiers = await shopService.listCustomerTiersAcrossRetailShops(req.auth!.userId);
      res.status(200).json({ success: true, data: { tiers } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
