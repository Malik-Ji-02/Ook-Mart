import { Router, type Response } from 'express';
import type { Knex } from 'knex';
import { mapNumber, pickCol } from '../db/rowMapper.js';
import { handleRouteError, type AuthenticatedRequest, type createAuthMiddleware } from '../middleware/auth.js';

/**
 * Role-scoped endpoints protected by requireAuth + requireRole / requireShopOwner / requireAdmin.
 * Used directly by RBAC boundary tests and extended across WP-5 through WP-9.
 */
export function createRoleScopeRouter(
  db: Knex,
  mw: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();

  router.get('/shop/me', mw.requireAuth, mw.requireShopOwner, async (req: AuthenticatedRequest, res: Response) => {
    res.status(200).json({ success: true, data: { shop: req.ownedShop } });
  });

  router.get(
    '/shops/:shopId/owner-check',
    mw.requireAuth,
    mw.requireShopOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      res.status(200).json({ success: true, data: { shop: req.ownedShop } });
    },
  );

  router.get('/driver/me', mw.requireAuth, mw.requireRole('driver'), async (req: AuthenticatedRequest, res: Response) => {
    try {
      const profile = await db('driver_profile').where({ user_id: req.auth!.userId }).first();
      res.status(200).json({ success: true, data: { profile: profile ?? null } });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get(
    '/wholesale/me',
    mw.requireAuth,
    mw.requireRole('wholesaler'),
    mw.requireShopOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      res.status(200).json({ success: true, data: { wholesaler: req.ownedShop } });
    },
  );

  router.get('/admin/overview', mw.requireAuth, mw.requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const users = await db('app_user').count({ cnt: '*' }).first();
      const shops = await db('shop_store').count({ cnt: '*' }).first();
      res.status(200).json({
        success: true,
        data: {
          userCount: mapNumber(pickCol(users as Record<string, unknown>, 'cnt'), 'users.cnt', { isInteger: true }),
          shopCount: mapNumber(pickCol(shops as Record<string, unknown>, 'cnt'), 'shops.cnt', { isInteger: true }),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
