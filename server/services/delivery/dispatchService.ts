import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  pickCol,
} from '../../db/rowMapper.js';
import { evaluateDriverEligibility } from '../onboarding/driverStatusService.js';
import { AuthError } from '../otpService.js';
import { haversineKm } from '../shopService.js';
import type { SseHub } from '../sseHub.js';
import { readDispatchConfig } from './deliveryJobCreator.js';
import { assertDeliveryTransition, type DeliveryState } from './deliveryStateMachine.js';
import { RuleBasedEtaEstimator, type IEtaEstimator } from './etaEstimator.js';

export class DispatchService {
  private readonly etaEstimator: IEtaEstimator;

  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
    private readonly env: NodeJS.ProcessEnv = process.env,
    etaOverride?: IEtaEstimator,
  ) {
    this.etaEstimator = etaOverride ?? new RuleBasedEtaEstimator(db, env);
  }

  async broadcastToRing(params: {
    jobId: string;
    shopId: string;
    actorRole: 'shopkeeper' | 'system';
    ringIdx?: number;
    now?: Date;
  }) {
    const cleanJobId = assertUuid36(params.jobId, 'jobId');
    const now = params.now ?? new Date();
    const cfg = readDispatchConfig(this.env);
    const reqRingIdx = params.ringIdx ?? 0;

    if (reqRingIdx >= cfg.ringsKm.length) {
      return { offersCreated: 0, ringIdx: reqRingIdx, ringRadiusKm: cfg.ringsKm[cfg.ringsKm.length - 1], candidatesCount: 0 };
    }
    const radiusKm = cfg.ringsKm[reqRingIdx];

    return withTransaction(this.db, async (trx) => {
      const job = await trx('delivery_job').where({ id: cleanJobId }).forUpdate().first();
      if (!job) throw new AuthError(404, 'DELIVERY_JOB_NOT_FOUND', 'Delivery job not found.');

      const billId = mapString(pickCol(job, 'bill_id'), 'bill_id');
      const jobShopId = mapString(pickCol(job, 'shop_id'), 'shop_id');
      if (jobShopId !== params.shopId) throw new AuthError(403, 'JOB_FORBIDDEN', 'Delivery job belongs to another shop.');

      const shop = await trx('shop_store').where({ id: jobShopId }).first();
      if (shop && mapFlag(pickCol(shop, 'own_deliv_only'))) {
        throw new AuthError(409, 'OWN_DELIVERY_ONLY', 'This shop is configured for own delivery only.');
      }

      const curState = mapString(pickCol(job, 'deliv_state'), 'deliv_state') as DeliveryState;
      assertDeliveryTransition({ from: curState, to: 'broadcasting', actor: params.actorRole, mode: 'platform' });

      const shopLat = mapNumber(pickCol(shop!, 'lat_dec'), 'lat_dec');
      const shopLng = mapNumber(pickCol(shop!, 'lng_dec'), 'lng_dec');
      const degDelta = radiusKm / 111;

      const candidateRows = await trx('driver_profile')
        .where({ is_approved: 1, is_online: 1, is_susp: 0 })
        .whereNotNull('last_lat')
        .whereNotNull('last_lng')
        .andWhere('last_lat', '>=', shopLat - degDelta)
        .andWhere('last_lat', '<=', shopLat + degDelta)
        .andWhere('last_lng', '>=', shopLng - degDelta)
        .andWhere('last_lng', '<=', shopLng + degDelta);

      const priorOffers = await trx('dispatch_offer').select('driver_id').where({ job_id: cleanJobId });
      const alreadyOffered = new Set(priorOffers.map((o) => mapString(pickCol(o, 'driver_id'), 'driver_id')));

      const staleCutoffMs = now.getTime() - cfg.pingStaleMin * 60_000;
      const eligibleRanked: Array<{ driverId: string; userId: string; vehKind: string; distKm: number }> = [];

      for (const drv of candidateRows) {
        const driverId = mapString(pickCol(drv, 'id'), 'id');
        if (alreadyOffered.has(driverId)) continue;

        const lastPingIso = mapOptionalUtcIso(pickCol(drv, 'last_ping_utc'));
        if (!lastPingIso || new Date(lastPingIso).getTime() < staleCutoffMs) continue;

        const docRows = await trx('driver_doc').where({ driver_id: driverId });
        const eligibility = evaluateDriverEligibility(drv, docRows, now);
        if (!eligibility.eligible) continue;

        const activeRow = await trx('delivery_job')
          .where({ driver_id: driverId })
          .whereIn('deliv_state', ['assigned', 'picked_up'])
          .count({ cnt: '*' })
          .first();
        if (Number(pickCol(activeRow as Record<string, unknown>, 'cnt') ?? 0) >= cfg.maxActiveJobs) continue;

        const dLat = mapNumber(pickCol(drv, 'last_lat'), 'last_lat');
        const dLng = mapNumber(pickCol(drv, 'last_lng'), 'last_lng');
        const distKm = haversineKm({ lat: shopLat, lng: shopLng }, { lat: dLat, lng: dLng });
        if (distKm <= radiusKm) {
          eligibleRanked.push({
            driverId,
            userId: mapString(pickCol(drv, 'user_id'), 'user_id'),
            vehKind: mapString(pickCol(drv, 'veh_kind'), 'veh_kind'),
            distKm,
          });
        }
      }

      eligibleRanked.sort((a, b) => a.distKm - b.distKm);
      const selected = eligibleRanked.slice(0, cfg.topNPerRing);
      const offerExpiresUtc = new Date(now.getTime() + cfg.offerTtlSec * 1000);

      for (const cand of selected) {
        await trx('dispatch_offer').insert({
          id: newUuid(),
          job_id: cleanJobId,
          driver_id: cand.driverId,
          offer_state: 'offered',
          ring_idx: reqRingIdx,
          dist_meters: Math.round(cand.distKm * 1000),
          offered_utc: now,
          expires_utc: offerExpiresUtc,
          responded_utc: null,
        });
        await trx('dispatch_event').insert({
          id: newUuid(),
          job_id: cleanJobId,
          driver_id: cand.driverId,
          event_kind: 'offer_sent',
          ring_idx: reqRingIdx,
          eta_est_min: (await this.etaEstimator.estimate({ distanceKm: cand.distKm, vehKind: cand.vehKind })).maxMins,
          actual_min: null,
          meta_json: JSON.stringify({ distKm: cand.distKm, radiusKm }),
          created_utc: now,
        });
      }

      await trx('delivery_job').where({ id: cleanJobId }).update({
        deliv_mode: 'platform',
        deliv_state: 'broadcasting',
        ring_level: reqRingIdx,
        ring_exp_utc: offerExpiresUtc,
      });

      const bill = await trx('bill_doc').select('cust_user_id').where({ id: billId }).first();
      const custUserId = bill ? mapOptionalString(pickCol(bill, 'cust_user_id')) : null;
      this.sseHub?.emitDeliveryEvent({
        event: 'delivery:offer',
        shopId: jobShopId,
        custUserId,
        driverUserIds: selected.map((c) => c.userId),
        payload: {
          jobId: cleanJobId,
          billId,
          ringIdx: reqRingIdx,
          radiusKm,
          offersSent: selected.length,
          expiresUtc: offerExpiresUtc.toISOString(),
        },
      });

      return { offersCreated: selected.length, ringIdx: reqRingIdx, ringRadiusKm: radiusKm, candidatesCount: eligibleRanked.length };
    });
  }

  async acceptOffer(jobId: string, driverUserId: string, now: Date = new Date()) {
    const cleanJobId = assertUuid36(jobId, 'jobId');
    const cleanUid = assertUuid36(driverUserId, 'driverUserId');
    const cfg = readDispatchConfig(this.env);

    return withTransaction(this.db, async (trx) => {
      const drv = await trx('driver_profile').where({ user_id: cleanUid }).first();
      if (!drv) throw new AuthError(404, 'DRIVER_PROFILE_NOT_FOUND', 'Driver profile not found.');
      const driverId = mapString(pickCol(drv, 'id'), 'id');

      const docs = await trx('driver_doc').where({ driver_id: driverId });
      const eligibility = evaluateDriverEligibility(drv, docs, now);
      if (!eligibility.eligible || !mapFlag(pickCol(drv, 'is_online'))) {
        throw new AuthError(403, 'DRIVER_NOT_ELIGIBLE', `Driver is offline or ineligible (${eligibility.blockers.join(', ') || 'offline'}).`);
      }

      const activeRow = await trx('delivery_job')
        .where({ driver_id: driverId })
        .whereIn('deliv_state', ['assigned', 'picked_up'])
        .count({ cnt: '*' })
        .first();
      if (Number(pickCol(activeRow as Record<string, unknown>, 'cnt') ?? 0) >= cfg.maxActiveJobs) {
        throw new AuthError(409, 'DRIVER_MAX_ACTIVE_JOBS', 'Complete current delivery before accepting another.');
      }

      const offer = await trx('dispatch_offer').where({ job_id: cleanJobId, driver_id: driverId }).first();
      if (!offer || mapString(pickCol(offer, 'offer_state'), 'offer_state') !== 'offered') {
        throw new AuthError(409, 'OFFER_UNAVAILABLE', 'Dispatch offer is expired or unavailable.');
      }

      const claimed = await trx('delivery_job')
        .where({ id: cleanJobId, deliv_state: 'broadcasting' })
        .whereNull('driver_id')
        .update({
          driver_id: driverId,
          deliv_state: 'assigned',
          assigned_utc: now,
        });

      if (claimed !== 1) {
        await trx('dispatch_offer')
          .where({ id: mapString(pickCol(offer, 'id'), 'id'), offer_state: 'offered' })
          .update({ offer_state: 'expired', responded_utc: now });
        throw new AuthError(409, 'OFFER_ALREADY_CLAIMED', 'Job was already accepted by another driver.');
      }

      const job = await trx('delivery_job').where({ id: cleanJobId }).first();
      const jobShopId = mapString(pickCol(job!, 'shop_id'), 'shop_id');
      const billId = mapString(pickCol(job!, 'bill_id'), 'bill_id');
      const distKm = Number(pickCol(offer, 'dist_meters') ?? 0) / 1000;
      const eta = await this.etaEstimator.estimate({
        distanceKm: distKm + 2,
        vehKind: mapString(pickCol(drv, 'veh_kind'), 'veh_kind'),
        atUtc: now,
      });
      const etaUtc = new Date(now.getTime() + eta.maxMins * 60_000);
      await trx('delivery_job').where({ id: cleanJobId }).update({ eta_utc: etaUtc });

      await trx('dispatch_offer').where({ id: mapString(pickCol(offer, 'id'), 'id') }).update({ offer_state: 'accepted', responded_utc: now });
      await trx('dispatch_offer').where({ job_id: cleanJobId, offer_state: 'offered' }).update({ offer_state: 'expired', responded_utc: now });

      await trx('dispatch_event').insert({
        id: newUuid(),
        job_id: cleanJobId,
        driver_id: driverId,
        event_kind: 'offer_accepted',
        ring_idx: Number(pickCol(offer, 'ring_idx') ?? 0),
        eta_est_min: eta.maxMins,
        actual_min: null,
        meta_json: JSON.stringify({ etaRange: eta.label, source: eta.source }),
        created_utc: now,
      });

      const bill = await trx('bill_doc').select('cust_user_id').where({ id: billId }).first();
      const custUserId = bill ? mapOptionalString(pickCol(bill, 'cust_user_id')) : null;
      this.sseHub?.emitDeliveryEvent({
        event: 'delivery:updated',
        shopId: jobShopId,
        custUserId,
        driverUserIds: [cleanUid],
        payload: { jobId: cleanJobId, billId, delivState: 'assigned', etaLabel: eta.label },
      });

      return { jobId: cleanJobId, billId, delivState: 'assigned', eta };
    });
  }

  async declineOffer(jobId: string, driverUserId: string, now: Date = new Date()) {
    const cleanJobId = assertUuid36(jobId, 'jobId');
    const cleanUid = assertUuid36(driverUserId, 'driverUserId');
    const drv = await this.db('driver_profile').where({ user_id: cleanUid }).first();
    if (!drv) throw new AuthError(404, 'DRIVER_PROFILE_NOT_FOUND', 'Driver profile not found.');
    const driverId = mapString(pickCol(drv, 'id'), 'id');

    const affected = await this.db('dispatch_offer')
      .where({ job_id: cleanJobId, driver_id: driverId, offer_state: 'offered' })
      .update({ offer_state: 'declined', responded_utc: now });
    if (affected > 0) {
      await this.db('dispatch_event').insert({
        id: newUuid(),
        job_id: cleanJobId,
        driver_id: driverId,
        event_kind: 'offer_declined',
        ring_idx: 0,
        eta_est_min: null,
        actual_min: null,
        meta_json: null,
        created_utc: now,
      });
    }
    return { declined: affected > 0 };
  }
}
