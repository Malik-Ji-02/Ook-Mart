import { Router } from 'express';
import type { Knex } from 'knex';
import { handleRouteError, type AuthenticatedRequest, type createAuthMiddleware } from '../middleware/auth.js';
import { listCities, requireCity, resolveCity, saveCity } from '../services/serviceCity.js';
import { AuthError } from '../services/otpService.js';

export function createServiceCitiesRouter(db: Knex, auth: ReturnType<typeof createAuthMiddleware>) {
  const r = Router();
  r.get('/api/cities', async (_req, res) => {
    try { res.json({ success: true, data: await listCities(db) }); } catch (e) { handleRouteError(res, e); }
  });
  r.post('/api/cities/resolve', async (req, res) => {
    try { res.json({ success: true, data: await resolveCity(db, req.body?.lat, req.body?.lng) }); }
    catch (e) { handleRouteError(res, e); }
  });
  r.get('/api/location', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = await db('app_user').select('city_code', 'location_lat', 'location_lng', 'location_source').where({ id: req.auth!.userId }).first();
      const city = await requireCity(db, user?.city_code);
      res.json({ success: true, data: { city, lat: user?.location_lat == null ? city.lat : Number(user.location_lat),
        lng: user?.location_lng == null ? city.lng : Number(user.location_lng), source: user?.location_source || 'manual' } });
    } catch (e) { handleRouteError(res, e); }
  });
  r.put('/api/location', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { code, source, lat, lng } = req.body || {};
      if (source !== 'manual' && source !== 'gps') throw new AuthError(400, 'INVALID_LOCATION', 'Choose a location source.');
      const city = source === 'gps' ? await resolveCity(db, lat, lng) : await requireCity(db, code);
      if (source === 'gps' && city.code !== code) throw new AuthError(400, 'INVALID_LOCATION', 'Location does not match the selected city.');
      await db('app_user').where({ id: req.auth!.userId }).update({
        city_code: city.code, location_lat: source === 'gps' ? lat : city.lat,
        location_lng: source === 'gps' ? lng : city.lng, location_source: source, updated_utc: new Date(),
      });
      res.json({ success: true, data: city });
    } catch (e) { handleRouteError(res, e); }
  });
  r.get('/api/admin/cities', auth.requireAuth, auth.requireAdmin, async (_req, res) => {
    try { res.json({ success: true, data: await listCities(db, true) }); } catch (e) { handleRouteError(res, e); }
  });
  r.post('/api/admin/cities', auth.requireAuth, auth.requireAdmin, async (req: AuthenticatedRequest, res) => {
    try { res.status(201).json({ success: true, data: await saveCity(db, req.auth!.userId, req.body || {}) }); }
    catch (e) { handleRouteError(res, e); }
  });
  r.put('/api/admin/cities/:code', auth.requireAuth, auth.requireAdmin, async (req: AuthenticatedRequest, res) => {
    try { res.json({ success: true, data: await saveCity(db, req.auth!.userId, req.body || {}, String(req.params.code)) }); }
    catch (e) { handleRouteError(res, e); }
  });
  return r;
}
