import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';
import type { SseHub } from '../sseHub.js';
import { readDispatchConfig } from './deliveryJobCreator.js';
import { verifyDeliveryPinHash } from './deliveryPin.js';
import { assertDeliveryTransition, type DeliveryState } from './deliveryStateMachine.js';

export class DeliveryLifecycleService {
  constructor(
    private readonly db: Knex,
    private readonly sseHub?: SseHub,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  async startOwnDelivery(params: { jobId: string; shopId: string; actorUserId: string; etaMins: number }) {
    const cleanJobId = assertUuid36(params.jobId, 'jobId');
    const mins = Math.min(240, Math.max(5, Math.round(params.etaMins || 25)));
    const now = new Date();
    const etaUtc = new Date(now.getTime() + mins * 60_000);

    return withTransaction(this.db, async (trx) => {
      const job = await trx('delivery_job').where({ id: cleanJobId }).forUpdate().first();
      if (!job) throw new AuthError(404, 'DELIVERY_JOB_NOT_FOUND', 'Delivery job not found.');
      if (mapString(pickCol(job, 'shop_id'), 'shop_id') !== params.shopId) {
        throw new AuthError(403, 'JOB_FORBIDDEN', 'Delivery job belongs to another shop.');
      }
      const curState = mapString(pickCol(job, 'deliv_state'), 'deliv_state') as DeliveryState;
      assertDeliveryTransition({ from: curState, to: 'picked_up', actor: 'shopkeeper', mode: 'own' });

      await trx('dispatch_offer')
        .where({ job_id: cleanJobId, offer_state: 'offered' })
        .update({ offer_state: 'expired', responded_utc: now });

      await trx('delivery_job').where({ id: cleanJobId }).update({
        deliv_mode: 'own',
        deliv_state: 'picked_up',
        eta_utc: etaUtc,
        picked_utc: now,
      });

      const billId = mapString(pickCol(job, 'bill_id'), 'bill_id');
      const bill = await trx('bill_doc').select('cust_user_id').where({ id: billId }).first();
      const custUserId = bill ? mapOptionalString(pickCol(bill, 'cust_user_id')) : null;
      this.sseHub?.emitDeliveryEvent({
        event: 'delivery:updated',
        shopId: params.shopId,
        custUserId,
        payload: { jobId: cleanJobId, billId, delivState: 'picked_up', delivMode: 'own', etaMins: mins },
      });
      return { jobId: cleanJobId, delivState: 'picked_up', delivMode: 'own', etaUtc: etaUtc.toISOString() };
    });
  }

  async driverMarkPickedUp(jobId: string, driverUserId: string) {
    const cleanJobId = assertUuid36(jobId, 'jobId');
    const cleanUid = assertUuid36(driverUserId, 'driverUserId');
    const now = new Date();

    return withTransaction(this.db, async (trx) => {
      const drv = await trx('driver_profile').where({ user_id: cleanUid }).first();
      if (!drv) throw new AuthError(404, 'DRIVER_PROFILE_NOT_FOUND', 'Driver profile not found.');
      const driverId = mapString(pickCol(drv, 'id'), 'id');

      const job = await trx('delivery_job').where({ id: cleanJobId }).forUpdate().first();
      if (!job) throw new AuthError(404, 'DELIVERY_JOB_NOT_FOUND', 'Delivery job not found.');
      if (mapOptionalString(pickCol(job, 'driver_id')) !== driverId) {
        throw new AuthError(403, 'JOB_NOT_ASSIGNED_TO_YOU', 'You are not assigned to this delivery.');
      }
      const curState = mapString(pickCol(job, 'deliv_state'), 'deliv_state') as DeliveryState;
      assertDeliveryTransition({ from: curState, to: 'picked_up', actor: 'driver', mode: 'platform' });

      await trx('delivery_job').where({ id: cleanJobId }).update({ deliv_state: 'picked_up', picked_utc: now });
      const shopId = mapString(pickCol(job, 'shop_id'), 'shop_id');
      const billId = mapString(pickCol(job, 'bill_id'), 'bill_id');
      const bill = await trx('bill_doc').select('cust_user_id').where({ id: billId }).first();
      this.sseHub?.emitDeliveryEvent({
        event: 'delivery:updated',
        shopId,
        custUserId: bill ? mapOptionalString(pickCol(bill, 'cust_user_id')) : null,
        driverUserIds: [cleanUid],
        payload: { jobId: cleanJobId, billId, delivState: 'picked_up' },
      });
      return { jobId: cleanJobId, delivState: 'picked_up' };
    });
  }

  async completeDelivery(params: {
    jobId: string;
    actorRole: 'driver' | 'shopkeeper';
    actorUserId: string;
    shopId?: string;
    pinCode?: string;
  }) {
    const cleanJobId = assertUuid36(params.jobId, 'jobId');
    const cleanUid = assertUuid36(params.actorUserId, 'actorUserId');
    const now = new Date();
    const cfg = readDispatchConfig(this.env);

    const outcome = await withTransaction(this.db, async (trx): Promise<{
      failedError?: AuthError;
      result?: { jobId: string; billId: string; delivState: 'delivered'; ledgerAmount: number };
    }> => {
      const job = await trx('delivery_job').where({ id: cleanJobId }).forUpdate().first();
      if (!job) throw new AuthError(404, 'DELIVERY_JOB_NOT_FOUND', 'Delivery job not found.');

      const jobShopId = mapString(pickCol(job, 'shop_id'), 'shop_id');
      const billId = mapString(pickCol(job, 'bill_id'), 'bill_id');
      const mode = mapString(pickCol(job, 'deliv_mode'), 'deliv_mode') as 'own' | 'platform';
      const curState = mapString(pickCol(job, 'deliv_state'), 'deliv_state') as DeliveryState;
      const assignedDrvId = mapOptionalString(pickCol(job, 'driver_id'));

      if (params.actorRole === 'shopkeeper') {
        if (jobShopId !== params.shopId) throw new AuthError(403, 'JOB_FORBIDDEN', 'Job belongs to another shop.');
        if (mode === 'platform' && !mapFlag(pickCol(job, 'code_locked') ?? 0)) {
          throw new AuthError(403, 'DRIVER_PIN_REQUIRED', 'Platform delivery must be completed by driver with customer 4-digit PIN (unless locked).');
        }
      } else {
        const drv = await trx('driver_profile').where({ user_id: cleanUid }).first();
        if (!drv || mapString(pickCol(drv, 'id'), 'id') !== assignedDrvId) {
          throw new AuthError(403, 'JOB_NOT_ASSIGNED_TO_YOU', 'You are not assigned to this delivery.');
        }
        if (mapFlag(pickCol(job, 'code_locked') ?? 0)) {
          throw new AuthError(423, 'PIN_LOCKED_SHOP_INTERVENTION', 'Delivery PIN locked after 5 failed attempts; shopkeeper must intervene.');
        }
      }

      assertDeliveryTransition({ from: curState, to: 'delivered', actor: params.actorRole, mode });

      if (params.actorRole === 'driver') {
        const expectedHash = mapOptionalString(pickCol(job, 'deliv_code_hash')) || '';
        const ok = verifyDeliveryPinHash(cleanJobId, params.pinCode || '', expectedHash, this.env);
        if (!ok) {
          const nextAttempts = mapNumber(pickCol(job, 'code_attempts') ?? 0, 'code_attempts', { isInteger: true }) + 1;
          const lockNow = nextAttempts >= 5;
          await trx('delivery_job').where({ id: cleanJobId }).update({
            code_attempts: nextAttempts,
            code_locked: lockNow ? 1 : 0,
          });
          if (lockNow) {
            return {
              failedError: new AuthError(423, 'PIN_LOCKED_SHOP_INTERVENTION', 'Too many wrong delivery PIN attempts (5/5). Shopkeeper must intervene.'),
            };
          }
          return {
            failedError: new AuthError(400, 'INVALID_DELIVERY_PIN', `Incorrect 4-digit delivery PIN (${5 - nextAttempts} attempts remaining).`),
          };
        }
      }

      await trx('delivery_job').where({ id: cleanJobId }).update({ deliv_state: 'delivered', delivered_utc: now });

      const bill = await trx('bill_doc').where({ id: billId }).forUpdate().first();
      const custUserId = bill ? mapOptionalString(pickCol(bill, 'cust_user_id')) : null;
      if (bill && mapString(pickCol(bill, 'bill_state'), 'bill_state') === 'paid') {
        await trx('bill_doc').where({ id: billId }).update({ bill_state: 'closed', closed_utc: now });
      }

      const assignedUtc = mapOptionalUtcIso(pickCol(job, 'assigned_utc'));
      const actualMin = assignedUtc ? Math.max(1, Math.round((now.getTime() - new Date(assignedUtc).getTime()) / 60_000)) : null;

      await trx('dispatch_event').insert({
        id: newUuid(),
        job_id: cleanJobId,
        driver_id: assignedDrvId,
        event_kind: 'job_delivered',
        ring_idx: Number(pickCol(job, 'ring_level') ?? 0),
        eta_est_min: null,
        actual_min: actualMin,
        meta_json: JSON.stringify({ actorRole: params.actorRole, mode }),
        created_utc: now,
      });

      let ledgerAmount = 0;
      if (mode === 'platform' && assignedDrvId) {
        const feePaise = mapMoney(pickCol(job, 'fee_paise'), 'fee_paise');
        ledgerAmount = Math.max(0, Math.round((feePaise * cfg.feeShareBps) / 10000));
        const existingLedger = await trx('driver_ledger').where({ job_id: cleanJobId }).first();
        if (!existingLedger) {
          await trx('driver_ledger').insert({
            id: newUuid(),
            job_id: cleanJobId,
            driver_id: assignedDrvId,
            shop_id: jobShopId,
            amount_paise: ledgerAmount,
            ledger_state: 'owed',
            settled_utc: null,
            settled_by: null,
            note: 'Platform delivery payout (settled offline)',
            created_utc: now,
          });
        }
      }

      this.sseHub?.emitDeliveryEvent({
        event: 'delivery:updated',
        shopId: jobShopId,
        custUserId,
        payload: { jobId: cleanJobId, billId, delivState: 'delivered', ledgerAmount },
      });
      return { result: { jobId: cleanJobId, billId, delivState: 'delivered', ledgerAmount } };
    });
    if (outcome.failedError) {
      throw outcome.failedError;
    }
    return outcome.result!;
  }

  async cancelJob(params: {
    jobId: string;
    shopId: string;
    actorUserId: string;
    reason: string;
    refundNote: string;
  }) {
    const cleanJobId = assertUuid36(params.jobId, 'jobId');
    const reason = params.reason.trim();
    const refundNote = params.refundNote.trim();
    if (reason.length < 3 || refundNote.length < 3) {
      throw new AuthError(400, 'REFUND_NOTE_REQUIRED', 'Both cancel reason and manual refund note are required.');
    }
    const now = new Date();
    return withTransaction(this.db, async (trx) => {
      const job = await trx('delivery_job').where({ id: cleanJobId }).forUpdate().first();
      if (!job) throw new AuthError(404, 'DELIVERY_JOB_NOT_FOUND', 'Delivery job not found.');
      if (mapString(pickCol(job, 'shop_id'), 'shop_id') !== params.shopId) {
        throw new AuthError(403, 'JOB_FORBIDDEN', 'Job belongs to another shop.');
      }
      const curState = mapString(pickCol(job, 'deliv_state'), 'deliv_state') as DeliveryState;
      const mode = mapString(pickCol(job, 'deliv_mode'), 'deliv_mode') as 'own' | 'platform';
      assertDeliveryTransition({ from: curState, to: 'cancelled', actor: 'shopkeeper', mode });

      await trx('dispatch_offer')
        .where({ job_id: cleanJobId, offer_state: 'offered' })
        .update({ offer_state: 'expired', responded_utc: now });
      await trx('delivery_job').where({ id: cleanJobId }).update({
        deliv_state: 'cancelled',
        cancel_reason: reason.slice(0, 240),
        refund_note: refundNote.slice(0, 240),
      });
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: params.actorUserId,
        entity_kind: 'delivery_job',
        entity_id: cleanJobId,
        action_code: 'delivery.cancelled_manual_refund',
        payload_json: JSON.stringify({ reason, refundNote }),
        created_utc: now,
      });
      const billId = mapString(pickCol(job, 'bill_id'), 'bill_id');
      const bill = await trx('bill_doc').select('cust_user_id').where({ id: billId }).first();
      this.sseHub?.emitDeliveryEvent({
        event: 'delivery:updated',
        shopId: params.shopId,
        custUserId: bill ? mapOptionalString(pickCol(bill, 'cust_user_id')) : null,
        payload: { jobId: cleanJobId, billId, delivState: 'cancelled', refundNote },
      });
      return { jobId: cleanJobId, delivState: 'cancelled', refundNote };
    });
  }

  async settleLedgerRow(shopId: string, ledgerId: string, actorUserId: string, note?: string) {
    const cleanId = assertUuid36(ledgerId, 'ledgerId');
    return withTransaction(this.db, async (trx) => {
      const row = await trx('driver_ledger').where({ id: cleanId }).forUpdate().first();
      if (!row) throw new AuthError(404, 'LEDGER_NOT_FOUND', 'Driver ledger entry not found.');
      if (mapString(pickCol(row, 'shop_id'), 'shop_id') !== shopId) {
        throw new AuthError(403, 'LEDGER_FORBIDDEN', 'Ledger entry belongs to another shop.');
      }
      const now = new Date();
      await trx('driver_ledger').where({ id: cleanId }).update({
        ledger_state: 'settled',
        settled_utc: now,
        settled_by: actorUserId,
        note: note?.trim()?.slice(0, 240) || 'Settled manually by shopkeeper',
      });
      return { id: cleanId, ledgerState: 'settled', settledUtc: now.toISOString() };
    });
  }
}
