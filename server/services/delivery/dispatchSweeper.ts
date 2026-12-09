import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import { mapOptionalUtcIso, mapString, newUuid, pickCol } from '../../db/rowMapper.js';
import type { SseHub } from '../sseHub.js';
import { readDispatchConfig } from './deliveryJobCreator.js';
import type { DispatchService } from './dispatchService.js';
import { purgeOldDriverLocationPings } from './locationTrackingService.js';

export async function sweepDispatchRingsAndFailures(
  db: Knex,
  dispatch: DispatchService,
  sseHub?: SseHub,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ widened: number; failed: number }> {
  const cfg = readDispatchConfig(env);
  const broadcasting = await db('delivery_job').where({ deliv_state: 'broadcasting' });
  let widened = 0;
  let failed = 0;

  for (const job of broadcasting) {
    const jobId = mapString(pickCol(job, 'id'), 'id');
    const shopId = mapString(pickCol(job, 'shop_id'), 'shop_id');
    const billId = mapString(pickCol(job, 'bill_id'), 'bill_id');
    const maxDueIso = mapOptionalUtcIso(pickCol(job, 'max_due_utc'));

    if (maxDueIso && now.getTime() >= new Date(maxDueIso).getTime()) {
      await withTransaction(db, async (trx) => {
        const updated = await trx('delivery_job')
          .where({ id: jobId, deliv_state: 'broadcasting' })
          .update({ deliv_state: 'failed', cancel_reason: '24-hour dispatch timeout expired' });
        if (updated === 1) {
          failed += 1;
          await trx('dispatch_offer')
            .where({ job_id: jobId, offer_state: 'offered' })
            .update({ offer_state: 'expired', responded_utc: now });
          await trx('dispatch_event').insert({
            id: newUuid(),
            job_id: jobId,
            driver_id: null,
            event_kind: 'job_failed_timeout',
            ring_idx: Number(pickCol(job, 'ring_level') ?? 0),
            eta_est_min: null,
            actual_min: null,
            meta_json: null,
            created_utc: now,
          });
        }
      });
      sseHub?.emitDeliveryEvent({ event: 'delivery:failed', shopId, payload: { jobId, billId, reason: 'max_due_expired' } });
      continue;
    }

    const ringExpIso = mapOptionalUtcIso(pickCol(job, 'ring_exp_utc'));
    const curRing = Number(pickCol(job, 'ring_level') ?? 0);
    if (ringExpIso && now.getTime() >= new Date(ringExpIso).getTime() && curRing + 1 < cfg.ringsKm.length) {
      await db('dispatch_offer')
        .where({ job_id: jobId, offer_state: 'offered' })
        .update({ offer_state: 'expired', responded_utc: now });
      await dispatch.broadcastToRing({ jobId, shopId, actorRole: 'system', ringIdx: curRing + 1, now });
      widened += 1;
    }
  }

  return { widened, failed };
}

export function startDispatchSweeper(db: Knex, dispatch: DispatchService, sseHub?: SseHub, intervalMs = 30_000, env: NodeJS.ProcessEnv = process.env) {
  let tick = 0;
  const timer = setInterval(() => {
    tick += 1;
    sweepDispatchRingsAndFailures(db, dispatch, sseHub, new Date(), env).catch((err) => {
      console.error('[dispatch-sweeper] error:', err instanceof Error ? err.message : err);
    });
    if (tick % 20 === 0) {
      purgeOldDriverLocationPings(db, new Date(), env).catch((err) => {
        console.error('[ping-purge] error:', err instanceof Error ? err.message : err);
      });
    }
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}
