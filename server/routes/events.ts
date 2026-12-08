import { Router, type Response } from 'express';
import type { Knex } from 'knex';
import { handleRouteError, type AuthenticatedRequest, type createAuthMiddleware } from '../middleware/auth.js';
import { ShopRepo } from '../repositories/ShopRepo.js';
import type { SseHub } from '../services/sseHub.js';

export function createEventsRouter(
  db: Knex,
  mw: ReturnType<typeof createAuthMiddleware>,
  sseHub: SseHub,
): Router {
  const router = Router();
  const shops = new ShopRepo(db);

  router.get('/events/stream', mw.requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const owned = await shops.findByOwner(req.auth!.userId);
      sseHub.register({
        userId: req.auth!.userId,
        activeRole: req.auth!.activeRole,
        ownedShopIds: owned.map((s) => s.id),
        res,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
