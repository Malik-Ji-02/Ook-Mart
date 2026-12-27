import express, { Router, type Request, type Response } from 'express';
import {
  handleRouteError,
  sendApiError,
  type AuthenticatedRequest,
  type createAuthMiddleware,
} from '../middleware/auth.js';
import type { ProductMediaService } from '../services/productMediaService.js';
import type { SseHub } from '../services/sseHub.js';

export function createMediaRouter(
  media: ProductMediaService,
  mw: ReturnType<typeof createAuthMiddleware>,
  sseHub: SseHub,
): Router {
  const router = Router();
  const largeJsonParser = express.json({ limit: '8mb' });

  router.get('/media/products/:file', async (req: Request, res: Response) => {
    try {
      const buf = await media.readMediaFile(String(req.params.file || ''));
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.status(200).send(buf);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.post(
    '/shop/inventory/:invItemId/photo',
    mw.requireAuth,
    mw.requireShopOwner,
    largeJsonParser,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const rawBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64 : '';
        const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',', 2)[1] : rawBase64;
        if (!cleanBase64) {
          sendApiError(res, 400, 'EMPTY_UPLOAD', 'fileBase64 payload is required.');
          return;
        }
        const rawBuffer = Buffer.from(cleanBase64, 'base64');
        const result = await media.uploadInventoryPhoto(
          req.ownedShop!.id,
          String(req.params.invItemId || ''),
          req.auth!.userId,
          rawBuffer,
        );
        sseHub.emitToShop(req.ownedShop!.id, 'inventory.updated', {
          shopId: req.ownedShop!.id,
          invItemId: result.invItemId,
          ownImgStatus: result.imgStatus,
        });
        res.status(201).json({ success: true, data: result });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.get(
    '/admin/photo-moderation',
    mw.requireAuth,
    mw.requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const status = typeof req.query.status === 'string' ? req.query.status : undefined;
        const items = await media.listModerationQueue(status);
        res.status(200).json({ success: true, data: { items } });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.post(
    '/admin/photo-moderation/inventory/:invItemId/approve',
    mw.requireAuth,
    mw.requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const promoteToCatalog = Boolean(body.promoteToCatalog);
        const result = await media.approveInventoryPhoto(
          String(req.params.invItemId || ''),
          req.auth!.userId,
          promoteToCatalog,
        );
        sseHub.emitPublicRetail('inventory.updated', {
          shopId: result.shopId,
          invItemId: result.invItemId,
          imageUrl: result.imageUrl,
          thumbUrl: result.thumbUrl,
        });
        if (result.promotedToCatalog) {
          sseHub.emitPublicRetail('catalog.updated', { catItemId: result.catItemId });
        }
        res.status(200).json({ success: true, data: result });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  router.post(
    '/admin/photo-moderation/inventory/:invItemId/reject',
    mw.requireAuth,
    mw.requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const result = await media.rejectInventoryPhoto(
          String(req.params.invItemId || ''),
          req.auth!.userId,
          String(body.reason ?? ''),
        );
        sseHub.emitToShop(result.shopId, 'inventory.updated', {
          shopId: result.shopId,
          invItemId: result.invItemId,
          ownImgStatus: result.imgStatus,
        });
        res.status(200).json({ success: true, data: result });
      } catch (err) {
        handleRouteError(res, err);
      }
    },
  );

  return router;
}
