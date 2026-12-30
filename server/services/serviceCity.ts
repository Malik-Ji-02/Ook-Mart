import type { Knex } from 'knex';
import { newUuid } from '../db/rowMapper.js';
import { AuthError } from './otpService.js';
import { recordAdminAudit } from './admin/adminTypes.js';

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
function mapCity(r: Record<string, unknown>) {
  return { id: String(r.id).trim(), code: String(r.city_code).trim(), name: String(r.city_name),
    state: String(r.state_name), lat: Number(r.center_lat), lng: Number(r.center_lng),
    radiusKm: Number(r.radius_km), active: Number(r.is_active) === 1 };
}
export function validCoords(lat: unknown, lng: unknown): lat is number {
  return typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    typeof lng === 'number' && Number.isFinite(lng) && Math.abs(lng) <= 180;
}
export async function listCities(db: Knex, all = false) {
  const q = db('service_city').orderBy('city_name');
  if (!all) q.where({ is_active: 1 });
  return (await q).map(mapCity);
}
export async function requireCity(db: Knex | Knex.Transaction, code: unknown) {
  const row = typeof code === 'string' ? await db('service_city').where({ city_code: code, is_active: 1 }).first() : null;
  if (!row) throw new AuthError(403, 'CITY_UNAVAILABLE', 'This city is not currently available.');
  return mapCity(row);
}
export async function resolveCity(db: Knex, lat: unknown, lng: unknown) {
  if (!validCoords(lat, lng)) throw new AuthError(400, 'INVALID_LOCATION', 'Invalid location coordinates.');
  const cities = (await listCities(db)).map(c => ({ city: c, distance: distanceKm({ lat, lng: lng as number }, c) }))
    .filter(c => c.distance <= c.city.radiusKm).sort((a, b) => a.distance - b.distance);
  if (!cities.length) throw new AuthError(403, 'CITY_UNAVAILABLE', 'Ook Mart is not available at this location yet.');
  return cities[0].city;
}
export async function saveCity(db: Knex, actor: string, body: Record<string, unknown>, code?: string) {
  const cityCode = code || (typeof body.code === 'string' ? body.code.trim().toLowerCase() : '');
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const state = typeof body.state === 'string' ? body.state.trim() : '';
  const { lat, lng, radiusKm, active } = body;
  if (!/^[a-z0-9_]{2,40}$/.test(cityCode) || !name || name.length > 80 || !state || state.length > 80 ||
      !validCoords(lat, lng) || typeof radiusKm !== 'number' || !Number.isFinite(radiusKm) || radiusKm < 0.1 || radiusKm > 500 || typeof active !== 'boolean')
    throw new AuthError(400, 'INVALID_CITY', 'Enter a valid city code, name, state, coordinates and radius.');
  return db.transaction(async trx => {
    const before = await trx('service_city').where({ city_code: cityCode }).first();
    if (code && !before) throw new AuthError(404, 'CITY_NOT_FOUND', 'City not found.');
    if (!code && before) throw new AuthError(409, 'CITY_EXISTS', 'This city code already exists.');
    const id = before ? String(before.id).trim() : newUuid();
    const data = { city_code: cityCode, city_name: name, state_name: state, center_lat: lat,
      center_lng: lng, radius_km: radiusKm, is_active: active ? 1 : 0 };
    if (before) await trx('service_city').where({ city_code: cityCode }).update(data);
    else await trx('service_city').insert({ id, ...data });
    await recordAdminAudit(trx, { actorUserId: actor, entityKind: 'service_city', entityId: id,
      actionCode: before ? 'city.update' : 'city.create', before: before || null, after: data });
    return mapCity({ id, ...data });
  });
}
