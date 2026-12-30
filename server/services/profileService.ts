import type { Knex } from 'knex';
import { requireCity, resolveCity } from './serviceCity.js';
import { withTransaction } from '../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapMoney,
  mapNumber,
  mapOptionalString,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';
import { AuthError } from './authService.js';
import { assertRecentReauth } from './admin/adminTypes.js';
import { validateUpiVpa } from './billing/moneyEngine.js';
import type { SseHub } from './sseHub.js';

export interface CustomerProfileDto {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  cityCode: string | null;
}

export interface StoreProfileDto {
  id: string;
  storeName: string;
  storeKind: 'retail' | 'wholesale';
  addrLine: string;
  cityCode: string | null;
  stateCode: string | null;
  latDec: number;
  lngDec: number;
  delivRadM: number;
  minDelivFeePaise: number;
  minOrderPaise: number;
  upiVpa: string | null;
  billCat: 'local' | 'gst';
  gstinCode: string | null;
  fssaiCode: string | null;
  verifyState: string;
  locChangesToday: number;
}

export interface DriverProfileDto {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  vehicleKind: string;
  vehicleReg: string | null;
  dlNo: string | null;
  verifyState: string;
  isOnline: boolean;
  isSusp: boolean;
}

export class ProfileService {
  constructor(private readonly db: Knex, private readonly sseHub?: SseHub) {}

  async getCustomerProfile(userId: string): Promise<CustomerProfileDto> {
    const row = await this.db('app_user')
      .select('id', 'full_name', 'phone_e164', 'email_addr', 'city_code')
      .where({ id: userId })
      .first();
    if (!row) throw new AuthError(404, 'USER_NOT_FOUND', 'User not found.');
    const r = row as Record<string, unknown>;
    return {
      id: mapString(pickCol(r, 'id'), 'id'),
      fullName: mapString(pickCol(r, 'full_name'), 'full_name'),
      phone: mapString(pickCol(r, 'phone_e164'), 'phone_e164'),
      email: mapOptionalString(pickCol(r, 'email_addr')),
      cityCode: mapOptionalString(pickCol(r, 'city_code')),
    };
  }

  async updateCustomerProfile(
    userId: string,
    input: { fullName?: string; email?: string | null; cityCode?: string | null },
  ): Promise<CustomerProfileDto> {
    const patch: Record<string, unknown> = {};
    if (input.fullName !== undefined) {
      const clean = input.fullName.trim();
      if (clean.length < 2 || clean.length > 100) {
        throw new AuthError(400, 'INVALID_NAME', 'Full name must be 2–100 characters.');
      }
      patch.full_name = clean;
    }
    if (input.email !== undefined) {
      const cleanEmail = input.email ? input.email.trim().toLowerCase() : null;
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new AuthError(400, 'INVALID_EMAIL', 'Invalid email address.');
      }
      patch.email_addr = cleanEmail;
    }
    if (input.cityCode !== undefined) {
      patch.city_code = input.cityCode ? input.cityCode.trim().slice(0, 40) : null;
    }
    if (Object.keys(patch).length > 0) {
      await this.db('app_user').where({ id: userId }).update(patch);
    }
    return this.getCustomerProfile(userId);
  }

  private async countLocChangesToday(shopId: string): Promise<number> {
    const now = new Date();
    const startOfUtcDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
    const rows = await this.db('audit_event')
      .select('created_utc')
      .where({ entity_kind: 'shop_store', entity_id: shopId, action_code: 'shop.location_updated' });
    let count = 0;
    for (const raw of rows) {
      const iso = parseDbTimestampToUtcIso(pickCol(raw as Record<string, unknown>, 'created_utc'));
      if (Date.parse(iso) >= startOfUtcDay.getTime()) count += 1;
    }
    return count;
  }

  async getStoreProfile(shopId: string): Promise<StoreProfileDto> {
    const row = await this.db('shop_store').where({ id: shopId }).first();
    if (!row) throw new AuthError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    const r = row as Record<string, unknown>;
    const locChangesToday = await this.countLocChangesToday(shopId);
    return {
      id: mapString(pickCol(r, 'id'), 'id'),
      storeName: mapString(pickCol(r, 'store_name'), 'store_name'),
      storeKind: mapString(pickCol(r, 'store_kind'), 'store_kind') as 'retail' | 'wholesale',
      addrLine: mapString(pickCol(r, 'addr_line'), 'addr_line'),
      cityCode: mapOptionalString(pickCol(r, 'city_code')),
      stateCode: mapOptionalString(pickCol(r, 'state_code')),
      latDec: mapNumber(pickCol(r, 'lat_dec'), 'lat_dec'),
      lngDec: mapNumber(pickCol(r, 'lng_dec'), 'lng_dec'),
      delivRadM: mapNumber(pickCol(r, 'deliv_rad_m'), 'deliv_rad_m', { isInteger: true }),
      minDelivFeePaise: mapMoney(pickCol(r, 'min_deliv_fee_paise'), 'min_deliv_fee_paise'),
      minOrderPaise: mapMoney(pickCol(r, 'min_order_paise'), 'min_order_paise'),
      upiVpa: mapOptionalString(pickCol(r, 'upi_vpa')),
      billCat: mapString(pickCol(r, 'bill_cat'), 'bill_cat') as 'local' | 'gst',
      gstinCode: mapOptionalString(pickCol(r, 'gstin_code')),
      fssaiCode: mapOptionalString(pickCol(r, 'fssai_code')),
      verifyState: mapString(pickCol(r, 'verify_state'), 'verify_state'),
      locChangesToday,
    };
  }

  async updateStoreProfile(
    shopId: string,
    actorUserId: string,
    input: {
      storeName?: string;
      addrLine?: string;
      cityCode?: string | null;
      delivRadM?: number;
      minDelivFeePaise?: number;
      minOrderPaise?: number;
      upiVpa?: string | null;
    },
  ): Promise<StoreProfileDto> {
    const patch: Record<string, unknown> = {};
    if (input.storeName !== undefined) {
      const clean = input.storeName.trim();
      if (clean.length < 2 || clean.length > 140) throw new AuthError(400, 'INVALID_STORE_NAME', 'Store name must be 2–140 characters.');
      patch.store_name = clean;
    }
    if (input.addrLine !== undefined) {
      const clean = input.addrLine.trim();
      if (clean.length < 4 || clean.length > 240) throw new AuthError(400, 'INVALID_ADDRESS', 'Address must be 4–240 characters.');
      patch.addr_line = clean;
    }
    if (input.cityCode !== undefined) {
      patch.city_code = input.cityCode ? input.cityCode.trim().slice(0, 40) : null;
    }
    if (input.delivRadM !== undefined) {
      const rad = Math.trunc(input.delivRadM);
      if (rad < 500 || rad > 50000) throw new AuthError(400, 'INVALID_RADIUS', 'Delivery radius must be 500–50,000 metres.');
      patch.deliv_rad_m = rad;
    }
    if (input.minDelivFeePaise !== undefined) {
      patch.min_deliv_fee_paise = Math.max(0, Math.trunc(input.minDelivFeePaise));
    }
    if (input.minOrderPaise !== undefined) {
      patch.min_order_paise = Math.max(0, Math.trunc(input.minOrderPaise));
    }
    if (input.upiVpa !== undefined) {
      if (input.upiVpa === null || input.upiVpa.trim() === '') {
        patch.upi_vpa = null;
      } else {
        const cleanVpa = input.upiVpa.trim().toLowerCase();
        if (!validateUpiVpa(cleanVpa)) {
          throw new AuthError(400, 'INVALID_UPI_VPA', 'UPI VPA format is invalid (e.g. name@bank).');
        }
        patch.upi_vpa = cleanVpa;
      }
    }

    if (Object.keys(patch).length > 0) {
      await withTransaction(this.db, async (trx) => {
        await trx('shop_store').where({ id: shopId }).update(patch);
        await trx('audit_event').insert({
          id: newUuid(),
          actor_user_id: actorUserId,
          entity_kind: 'shop_store',
          entity_id: shopId,
          action_code: 'shop.profile_updated',
          payload_json: JSON.stringify(patch),
          created_utc: new Date(),
        });
      });
    }
    const updated = await this.getStoreProfile(shopId);
    if (updated.storeKind === 'retail' && updated.verifyState === 'verified') {
      this.sseHub?.emitPublicRetail('shop.status', { shopId: updated.id, storeName: updated.storeName, delivRadM: updated.delivRadM });
    }
    return updated;
  }

  async updateStoreLocation(params: {
    shopId: string;
    actorUserId: string;
    latDec: number;
    lngDec: number;
    addrLine?: string;
    isAdminOverride?: boolean;
    reason?: string;
  }): Promise<StoreProfileDto> {
    assertUuid36(params.shopId, 'shopId');
    if (!Number.isFinite(params.latDec) || params.latDec < -90 || params.latDec > 90) {
      throw new AuthError(400, 'INVALID_COORDS', 'Invalid latitude.');
    }
    if (!Number.isFinite(params.lngDec) || params.lngDec < -180 || params.lngDec > 180) {
      throw new AuthError(400, 'INVALID_COORDS', 'Invalid longitude.');
    }

    if (params.isAdminOverride) {
      await assertRecentReauth(this.db, params.actorUserId);
    } else {
      const todayCount = await this.countLocChangesToday(params.shopId);
      if (todayCount >= 3) {
        throw new AuthError(429, 'LOCATION_RATE_LIMIT', 'Shop location can only be updated 3 times per day. Contact support/admin for an override.');
      }
    }

    const before = await this.getStoreProfile(params.shopId);
    const city = await requireCity(this.db, before.cityCode);
    const resolved = await resolveCity(this.db, params.latDec, params.lngDec);
    if (resolved.code !== city.code) throw new AuthError(400, 'CITY_MISMATCH', 'Shop location must remain in its service city.');
    const latRounded = Number(params.latDec.toFixed(6));
    const lngRounded = Number(params.lngDec.toFixed(6));

    await withTransaction(this.db, async (trx) => {
      const patch: Record<string, unknown> = { lat_dec: latRounded, lng_dec: lngRounded };
      if (params.addrLine && params.addrLine.trim().length >= 4) {
        patch.addr_line = params.addrLine.trim().slice(0, 240);
      }
      await trx('shop_store').where({ id: params.shopId }).update(patch);
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: params.actorUserId,
        entity_kind: 'shop_store',
        entity_id: params.shopId,
        action_code: params.isAdminOverride ? 'admin.shop_location_override' : 'shop.location_updated',
        payload_json: JSON.stringify({
          before: { latDec: before.latDec, lngDec: before.lngDec },
          after: { latDec: latRounded, lngDec: lngRounded },
          reason: params.reason || null,
        }),
        created_utc: new Date(),
      });
    });

    const updated = await this.getStoreProfile(params.shopId);
    this.sseHub?.emitPublicRetail('shop.status', { shopId: updated.id, latDec: updated.latDec, lngDec: updated.lngDec });
    return updated;
  }

  async getDriverProfile(userId: string): Promise<DriverProfileDto> {
    const row = await this.db('driver_profile as d')
      .join('app_user as u', 'u.id', 'd.user_id')
      .select('d.*', 'u.full_name', 'u.phone_e164')
      .where('d.user_id', userId)
      .first();
    if (!row) throw new AuthError(404, 'DRIVER_NOT_FOUND', 'Driver profile not found.');
    const r = row as Record<string, unknown>;
    return {
      id: mapString(pickCol(r, 'id'), 'id'),
      userId: mapString(pickCol(r, 'user_id'), 'user_id'),
      fullName: mapString(pickCol(r, 'full_name'), 'full_name'),
      phone: mapString(pickCol(r, 'phone_e164'), 'phone_e164'),
      vehicleKind: mapString(pickCol(r, 'veh_kind'), 'veh_kind'),
      vehicleReg: mapOptionalString(pickCol(r, 'veh_reg_no')),
      dlNo: null,
      verifyState: mapString(pickCol(r, 'kyc_state'), 'kyc_state'),
      isOnline: mapFlag(pickCol(r, 'is_online')),
      isSusp: !mapFlag(pickCol(r, 'is_approved')),
    };
  }

  async updateDriverProfile(
    userId: string,
    input: { vehicleKind?: string; vehicleReg?: string | null },
  ): Promise<DriverProfileDto> {
    const patch: Record<string, unknown> = {};
    if (input.vehicleKind !== undefined) {
      if (!['two_wheeler', 'three_wheeler', 'mini_van'].includes(input.vehicleKind)) {
        throw new AuthError(400, 'INVALID_VEHICLE_KIND', 'vehicleKind must be two_wheeler, three_wheeler, or mini_van.');
      }
      patch.veh_kind = input.vehicleKind;
    }
    if (input.vehicleReg !== undefined) {
      const clean = input.vehicleReg ? input.vehicleReg.trim().toUpperCase().slice(0, 24) : null;
      if (clean) patch.veh_reg_no = clean;
    }
    if (Object.keys(patch).length > 0) {
      await withTransaction(this.db, async (trx) => {
        await trx('driver_profile').where({ user_id: userId }).update(patch);
        await trx('audit_event').insert({
          id: newUuid(),
          actor_user_id: userId,
          entity_kind: 'driver_profile',
          entity_id: userId,
          action_code: 'driver.profile_updated',
          payload_json: JSON.stringify(patch),
          created_utc: new Date(),
        });
      });
    }
    return this.getDriverProfile(userId);
  }
}
