import type { Knex } from 'knex';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapString,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';
import { BaseRepo } from './BaseRepo.js';
import type {
  ApplicationState,
  BillCategory,
  BoundingBoxQuery,
  IShopRepo,
  ShopStoreRecord,
  StoreKind,
  UpsertShopInput,
  VerifyState,
} from './interfaces.js';
import {
  mapOptionalUtcIso,
} from '../db/rowMapper.js';

function mapShopRow(row: Record<string, unknown>): ShopStoreRecord {
  return {
    id: mapString(pickCol(row, 'id'), 'id'),
    ownerUserId: mapString(pickCol(row, 'owner_user_id'), 'owner_user_id'),
    storeName: mapString(pickCol(row, 'store_name'), 'store_name'),
    storeKind: mapString(pickCol(row, 'store_kind'), 'store_kind') as StoreKind,
    billCat: mapString(pickCol(row, 'bill_cat'), 'bill_cat') as BillCategory,
    gstinCode: mapOptionalString(pickCol(row, 'gstin_code')),
    stateCode: mapOptionalString(pickCol(row, 'state_code')),
    fssaiCode: mapOptionalString(pickCol(row, 'fssai_code')),
    verifyState: mapString(pickCol(row, 'verify_state'), 'verify_state') as VerifyState,
    appState: (mapOptionalString(pickCol(row, 'app_state')) ?? 'approved') as ApplicationState,
    isSusp: mapFlag(pickCol(row, 'is_susp') ?? 0),
    categoryCode: mapOptionalString(pickCol(row, 'category_code')),
    ownerName: mapOptionalString(pickCol(row, 'owner_name')),
    panMasked: mapOptionalString(pickCol(row, 'pan_masked')),
    bankIfsc: mapOptionalString(pickCol(row, 'bank_ifsc')),
    bankAcctMask: mapOptionalString(pickCol(row, 'bank_acct_mask')),
    adminNote: mapOptionalString(pickCol(row, 'admin_note')),
    reviewedBy: mapOptionalString(pickCol(row, 'reviewed_by')),
    reviewedUtc: mapOptionalUtcIso(pickCol(row, 'reviewed_utc')),
    isOpen: mapFlag(pickCol(row, 'is_open')),
    isDelivNow: mapFlag(pickCol(row, 'is_deliv_now')),
    ownDelivOnly: mapFlag(pickCol(row, 'own_deliv_only')),
    minDelivFeePaise: mapMoney(pickCol(row, 'min_deliv_fee_paise'), 'min_deliv_fee_paise'),
    minOrderPaise: mapMoney(pickCol(row, 'min_order_paise'), 'min_order_paise'),
    upiVpa: mapOptionalString(pickCol(row, 'upi_vpa')),
    delivGstBps: mapNumber(pickCol(row, 'deliv_gst_bps') ?? 0, 'deliv_gst_bps', { isInteger: true }),
    delivRadM: mapNumber(pickCol(row, 'deliv_rad_m') ?? 5000, 'deliv_rad_m', { isInteger: true }),
    cityCode: mapOptionalString(pickCol(row, 'city_code')),
    addrLine: mapOptionalString(pickCol(row, 'addr_line')),
    pincode: mapOptionalString(pickCol(row, 'pincode')),
    latDec: mapNumber(pickCol(row, 'lat_dec'), 'lat_dec'),
    lngDec: mapNumber(pickCol(row, 'lng_dec'), 'lng_dec'),
    createdUtc: parseDbTimestampToUtcIso(pickCol(row, 'created_utc')),
    updatedUtc: parseDbTimestampToUtcIso(pickCol(row, 'updated_utc')),
  };
}

export class ShopRepo extends BaseRepo implements IShopRepo {
  async findById(id: string, trx?: Knex.Transaction): Promise<ShopStoreRecord | null> {
    const cleanId = assertUuid36(id, 'shop.id');
    const row = await this.conn(trx)('shop_store').where({ id: cleanId }).first();
    return row ? mapShopRow(row) : null;
  }

  async findByOwner(ownerUserId: string, trx?: Knex.Transaction): Promise<ShopStoreRecord[]> {
    const cleanOwnerId = assertUuid36(ownerUserId, 'ownerUserId');
    const rows = await this.conn(trx)('shop_store')
      .where({ owner_user_id: cleanOwnerId })
      .orderBy('created_utc', 'asc');
    return rows.map(mapShopRow);
  }

  async upsertShop(input: UpsertShopInput, trx?: Knex.Transaction): Promise<ShopStoreRecord> {
    const c = this.conn(trx);
    const now = this.nowUtc();
    const ownerId = assertUuid36(input.ownerUserId, 'ownerUserId');
    const existing = input.id ? await this.findById(input.id, trx) : null;

    const payload = {
      owner_user_id: ownerId,
      store_name: mapString(this.normStr(input.storeName), 'storeName'),
      store_kind: input.storeKind,
      bill_cat: input.billCat,
      gstin_code: this.normStr(input.gstinCode),
      state_code: this.normStr(input.stateCode),
      fssai_code: this.normStr(input.fssaiCode),
      verify_state: input.verifyState ?? existing?.verifyState ?? 'pending',
      app_state: input.appState ?? existing?.appState ?? 'draft',
      is_susp: this.normFlag(input.isSusp, existing?.isSusp ?? false),
      category_code: input.categoryCode !== undefined ? this.normStr(input.categoryCode) : (existing?.categoryCode ?? null),
      owner_name: input.ownerName !== undefined ? this.normStr(input.ownerName) : (existing?.ownerName ?? null),
      pan_masked: input.panMasked !== undefined ? this.normStr(input.panMasked) : (existing?.panMasked ?? null),
      bank_ifsc: input.bankIfsc !== undefined ? this.normStr(input.bankIfsc) : (existing?.bankIfsc ?? null),
      bank_acct_mask: input.bankAcctMask !== undefined ? this.normStr(input.bankAcctMask) : (existing?.bankAcctMask ?? null),
      admin_note: input.adminNote !== undefined ? this.normStr(input.adminNote) : (existing?.adminNote ?? null),
      reviewed_by: input.reviewedBy !== undefined ? input.reviewedBy : (existing?.reviewedBy ?? null),
      reviewed_utc: input.reviewedUtc !== undefined ? (input.reviewedUtc ? new Date(input.reviewedUtc) : null) : (existing?.reviewedUtc ? new Date(existing.reviewedUtc) : null),
      is_open: this.normFlag(input.isOpen, existing?.isOpen ?? true),
      is_deliv_now: this.normFlag(input.isDelivNow, existing?.isDelivNow ?? true),
      own_deliv_only: this.normFlag(input.ownDelivOnly, existing?.ownDelivOnly ?? false),
      min_deliv_fee_paise: input.minDelivFeePaise ?? existing?.minDelivFeePaise ?? 0,
      min_order_paise: input.minOrderPaise ?? existing?.minOrderPaise ?? 0,
      upi_vpa: input.upiVpa !== undefined ? this.normStr(input.upiVpa) : (existing?.upiVpa ?? null),
      deliv_gst_bps: input.delivGstBps ?? existing?.delivGstBps ?? 0,
      city_code: this.normStr(input.cityCode),
      addr_line: this.normStr(input.addrLine),
      pincode: this.normStr(input.pincode),
      lat_dec: input.latDec,
      lng_dec: input.lngDec,
      updated_utc: now,
    };

    if (existing) {
      await c('shop_store').where({ id: existing.id }).update(payload);
      const updated = await this.findById(existing.id, trx);
      if (!updated) throw new Error(`Updated shop ${existing.id} not found`);
      return updated;
    }

    const shopId = this.ensureUuid(input.id, 'shop.id');
    await c('shop_store').insert({
      id: shopId,
      ...payload,
      created_utc: now,
    });
    const inserted = await this.findById(shopId, trx);
    if (!inserted) throw new Error(`Inserted shop ${shopId} not found`);
    return inserted;
  }

  async findRetailInBoundingBox(
    query: BoundingBoxQuery,
    trx?: Knex.Transaction,
  ): Promise<ShopStoreRecord[]> {
    const q = this.conn(trx)('shop_store')
      .where({ store_kind: 'retail', verify_state: 'verified', app_state: 'approved', is_susp: 0 })
      .andWhere('lat_dec', '>=', query.minLat)
      .andWhere('lat_dec', '<=', query.maxLat)
      .andWhere('lng_dec', '>=', query.minLng)
      .andWhere('lng_dec', '<=', query.maxLng);

    if (query.openOnly) {
      q.andWhere({ is_open: 1 });
    }

    const rows = await q;
    return rows.map(mapShopRow);
  }

  async findWholesaleStores(trx?: Knex.Transaction): Promise<ShopStoreRecord[]> {
    const rows = await this.conn(trx)('shop_store')
      .where({ store_kind: 'wholesale', verify_state: 'verified', app_state: 'approved', is_susp: 0 })
      .orderBy('store_name', 'asc');
    return rows.map(mapShopRow);
  }

  async updateOperationalStatus(
    shopId: string,
    patch: { isOpen?: boolean; isDelivNow?: boolean },
    trx?: Knex.Transaction,
  ): Promise<ShopStoreRecord | null> {
    const cleanId = assertUuid36(shopId, 'shopId');
    const updates: Record<string, unknown> = { updated_utc: this.nowUtc() };
    if (patch.isOpen !== undefined) updates.is_open = this.normFlag(patch.isOpen, true);
    if (patch.isDelivNow !== undefined) updates.is_deliv_now = this.normFlag(patch.isDelivNow, true);

    await this.conn(trx)('shop_store').where({ id: cleanId }).update(updates);
    return this.findById(cleanId, trx);
  }
}
