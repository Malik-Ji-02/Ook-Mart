import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapNumber,
  mapOptionalString,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';
import type { IRateLimiter } from '../rateLimiter.js';
import { haversineKm } from '../shopService.js';
import type { SseHub } from '../sseHub.js';

export interface TrackingPointDto {
  lat: number;
  lng: number;
  pingUtc: string;
}

export interface LiveTrackingDto {
  latestLat: number;
  latestLng: number;
  lastPingUtc: string;
  trail: TrackingPointDto[];
}

export const ACTIVE_TRACKING_STATES = new Set(['assigned', 'picked_up']);

export class LocationTrackingService {
  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
    private readonly rateLimiter?: IRateLimiter,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  async recordDriverPing(params: {
    driverUserId: string;
    jobId: string;
    lat: number;
    lng: number;
    timestampUtc?: string;
    now?: Date;
  }): Promise<{ jobId: string; pingUtc: string; plausible: boolean; speedKmph: number | null; trail: TrackingPointDto[] }> {
    const cleanUid = assertUuid36(params.driverUserId, 'driverUserId');
    const cleanJobId = assertUuid36(params.jobId, 'jobId');
    const now = params.now ?? new Date();

    const maxPerMin = Math.max(1, Number(this.env.DRIVER_PING_RATE_MAX) || 30);
    if (this.rateLimiter) {
      const rl = await this.rateLimiter.consume(`driver_ping:${cleanUid}`, maxPerMin, 60);
      if (!rl.allowed) {
        throw new AuthError(429, 'RATE_LIMITED', 'Location ping rate limit exceeded.', rl.retryAfterSec);
      }
    }

    if (
      typeof params.lat !== 'number' ||
      typeof params.lng !== 'number' ||
      !Number.isFinite(params.lat) ||
      !Number.isFinite(params.lng) ||
      params.lat < -90 ||
      params.lat > 90 ||
      params.lng < -180 ||
      params.lng > 180
    ) {
      throw new AuthError(400, 'INVALID_COORDINATES', 'Latitude [-90,90] and longitude [-180,180] must be finite numbers.');
    }

    const pingTime = params.timestampUtc ? new Date(params.timestampUtc) : now;
    if (Number.isNaN(pingTime.getTime())) {
      throw new AuthError(400, 'INVALID_TIMESTAMP', 'Location ping timestampUtc is invalid.');
    }
    if (pingTime.getTime() > now.getTime() + 120_000) {
      throw new AuthError(400, 'FUTURE_TIMESTAMP', 'Location ping timestamp cannot be more than 2 minutes in the future.');
    }
    if (pingTime.getTime() < now.getTime() - 24 * 3600_000) {
      throw new AuthError(400, 'STALE_TIMESTAMP', 'Location ping timestamp is too old (>24 hours).');
    }

    const latRounded = Number(params.lat.toFixed(6));
    const lngRounded = Number(params.lng.toFixed(6));

    return withTransaction(this.db, async (trx) => {
      const drv = await trx('driver_profile').where({ user_id: cleanUid }).first();
      if (!drv) throw new AuthError(404, 'DRIVER_PROFILE_NOT_FOUND', 'Driver profile not found.');
      const driverId = mapString(pickCol(drv, 'id'), 'id');

      const job = await trx('delivery_job').where({ id: cleanJobId }).forUpdate().first();
      if (!job) throw new AuthError(404, 'DELIVERY_JOB_NOT_FOUND', 'Delivery job not found.');

      const assignedDriverId = mapOptionalString(pickCol(job, 'driver_id'));
      if (assignedDriverId !== driverId) {
        throw new AuthError(403, 'JOB_NOT_ASSIGNED_TO_YOU', 'Only the assigned driver can send location pings.');
      }

      const delivState = mapString(pickCol(job, 'deliv_state'), 'deliv_state');
      if (!ACTIVE_TRACKING_STATES.has(delivState)) {
        throw new AuthError(
          409,
          'NO_ACTIVE_DELIVERY_STATE',
          `Location pings are only accepted while delivery is assigned or picked_up (current: ${delivState}).`,
        );
      }

      const prevPing = await trx('driver_loc_ping')
        .where({ deliv_job_id: cleanJobId })
        .orderBy('ping_utc', 'desc')
        .first();

      let plausible = true;
      let speedKmph: number | null = null;
      if (prevPing) {
        const prevLat = mapNumber(pickCol(prevPing, 'lat_dec'), 'lat_dec');
        const prevLng = mapNumber(pickCol(prevPing, 'lng_dec'), 'lng_dec');
        const prevIso = parseDbTimestampToUtcIso(pickCol(prevPing, 'ping_utc'));
        const deltaHours = Math.max(0.00028, (pingTime.getTime() - new Date(prevIso).getTime()) / 3_600_000);
        const distKm = haversineKm({ lat: prevLat, lng: prevLng }, { lat: latRounded, lng: lngRounded });
        speedKmph = Math.round((distKm / deltaHours) * 10) / 10;
        if (speedKmph > 140) {
          plausible = false;
          await trx('audit_event').insert({
            id: newUuid(),
            actor_user_id: cleanUid,
            entity_kind: 'delivery_job',
            entity_id: cleanJobId,
            action_code: 'tracking.speed_anomaly',
            payload_json: JSON.stringify({ speedKmph, distKm, lat: latRounded, lng: lngRounded }),
            created_utc: now,
          });
        }
      }

      await trx('driver_loc_ping').insert({
        id: newUuid(),
        driver_id: driverId,
        deliv_job_id: cleanJobId,
        lat_dec: latRounded,
        lng_dec: lngRounded,
        ping_utc: pingTime,
      });

      await trx('driver_profile').where({ id: driverId }).update({
        last_lat: latRounded,
        last_lng: lngRounded,
        last_ping_utc: pingTime,
      });

      const recentRows = await trx('driver_loc_ping')
        .select('lat_dec', 'lng_dec', 'ping_utc')
        .where({ deliv_job_id: cleanJobId })
        .orderBy('ping_utc', 'desc')
        .limit(20);

      const trail: TrackingPointDto[] = recentRows
        .map((r) => ({
          lat: mapNumber(pickCol(r, 'lat_dec'), 'lat_dec'),
          lng: mapNumber(pickCol(r, 'lng_dec'), 'lng_dec'),
          pingUtc: parseDbTimestampToUtcIso(pickCol(r, 'ping_utc')),
        }))
        .reverse();

      const shopId = mapString(pickCol(job, 'shop_id'), 'shop_id');
      const billId = mapString(pickCol(job, 'bill_id'), 'bill_id');
      const bill = await trx('bill_doc').select('cust_user_id').where({ id: billId }).first();
      const custUserId = bill ? mapOptionalString(pickCol(bill, 'cust_user_id')) : null;

      this.sseHub?.emitDeliveryEvent({
        event: 'delivery:location',
        shopId,
        custUserId,
        payload: {
          jobId: cleanJobId,
          billId,
          latestLat: latRounded,
          latestLng: lngRounded,
          lastPingUtc: pingTime.toISOString(),
          trail,
        },
      });

      return {
        jobId: cleanJobId,
        pingUtc: pingTime.toISOString(),
        plausible,
        speedKmph,
        trail,
      };
    });
  }
}

export async function getActiveTrackingTrail(
  db: Knex,
  jobId: string,
  delivState: string,
): Promise<LiveTrackingDto | null> {
  if (!ACTIVE_TRACKING_STATES.has(delivState)) return null;
  const rows = await db('driver_loc_ping')
    .select('lat_dec', 'lng_dec', 'ping_utc')
    .where({ deliv_job_id: jobId })
    .orderBy('ping_utc', 'desc')
    .limit(20);
  if (rows.length === 0) return null;

  const chronological: TrackingPointDto[] = rows
    .map((r) => ({
      lat: mapNumber(pickCol(r, 'lat_dec'), 'lat_dec'),
      lng: mapNumber(pickCol(r, 'lng_dec'), 'lng_dec'),
      pingUtc: parseDbTimestampToUtcIso(pickCol(r, 'ping_utc')),
    }))
    .reverse();

  const latest = chronological[chronological.length - 1];
  return {
    latestLat: latest.lat,
    latestLng: latest.lng,
    lastPingUtc: latest.pingUtc,
    trail: chronological,
  };
}

export async function purgeOldDriverLocationPings(
  db: Knex,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ deletedCount: number; cutoffUtc: string; retentionDays: number }> {
  const retentionDays = Math.max(1, Number(env.DRIVER_PING_RETENTION_DAYS) || 30);
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000);
  const deletedCount = await db('driver_loc_ping').where('ping_utc', '<', cutoff).del();
  return {
    deletedCount,
    cutoffUtc: cutoff.toISOString(),
    retentionDays,
  };
}
