import type { Knex } from 'knex';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import { evaluateDriverEligibility } from '../onboarding/driverStatusService.js';
import { AuthError } from '../otpService.js';
import { decryptDeliveryPin } from './deliveryPin.js';
import { readDispatchConfig } from './deliveryJobCreator.js';
import { RuleBasedEtaEstimator } from './etaEstimator.js';
import { getActiveTrackingTrail } from './locationTrackingService.js';

export class DeliveryQueryService {
  private readonly etaEstimator: RuleBasedEtaEstimator;

  constructor(
    private readonly db: Knex,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {
    this.etaEstimator = new RuleBasedEtaEstimator(db, env);
  }

  async getDriverFeed(driverUserId: string) {
    const cleanUid = assertUuid36(driverUserId, 'driverUserId');
    const drv = await this.db('driver_profile as d')
      .join('app_user as u', 'd.user_id', 'u.id')
      .select('d.*', 'u.full_name', 'u.phone_e164')
      .where('d.user_id', cleanUid)
      .first();
    if (!drv) throw new AuthError(404, 'DRIVER_PROFILE_NOT_FOUND', 'Driver profile not found.');

    const driverId = mapString(pickCol(drv, 'id'), 'id');
    const docs = await this.db('driver_doc').where({ driver_id: driverId });
    const gating = evaluateDriverEligibility(drv, docs);
    const cfg = readDispatchConfig(this.env);

    const offers = await this.db('dispatch_offer as o')
      .join('delivery_job as j', 'o.job_id', 'j.id')
      .join('shop_store as s', 'j.shop_id', 's.id')
      .join('bill_doc as b', 'j.bill_id', 'b.id')
      .select(
        'o.id as offer_id', 'o.ring_idx', 'o.dist_meters', 'o.expires_utc',
        'j.*', 's.store_name', 's.addr_line as shop_addr',
        's.lat_dec as shop_lat', 's.lng_dec as shop_lng', 'b.bill_no', 'b.total_paise',
      )
      .where({ 'o.driver_id': driverId, 'o.offer_state': 'offered', 'j.deliv_state': 'broadcasting' })
      .orderBy('o.offered_utc', 'desc');

    const activeJobs = await this.db('delivery_job as j')
      .join('shop_store as s', 'j.shop_id', 's.id')
      .join('bill_doc as b', 'j.bill_id', 'b.id')
      .select(
        'j.*', 's.store_name', 's.addr_line as shop_addr',
        's.lat_dec as shop_lat', 's.lng_dec as shop_lng',
        'b.bill_no', 'b.total_paise', 'b.cust_phone',
      )
      .where('j.driver_id', driverId)
      .whereIn('j.deliv_state', ['assigned', 'picked_up', 'delivered'])
      .orderBy('j.assigned_utc', 'desc')
      .limit(20);

    const ledgerRows = await this.db('driver_ledger as l')
      .join('shop_store as s', 'l.shop_id', 's.id')
      .select('l.*', 's.store_name')
      .where('l.driver_id', driverId)
      .orderBy('l.created_utc', 'desc')
      .limit(50);

    const owedPaise = ledgerRows
      .filter((r) => mapString(pickCol(r, 'ledger_state'), 'ledger_state') === 'owed')
      .reduce((a, r) => a + mapMoney(pickCol(r, 'amount_paise'), 'amount_paise'), 0);
    const settledPaise = ledgerRows
      .filter((r) => mapString(pickCol(r, 'ledger_state'), 'ledger_state') === 'settled')
      .reduce((a, r) => a + mapMoney(pickCol(r, 'amount_paise'), 'amount_paise'), 0);

    return {
      profile: {
        id: driverId,
        fullName: mapString(pickCol(drv, 'full_name'), 'full_name'),
        vehKind: mapString(pickCol(drv, 'veh_kind'), 'veh_kind'),
        vehRegNo: mapOptionalString(pickCol(drv, 'veh_reg_no')),
        upiVpa: mapOptionalString(pickCol(drv, 'upi_vpa')),
        bankIfsc: mapOptionalString(pickCol(drv, 'bank_ifsc')),
        bankAcctMask: mapOptionalString(pickCol(drv, 'bank_acct_mask')),
        isOnline: mapFlag(pickCol(drv, 'is_online')),
        isApproved: mapFlag(pickCol(drv, 'is_approved')),
        isSusp: mapFlag(pickCol(drv, 'is_susp') ?? 0),
        ...gating,
      },
      offers: offers.map((r) => ({
        jobId: mapString(pickCol(r, 'id'), 'id'),
        billNo: mapOptionalString(pickCol(r, 'bill_no')),
        storeName: mapString(pickCol(r, 'store_name'), 'store_name'),
        shopAddr: mapOptionalString(pickCol(r, 'shop_addr')) || '',
        dropAddr: mapString(pickCol(r, 'drop_addr'), 'drop_addr'),
        distKm: Math.round((Number(pickCol(r, 'dist_meters') ?? 0) / 1000) * 10) / 10,
        payoutPaise: Math.max(0, Math.round((mapMoney(pickCol(r, 'fee_paise'), 'fee_paise') * cfg.feeShareBps) / 10000)),
        expiresUtc: parseDbTimestampToUtcIso(pickCol(r, 'expires_utc')),
      })),
      activeJobs: activeJobs.map((j) => ({
        id: mapString(pickCol(j, 'id'), 'id'),
        billId: mapString(pickCol(j, 'bill_id'), 'bill_id'),
        billNo: mapOptionalString(pickCol(j, 'bill_no')),
        delivState: mapString(pickCol(j, 'deliv_state'), 'deliv_state'),
        storeName: mapString(pickCol(j, 'store_name'), 'store_name'),
        shopAddr: mapOptionalString(pickCol(j, 'shop_addr')) || '',
        shopLat: mapNumber(pickCol(j, 'shop_lat'), 'shop_lat'),
        shopLng: mapNumber(pickCol(j, 'shop_lng'), 'shop_lng'),
        dropAddr: mapString(pickCol(j, 'drop_addr'), 'drop_addr'),
        dropLat: mapNumber(pickCol(j, 'drop_lat'), 'drop_lat'),
        dropLng: mapNumber(pickCol(j, 'drop_lng'), 'drop_lng'),
        feePaise: mapMoney(pickCol(j, 'fee_paise'), 'fee_paise'),
        totalPaise: mapMoney(pickCol(j, 'total_paise'), 'total_paise'),
        codeLocked: mapFlag(pickCol(j, 'code_locked') ?? 0),
        etaUtc: mapOptionalUtcIso(pickCol(j, 'eta_utc')),
      })),
      ledger: {
        owedPaise,
        settledPaise,
        totalEarnedPaise: owedPaise + settledPaise,
        rows: ledgerRows.map((l) => ({
          id: mapString(pickCol(l, 'id'), 'id'),
          jobId: mapString(pickCol(l, 'job_id'), 'job_id'),
          storeName: mapString(pickCol(l, 'store_name'), 'store_name'),
          amountPaise: mapMoney(pickCol(l, 'amount_paise'), 'amount_paise'),
          ledgerState: mapString(pickCol(l, 'ledger_state'), 'ledger_state'),
          settledUtc: mapOptionalUtcIso(pickCol(l, 'settled_utc')),
          createdUtc: parseDbTimestampToUtcIso(pickCol(l, 'created_utc')),
          note: mapOptionalString(pickCol(l, 'note')),
        })),
      },
    };
  }

  async getShopDeliveriesAndLedger(shopId: string) {
    const jobs = await this.db('delivery_job as j')
      .join('bill_doc as b', 'j.bill_id', 'b.id')
      .leftJoin('driver_profile as d', 'j.driver_id', 'd.id')
      .leftJoin('app_user as u', 'd.user_id', 'u.id')
      .select('j.*', 'b.bill_no', 'b.total_paise', 'u.full_name as driver_name', 'd.veh_reg_no')
      .where('j.shop_id', shopId)
      .orderBy('j.max_due_utc', 'desc');

    const ledgerRows = await this.db('driver_ledger as l')
      .join('driver_profile as d', 'l.driver_id', 'd.id')
      .join('app_user as u', 'd.user_id', 'u.id')
      .select('l.*', 'u.full_name as driver_name', 'd.veh_reg_no')
      .where('l.shop_id', shopId)
      .orderBy('l.created_utc', 'desc');

    return {
      jobs: await Promise.all(jobs.map(async (j) => {
        const id = mapString(pickCol(j, 'id'), 'id');
        const delivState = mapString(pickCol(j, 'deliv_state'), 'deliv_state');
        const liveLocation = await getActiveTrackingTrail(this.db, id, delivState);
        return {
          id,
          billId: mapString(pickCol(j, 'bill_id'), 'bill_id'),
          billNo: mapOptionalString(pickCol(j, 'bill_no')),
          totalPaise: mapMoney(pickCol(j, 'total_paise'), 'total_paise'),
          delivMode: mapString(pickCol(j, 'deliv_mode'), 'deliv_mode'),
          delivState,
          feePaise: mapMoney(pickCol(j, 'fee_paise'), 'fee_paise'),
          dropAddr: mapString(pickCol(j, 'drop_addr'), 'drop_addr'),
          dropLat: mapNumber(pickCol(j, 'drop_lat'), 'drop_lat'),
          dropLng: mapNumber(pickCol(j, 'drop_lng'), 'drop_lng'),
          driverName: mapOptionalString(pickCol(j, 'driver_name')),
          driverVehReg: mapOptionalString(pickCol(j, 'veh_reg_no')),
          codeLocked: mapFlag(pickCol(j, 'code_locked') ?? 0),
          etaUtc: mapOptionalUtcIso(pickCol(j, 'eta_utc')),
          maxDueUtc: mapOptionalUtcIso(pickCol(j, 'max_due_utc')),
          liveLocation,
        };
      })),
      ledger: ledgerRows.map((l) => ({
        id: mapString(pickCol(l, 'id'), 'id'),
        jobId: mapString(pickCol(l, 'job_id'), 'job_id'),
        driverName: mapString(pickCol(l, 'driver_name'), 'driver_name'),
        vehRegNo: mapOptionalString(pickCol(l, 'veh_reg_no')),
        amountPaise: mapMoney(pickCol(l, 'amount_paise'), 'amount_paise'),
        ledgerState: mapString(pickCol(l, 'ledger_state'), 'ledger_state'),
        settledUtc: mapOptionalUtcIso(pickCol(l, 'settled_utc')),
        note: mapOptionalString(pickCol(l, 'note')),
      })),
    };
  }

  async getCustomerDeliveryForBill(billId: string, custUserId: string) {
    const cleanBillId = assertUuid36(billId, 'billId');
    const bill = await this.db('bill_doc').where({ id: cleanBillId }).first();
    if (!bill || mapOptionalString(pickCol(bill, 'cust_user_id')) !== custUserId) {
      throw new AuthError(404, 'BILL_NOT_FOUND', 'Order not found.');
    }
    const job = await this.db('delivery_job as j')
      .join('shop_store as s', 'j.shop_id', 's.id')
      .leftJoin('driver_profile as d', 'j.driver_id', 'd.id')
      .leftJoin('app_user as u', 'd.user_id', 'u.id')
      .select(
        'j.*',
        's.store_name',
        's.lat_dec as shop_lat',
        's.lng_dec as shop_lng',
        'u.full_name as driver_name',
        'd.veh_kind',
        'd.veh_reg_no',
      )
      .where('j.bill_id', cleanBillId)
      .first();
    if (!job) return null;

    const jobId = mapString(pickCol(job, 'id'), 'id');
    const delivState = mapString(pickCol(job, 'deliv_state'), 'deliv_state');
    const delivMode = mapString(pickCol(job, 'deliv_mode'), 'deliv_mode');
    const etaLabel =
      delivState === 'requested' || delivState === 'broadcasting'
        ? 'Within 1 day'
        : (await this.etaEstimator.estimate({ distanceKm: 2.5, vehKind: mapOptionalString(pickCol(job, 'veh_kind')) })).label;

    const showPin = delivMode === 'platform' && (delivState === 'assigned' || delivState === 'picked_up');
    const liveLocation = await getActiveTrackingTrail(this.db, jobId, delivState);
    return {
      jobId,
      billId: cleanBillId,
      delivMode,
      delivState,
      etaLabel,
      etaUtc: mapOptionalUtcIso(pickCol(job, 'eta_utc')),
      shopName: mapString(pickCol(job, 'store_name'), 'store_name'),
      shopLat: mapNumber(pickCol(job, 'shop_lat'), 'shop_lat'),
      shopLng: mapNumber(pickCol(job, 'shop_lng'), 'shop_lng'),
      dropLat: mapNumber(pickCol(job, 'drop_lat'), 'drop_lat'),
      dropLng: mapNumber(pickCol(job, 'drop_lng'), 'drop_lng'),
      driverName: mapOptionalString(pickCol(job, 'driver_name')),
      vehKind: mapOptionalString(pickCol(job, 'veh_kind')),
      vehRegNo: mapOptionalString(pickCol(job, 'veh_reg_no')),
      deliveryPin: showPin ? decryptDeliveryPin(mapOptionalString(pickCol(job, 'deliv_code_enc')), this.env) : null,
      codeLocked: mapFlag(pickCol(job, 'code_locked') ?? 0),
      dropAddr: mapString(pickCol(job, 'drop_addr'), 'drop_addr'),
      liveLocation,
    };
  }
}
