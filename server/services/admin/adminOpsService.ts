import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  mapFlag,
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  parseDbTimestampToUtcIso,
  pickCol,
  toDbString,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';
import { validateFssai, validateGstin } from '../onboarding/validators.js';
import { assertAdminReason, assertRecentReauth, type PageQuery, recordAdminAudit } from './adminTypes.js';

export class AdminOpsService {
  constructor(private readonly db: Knex) {}

  async listShops(query: PageQuery & { storeKind?: string; appState?: string }) {
    const rows = await this.db('shop_store as s')
      .leftJoin('app_user as u', 's.owner_user_id', 'u.id')
      .select(
        's.id', 's.store_name', 's.store_kind', 's.bill_cat', 's.gstin_code', 's.state_code', 's.fssai_code',
        's.app_state', 's.verify_state', 's.is_open', 's.is_deliv_now', 's.is_susp', 's.deliv_rad_m',
        's.city_code', 's.created_utc', 'u.full_name as owner_name', 'u.phone_e164 as owner_phone',
      )
      .orderBy('s.created_utc', query.sortDir);

    const needle = query.q.toLowerCase();
    const mapped = rows
      .map((r) => ({
        id: mapString(pickCol(r, 'id'), 'id'),
        shopName: mapString(pickCol(r, 'store_name'), 'store_name'),
        storeKind: mapString(pickCol(r, 'store_kind'), 'store_kind'),
        billCat: mapString(pickCol(r, 'bill_cat'), 'bill_cat'),
        gstin: mapOptionalString(pickCol(r, 'gstin_code')),
        stateCode: mapOptionalString(pickCol(r, 'state_code')),
        fssaiNo: mapOptionalString(pickCol(r, 'fssai_code')),
        appState: mapString(pickCol(r, 'app_state'), 'app_state'),
        verifyState: mapString(pickCol(r, 'verify_state'), 'verify_state'),
        isOpen: mapFlag(pickCol(r, 'is_open')),
        isDelivNow: mapFlag(pickCol(r, 'is_deliv_now')),
        isSusp: mapFlag(pickCol(r, 'is_susp')),
        delivRadKm: Math.round(mapNumber(pickCol(r, 'deliv_rad_m') ?? 5000, 'deliv_rad_m', { isInteger: true }) / 100) / 10,
        cityCode: mapString(pickCol(r, 'city_code'), 'city_code'),
        ownerName: mapOptionalString(pickCol(r, 'owner_name')) || '—',
        ownerPhone: mapOptionalString(pickCol(r, 'owner_phone')) || '—',
        createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
      }))
      .filter((s) => {
        if (query.storeKind && s.storeKind !== query.storeKind) return false;
        if (query.appState && s.appState !== query.appState) return false;
        if (needle) {
          const hay = `${s.id} ${s.shopName} ${s.ownerName} ${s.ownerPhone} ${s.gstin || ''}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      });

    return { items: mapped.slice(query.offset, query.offset + query.limit), total: mapped.length, page: query.page, limit: query.limit };
  }

  async getShopFullDetail(shopId: string) {
    const s = await this.db('shop_store').where({ id: shopId }).first();
    if (!s) throw new AuthError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const [docs, inventory, tiers, bills] = await Promise.all([
      this.db('shop_doc').where({ shop_id: shopId }),
      this.db('shop_inventory as i')
        .leftJoin('global_catalog as c', 'i.cat_item_id', 'c.id')
        .select(
          'i.id',
          'i.cat_item_id',
          'i.sell_paise',
          'i.mrp_paise',
          'i.stock_qty',
          'i.resv_qty',
          'i.low_thresh',
          'i.is_active',
          'i.hsn_conf',
          'c.hsn_code',
          'c.item_name',
          'c.brand_name as brand',
          'c.pack_qty',
          'c.pack_unit',
        )
        .where({ 'i.shop_id': shopId })
        .orderBy('c.item_name', 'asc'),
      this.db('shop_tier_cfg').where({ shop_id: shopId }).orderBy('tier_rank', 'asc'),
      this.db('bill_doc').select('id', 'bill_no', 'bill_state', 'bill_cat', 'total_paise', 'created_utc').where({ shop_id: shopId }).orderBy('created_utc', 'desc').limit(30),
    ]);
    let active = 0;
    let inactive = 0;
    let lowStock = 0;
    let outOfStock = 0;
    for (const raw of inventory) {
      const r = raw as Record<string, unknown>;
      const isAct = Number(pickCol(r, 'is_active') ?? 0) === 1;
      const avail = Number(pickCol(r, 'stock_qty') ?? 0) - Number(pickCol(r, 'resv_qty') ?? 0);
      const thresh = Number(pickCol(r, 'low_thresh') ?? 3);
      if (isAct) active += 1;
      else inactive += 1;
      if (avail <= 0) outOfStock += 1;
      else if (avail <= thresh) lowStock += 1;
    }
    return {
      shop: s,
      docs,
      inventory,
      inventorySummary: { total: inventory.length, active, inactive, lowStock, outOfStock },
      tiers,
      bills,
    };
  }

  async updateShopCompliance(
    adminUserId: string,
    shopId: string,
    patch: { billCat?: unknown; gstin?: unknown; fssaiNo?: unknown; isOpen?: unknown; isDelivNow?: unknown; delivRadKm?: unknown; reason?: unknown },
  ) {
    const reason = assertAdminReason(patch.reason);
    return withTransaction(this.db, async (trx) => {
      const s = await trx('shop_store').where({ id: shopId }).first();
      if (!s) throw new AuthError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
      const next: Record<string, unknown> = {};
      if (patch.billCat === 'gst' || patch.billCat === 'local') next.bill_cat = patch.billCat;
      if (patch.gstin !== undefined) {
        const g = typeof patch.gstin === 'string' ? patch.gstin.trim().toUpperCase() : '';
        if (g) {
          const chk = validateGstin(g);
          if (!chk.valid) throw new AuthError(400, 'INVALID_GSTIN', chk.error || 'Invalid GSTIN.');
          next.gstin_code = chk.normalized;
          next.state_code = chk.stateCode;
        } else {
          next.gstin_code = null;
          next.state_code = null;
        }
      }
      if ((next.bill_cat ?? s.bill_cat) === 'gst' && !(next.gstin_code ?? s.gstin_code)) {
        throw new AuthError(400, 'GSTIN_REQUIRED', 'GST category requires a valid GSTIN.');
      }
      if (patch.fssaiNo !== undefined) {
        const f = typeof patch.fssaiNo === 'string' ? patch.fssaiNo.trim() : '';
        if (f) {
          const chk = validateFssai(f);
          if (!chk.valid) throw new AuthError(400, 'INVALID_FSSAI', chk.error || 'Invalid FSSAI number.');
          next.fssai_code = chk.normalized;
        } else {
          next.fssai_code = null;
        }
      }
      if (typeof patch.isOpen === 'boolean') next.is_open = patch.isOpen ? 1 : 0;
      if (typeof patch.isDelivNow === 'boolean') next.is_deliv_now = patch.isDelivNow ? 1 : 0;
      if (patch.delivRadKm !== undefined) {
        const r = Number(patch.delivRadKm);
        if (!Number.isFinite(r) || r < 0.5 || r > 50) throw new AuthError(400, 'INVALID_RADIUS', 'Delivery radius must be 0.5–50 km.');
        next.deliv_rad_m = Math.round(r * 1000);
      }
      if (Object.keys(next).length > 0) {
        await trx('shop_store').where({ id: shopId }).update(next);
      }
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'shop_store',
        entityId: shopId,
        actionCode: 'admin.shop_compliance_edit',
        reason,
        before: { billCat: s.bill_cat, gstin: s.gstin_code, isOpen: s.is_open, isDelivNow: s.is_deliv_now, delivRadM: s.deliv_rad_m },
        after: next,
      });
      return { updated: true };
    });
  }

  async listDrivers(query: PageQuery & { appState?: string }) {
    const rows = await this.db('driver_profile as d')
      .join('app_user as u', 'd.user_id', 'u.id')
      .select('d.id', 'd.user_id', 'd.veh_kind', 'd.veh_reg_no', 'd.app_state', 'd.is_approved', 'd.is_online', 'd.is_susp', 'd.city_code', 'u.created_utc', 'u.full_name', 'u.phone_e164')
      .orderBy('u.created_utc', query.sortDir);
    const needle = query.q.toLowerCase();
    const mapped = rows
      .map((r) => ({
        id: mapString(pickCol(r, 'id'), 'id'),
        userId: mapString(pickCol(r, 'user_id'), 'user_id'),
        fullName: mapString(pickCol(r, 'full_name'), 'full_name'),
        phoneE164: mapString(pickCol(r, 'phone_e164'), 'phone_e164'),
        vehKind: mapString(pickCol(r, 'veh_kind'), 'veh_kind'),
        vehRegNo: mapOptionalString(pickCol(r, 'veh_reg_no')),
        appState: mapString(pickCol(r, 'app_state'), 'app_state'),
        isApproved: mapFlag(pickCol(r, 'is_approved')),
        isOnline: mapFlag(pickCol(r, 'is_online')),
        isSusp: mapFlag(pickCol(r, 'is_susp')),
        cityCode: mapString(pickCol(r, 'city_code'), 'city_code'),
        createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
      }))
      .filter((d) => {
        if (query.appState && d.appState !== query.appState) return false;
        if (needle && !`${d.id} ${d.fullName} ${d.phoneE164} ${d.vehRegNo || ''}`.toLowerCase().includes(needle)) return false;
        return true;
      });
    return { items: mapped.slice(query.offset, query.offset + query.limit), total: mapped.length, page: query.page, limit: query.limit };
  }

  async getDriverFullDetail(driverId: string) {
    const d = await this.db('driver_profile as d').join('app_user as u', 'd.user_id', 'u.id').select('d.*', 'u.full_name', 'u.phone_e164').where({ 'd.id': driverId }).first();
    if (!d) throw new AuthError(404, 'DRIVER_NOT_FOUND', 'Driver not found.');
    const [docs, jobs, ledger] = await Promise.all([
      this.db('driver_doc').where({ driver_id: driverId }),
      this.db('delivery_job').where({ driver_id: driverId }).orderBy('created_utc', 'desc').limit(30),
      this.db('driver_ledger').where({ driver_id: driverId }).orderBy('created_utc', 'desc').limit(50),
    ]);
    return { driver: d, docs, jobs, ledger };
  }

  async listBills(query: PageQuery & { billState?: string; billCat?: string; shopId?: string }) {
    const rows = await this.db('bill_doc as b')
      .leftJoin('shop_store as s', 'b.shop_id', 's.id')
      .leftJoin('app_user as u', 'b.cust_user_id', 'u.id')
      .select('b.id', 'b.bill_no', 'b.bill_state', 'b.bill_cat', 'b.fulfill_mode', 'b.total_paise', 'b.cust_phone', 'b.created_utc', 'b.paid_utc', 's.store_name as shop_name', 'u.full_name as cust_name')
      .orderBy('b.created_utc', query.sortDir);
    const needle = query.q.toLowerCase();
    const mapped = rows
      .map((r) => ({
        id: mapString(pickCol(r, 'id'), 'id'),
        billNo: mapOptionalString(pickCol(r, 'bill_no')),
        billState: mapString(pickCol(r, 'bill_state'), 'bill_state'),
        billCat: mapString(pickCol(r, 'bill_cat'), 'bill_cat'),
        fulfillMode: mapString(pickCol(r, 'fulfill_mode'), 'fulfill_mode'),
        totalPaise: mapNumber(pickCol(r, 'total_paise'), 'total_paise', { isInteger: true }),
        shopName: mapOptionalString(pickCol(r, 'shop_name')) || '—',
        custName: mapOptionalString(pickCol(r, 'cust_name')) || mapOptionalString(pickCol(r, 'cust_phone')) || 'Walk-in',
        createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
        paidUtc: mapOptionalUtcIso(pickCol(r, 'paid_utc')),
      }))
      .filter((b) => {
        if (query.billState && b.billState !== query.billState) return false;
        if (query.billCat && b.billCat !== query.billCat) return false;
        if (needle && !`${b.id} ${b.billNo || ''} ${b.shopName} ${b.custName}`.toLowerCase().includes(needle)) return false;
        return true;
      });
    return { items: mapped.slice(query.offset, query.offset + query.limit), total: mapped.length, page: query.page, limit: query.limit };
  }

  async getBillFullDetail(billId: string) {
    const bill = await this.db('bill_doc').where({ id: billId }).first();
    if (!bill) throw new AuthError(404, 'BILL_NOT_FOUND', 'Bill not found.');
    const [lines, payments] = await Promise.all([
      this.db('bill_line').where({ bill_id: billId }),
      this.db('bill_payment').where({ bill_id: billId }),
    ]);
    return { bill, lines, payments };
  }

  async cancelNonPaidBill(adminUserId: string, billId: string, rawReason: unknown) {
    await assertRecentReauth(this.db, adminUserId);
    const reason = assertAdminReason(rawReason);
    return withTransaction(this.db, async (trx) => {
      const b = await trx('bill_doc').where({ id: billId }).first();
      if (!b) throw new AuthError(404, 'BILL_NOT_FOUND', 'Bill not found.');
      const state = mapString(pickCol(b, 'bill_state'), 'bill_state');
      if (state === 'paid' || state === 'closed' || state === 'cancelled') {
        throw new AuthError(409, 'IMMUTABLE_BILL', `Cannot cancel bill in state "${state}". Paid/closed bills are immutable.`);
      }
      await trx('bill_doc').where({ id: billId }).update({ bill_state: 'cancelled' });
      const activeResv = await trx('stock_resv').where({ bill_id: billId, resv_state: 'active' });
      for (const r of activeResv) {
        await trx('stock_resv').where({ id: r.id }).update({ resv_state: 'released' });
        await trx('shop_inventory').where({ id: r.inv_item_id }).decrement('resv_qty', Number(r.qty));
      }
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'bill_doc',
        entityId: billId,
        actionCode: 'admin.bill_cancel',
        reason,
        before: { billState: state },
        after: { billState: 'cancelled' },
      });
      return { cancelled: true };
    });
  }

  async listDeliveries(query: PageQuery & { delivState?: string; delivMode?: string }) {
    const rows = await this.db('delivery_job as j')
      .leftJoin('bill_doc as b', 'j.bill_id', 'b.id')
      .leftJoin('shop_store as s', 'b.shop_id', 's.id')
      .select('j.id', 'j.bill_id', 'j.driver_id', 'j.deliv_mode', 'j.deliv_state', 'j.eta_utc', 'j.fee_paise', 'b.created_utc', 's.store_name as shop_name', 'b.bill_no')
      .orderBy('b.created_utc', query.sortDir);
    const needle = query.q.toLowerCase();
    const mapped = rows
      .map((r) => ({
        id: mapString(pickCol(r, 'id'), 'id'),
        billId: mapString(pickCol(r, 'bill_id'), 'bill_id'),
        billNo: mapOptionalString(pickCol(r, 'bill_no')),
        shopName: mapOptionalString(pickCol(r, 'shop_name')) || '—',
        driverId: mapOptionalString(pickCol(r, 'driver_id')),
        delivMode: mapString(pickCol(r, 'deliv_mode'), 'deliv_mode'),
        delivState: mapString(pickCol(r, 'deliv_state'), 'deliv_state'),
        feePaise: mapNumber(pickCol(r, 'fee_paise'), 'fee_paise', { isInteger: true }),
        etaUtc: mapOptionalUtcIso(pickCol(r, 'eta_utc')),
        createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
      }))
      .filter((d) => {
        if (query.delivState && d.delivState !== query.delivState) return false;
        if (query.delivMode && d.delivMode !== query.delivMode) return false;
        if (needle && !`${d.id} ${d.billNo || ''} ${d.shopName}`.toLowerCase().includes(needle)) return false;
        return true;
      });
    return { items: mapped.slice(query.offset, query.offset + query.limit), total: mapped.length, page: query.page, limit: query.limit };
  }

  async getDeliveryDetail(jobId: string) {
    const job = await this.db('delivery_job').where({ id: jobId }).first();
    if (!job) throw new AuthError(404, 'DELIVERY_NOT_FOUND', 'Delivery job not found.');
    const [offers, events] = await Promise.all([
      this.db('dispatch_offer').where({ job_id: jobId }).orderBy('offered_utc', 'desc'),
      this.db('dispatch_event').where({ job_id: jobId }).orderBy('event_utc', 'desc'),
    ]);
    return { job, offers, events };
  }

  async failOrCancelDelivery(adminUserId: string, jobId: string, targetState: 'failed' | 'cancelled', rawReason: unknown) {
    await assertRecentReauth(this.db, adminUserId);
    const reason = assertAdminReason(rawReason);
    return withTransaction(this.db, async (trx) => {
      const job = await trx('delivery_job').where({ id: jobId }).first();
      if (!job) throw new AuthError(404, 'DELIVERY_NOT_FOUND', 'Delivery job not found.');
      const prev = mapString(pickCol(job, 'deliv_state'), 'deliv_state');
      if (prev === 'delivered' || prev === 'cancelled') {
        throw new AuthError(409, 'INVALID_TRANSITION', `Cannot transition delivery from "${prev}".`);
      }
      await trx('delivery_job').where({ id: jobId }).update({ deliv_state: targetState, cancel_reason: toDbString(reason) });
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'delivery_job',
        entityId: jobId,
        actionCode: `admin.delivery_${targetState}`,
        reason,
        before: { delivState: prev },
        after: { delivState: targetState },
      });
      return { updated: true, delivState: targetState };
    });
  }
}
