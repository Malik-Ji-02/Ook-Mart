import path from 'node:path';
import { Router, type Response } from 'express';
import type { Knex } from 'knex';
import { handleRouteError as handleAuthError, sendApiError, type AuthenticatedRequest, type AuthMiddlewareSet } from '../middleware/auth.js';
import { ConsoleErrorReporter } from '../services/errorReporter.js';
import { assertRecentReauth } from '../services/admin/adminTypes.js';
import { BannerService } from '../services/bannerService.js';
import type { SseHub } from '../services/sseHub.js';
import type { IRateLimiter } from '../services/rateLimiter.js';
import { AuthError } from '../services/otpService.js';

const reporter = new ConsoleErrorReporter();

function handleRouteError(res: Response, err: unknown) {
  if (err instanceof AuthError) {
    handleAuthError(res, err);
    return;
  }
  reporter.captureException(err, { statusCode: 500 });
  sendApiError(res, 500, 'INTERNAL_ERROR', 'Unable to complete the banner request. Please try again.');
}

export function createHomeBannersRouter(db: Knex, auth: AuthMiddlewareSet, env: NodeJS.ProcessEnv, hub: SseHub, limiter: IRateLimiter) {
  const router = Router(), banners = new BannerService(db, env, hub);
  const admin = [auth.requireAuth, auth.requireAdmin];
  const limited = (kind: string, limit: number, seconds: number) => async (req: AuthenticatedRequest, res: Response, next: () => void) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const a = await limiter.consume('banner:' + kind + ':user:' + req.auth!.userId, limit, seconds);
      const b = await limiter.consume('banner:' + kind + ':ip:' + ip, limit * 5, seconds);
      if (!a.allowed || !b.allowed) throw new AuthError(429, 'RATE_LIMITED', 'Too many banner requests.');
      next();
    } catch (err) { handleRouteError(res, err); }
  };
  router.get('/api/public/banners', auth.requireAuth, async (_req: AuthenticatedRequest, res) => {
    try {
      const user = await db('app_user').select('city_code').where({ id: _req.auth!.userId }).first();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ success: true, data: await banners.publicList(user?.city_code || null) });
    }
    catch (err) { handleRouteError(res, err); }
  });
  for (const event of ['view', 'click'] as const) {
    router.post('/api/public/banners/:id/' + event, auth.requireAuth, limited(event, 120, 60), async (req, res) => {
      try { await banners.count(String(req.params.id), event); res.json({ success: true, data: {} }); }
      catch (err) { handleRouteError(res, err); }
    });
  }
  router.get('/media/banners/:key', async (req, res) => {
    try {
      const key = String(req.params.key);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|mp4|webm)$/.test(key))
        throw new AuthError(404, 'NOT_FOUND', 'Media not found.');
      const row = await db('banner').whereNull('deleted_utc').andWhere(function () {
        this.where('media_key', key).orWhere('small_key', key).orWhere('poster_key', key);
      }).first();
      if (!row) throw new AuthError(404, 'NOT_FOUND', 'Media not found.');
      const ext = key.split('.').pop();
      res.type(ext === 'webp' ? 'image/webp' : ext === 'mp4' ? 'video/mp4' : 'video/webm');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      // The private storage root can contain a dot-directory. The key is UUID-validated
      // and must already belong to a banner before it reaches sendFile.
      res.sendFile(path.join(banners.uploads.root, key), { dotfiles: 'allow' }, err => {
        if (err && !res.headersSent) handleRouteError(res, new AuthError(404, 'NOT_FOUND', 'Media not found.'));
      });
    } catch (err) { handleRouteError(res, err); }
  });
  router.get('/api/admin/banners', ...admin, async (req, res) => {
    try { res.json({ success: true, data: await banners.adminList(
      typeof req.query.status === 'string' ? req.query.status : 'all',
      Number(req.query.page ?? 1), Number(req.query.limit ?? 20)) }); } catch (err) { handleRouteError(res, err); }
  });
  router.post('/api/admin/banners', ...admin, limited('upload', 20, 3600), async (req: AuthenticatedRequest, res) => {
    try {
      const { input, assets } = await banners.uploads.receive(req);
      res.status(201).json({ success: true, data: await banners.save(req.auth!.userId, input, assets) });
    } catch (err) { handleRouteError(res, err); }
  });
  router.put('/api/admin/banners/reorder', ...admin, async (req: AuthenticatedRequest, res) => {
    try { await banners.reorder(req.auth!.userId, req.body?.ids); res.json({ success: true, data: {} }); }
    catch (err) { handleRouteError(res, err); }
  });
  router.put('/api/admin/banners/settings', ...admin, async (req: AuthenticatedRequest, res) => {
    try { await banners.updateSettings(req.auth!.userId, req.body || {}); res.json({ success: true, data: {} }); }
    catch (err) { handleRouteError(res, err); }
  });
  router.patch('/api/admin/banners/:id', ...admin, async (req: AuthenticatedRequest, res) => {
    try { res.json({ success: true, data: await banners.save(req.auth!.userId, req.body || {}, undefined, String(req.params.id)) }); }
    catch (err) { handleRouteError(res, err); }
  });
  router.put('/api/admin/banners/:id/media', ...admin, limited('upload', 20, 3600), async (req: AuthenticatedRequest, res) => {
    try {
      const { input, assets } = await banners.uploads.receive(req);
      res.json({ success: true, data: await banners.save(req.auth!.userId, input, assets, String(req.params.id)) });
    } catch (err) { handleRouteError(res, err); }
  });
  router.delete('/api/admin/banners/:id', ...admin, async (req: AuthenticatedRequest, res) => {
    try {
      await assertRecentReauth(db, req.auth!.userId);
      await banners.remove(req.auth!.userId, String(req.params.id), req.query.permanent === 'true');
      res.json({ success: true, data: {} });
    } catch (err) { handleRouteError(res, err); }
  });
  return router;
}
