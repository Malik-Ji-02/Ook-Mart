import type { Knex } from 'knex';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapString,
  newUuid,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';
import type { SseHub } from '../sseHub.js';
import { encryptDeliveryPin, generateDeliveryPin, hashDeliveryPin } from './deliveryPin.js';

export function readDispatchConfig(env: NodeJS.ProcessEnv = process.env) {
  const rawRings = (env.DISPATCH_RINGS_KM || '2,4,8')
    .split(',')
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  return {
    ringsKm: rawRings.length > 0 ? rawRings : [2, 4, 8],
    topNPerRing: Math.max(1, Number(env.DISPATCH_RING_TOP_N) || 5),
    offerTtlSec: Math.max(10, Number(env.DISPATCH_OFFER_TTL_SEC) || 120),
    pingStaleMin: Math.max(1, Number(env.DRIVER_PING_STALE_MIN) || 60),
    maxActiveJobs: Math.max(1, Number(env.DRIVER_MAX_ACTIVE_JOBS) || 1),
    feeShareBps: Math.min(10000, Math.max(0, Number(env.DRIVER_FEE_SHARE_BPS ?? 10000))),
  };
}

/**
 * Creates a `delivery_job` inside the caller's paid-bill transaction (idempotent on `bill_id`).
 */
export async function createDeliveryJobForPaidBill(
  trx: Knex.Transaction,
  params: {
    billId: string;
    shopId: string;
    custUserId?: string | null;
    feePaise: number;
    dropAddr?: string | null;
    dropLat?: number | null;
    dropLng?: number | null;
  },
  options: { env?: NodeJS.ProcessEnv; sseHub?: SseHub; now?: Date } = {},
): Promise<string> {
  const billId = assertUuid36(params.billId, 'billId');
  const shopId = assertUuid36(params.shopId, 'shopId');
  const now = options.now ?? new Date();
  const env = options.env ?? process.env;

  const existing = await trx('delivery_job').where({ bill_id: billId }).first();
  if (existing) {
    return mapString(pickCol(existing, 'id'), 'id');
  }

  const shop = await trx('shop_store').where({ id: shopId }).first();
  if (!shop) throw new AuthError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
  const ownOnly = mapFlag(pickCol(shop, 'own_deliv_only'));
  const shopLat = mapNumber(pickCol(shop, 'lat_dec'), 'lat_dec');
  const shopLng = mapNumber(pickCol(shop, 'lng_dec'), 'lng_dec');
  const shopAddr = mapOptionalString(pickCol(shop, 'addr_line')) || 'Pickup from shop counter';

  const jobId = newUuid();
  const pin = generateDeliveryPin();
  const maxDueUtc = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const mode = ownOnly ? 'own' : 'platform';

  await trx('delivery_job').insert({
    id: jobId,
    bill_id: billId,
    shop_id: shopId,
    driver_id: null,
    deliv_mode: mode,
    deliv_state: 'requested',
    fee_paise: params.feePaise,
    eta_utc: null,
    max_due_utc: maxDueUtc,
    drop_lat: params.dropLat ?? shopLat,
    drop_lng: params.dropLng ?? shopLng,
    drop_addr: (params.dropAddr || shopAddr).slice(0, 240),
    deliv_code_hash: hashDeliveryPin(jobId, pin, env),
    deliv_code_enc: encryptDeliveryPin(pin, env),
    code_attempts: 0,
    code_locked: 0,
    ring_level: 0,
    ring_exp_utc: null,
  });

  await trx('dispatch_event').insert({
    id: newUuid(),
    job_id: jobId,
    driver_id: null,
    event_kind: 'job_created',
    ring_idx: 0,
    eta_est_min: null,
    actual_min: null,
    meta_json: JSON.stringify({ mode, feePaise: params.feePaise }),
    created_utc: now,
  });

  options.sseHub?.emitDeliveryEvent({
    event: 'delivery:updated',
    shopId,
    custUserId: params.custUserId,
    payload: { jobId, billId, delivState: 'requested', delivMode: mode },
  });
  return jobId;
}
