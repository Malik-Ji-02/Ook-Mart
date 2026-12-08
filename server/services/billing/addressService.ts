import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapFlag,
  mapNumber,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import { BillingRuleError } from './moneyEngine.js';

export interface CustomerAddressDto {
  id: string;
  userId: string;
  label: string;
  addrLine: string;
  pincode: string;
  latDec: number | null;
  lngDec: number | null;
  isDefault: boolean;
  createdUtc: string;
  updatedUtc: string;
}

function mapAddressRow(row: Record<string, unknown>): CustomerAddressDto {
  const rawLat = pickCol(row, 'lat_dec');
  const rawLng = pickCol(row, 'lng_dec');
  return {
    id: mapString(pickCol(row, 'id'), 'id'),
    userId: mapString(pickCol(row, 'user_id'), 'user_id'),
    label: mapString(pickCol(row, 'label'), 'label'),
    addrLine: mapString(pickCol(row, 'addr_line'), 'addr_line'),
    pincode: mapString(pickCol(row, 'pincode'), 'pincode'),
    latDec: rawLat === null || rawLat === undefined ? null : mapNumber(rawLat, 'lat_dec'),
    lngDec: rawLng === null || rawLng === undefined ? null : mapNumber(rawLng, 'lng_dec'),
    isDefault: mapFlag(pickCol(row, 'is_default')),
    createdUtc: parseDbTimestampToUtcIso(pickCol(row, 'created_utc')),
    updatedUtc: parseDbTimestampToUtcIso(pickCol(row, 'updated_utc')),
  };
}

export class AddressService {
  constructor(private readonly db: Knex) {}

  async list(userId: string): Promise<CustomerAddressDto[]> {
    const cleanUid = assertUuid36(userId, 'userId');
    const rows = await this.db('cust_address')
      .where({ user_id: cleanUid })
      .orderBy([{ column: 'is_default', order: 'desc' }, { column: 'updated_utc', order: 'desc' }]);
    return rows.map(mapAddressRow);
  }

  async create(
    userId: string,
    input: {
      label?: string;
      addrLine?: string;
      pincode?: string;
      latDec?: number | null;
      lngDec?: number | null;
      isDefault?: boolean;
    },
  ): Promise<CustomerAddressDto> {
    const cleanUid = assertUuid36(userId, 'userId');
    const label = (input.label || 'Home').trim().slice(0, 48);
    const addrLine = (input.addrLine || '').trim();
    const pincode = (input.pincode || '').trim();
    if (addrLine.length < 4 || addrLine.length > 240) {
      throw new BillingRuleError(400, 'INVALID_ADDRESS', 'Address line must be between 4 and 240 characters.');
    }
    if (!/^\d{6}$/.test(pincode)) {
      throw new BillingRuleError(400, 'INVALID_PINCODE', 'Pincode must be 6 digits.');
    }
    const lat = input.latDec !== undefined && input.latDec !== null ? Number(input.latDec) : null;
    const lng = input.lngDec !== undefined && input.lngDec !== null ? Number(input.lngDec) : null;
    if ((lat !== null && !Number.isFinite(lat)) || (lng !== null && !Number.isFinite(lng))) {
      throw new BillingRuleError(400, 'INVALID_COORDS', 'Invalid latitude/longitude.');
    }

    return withTransaction(this.db, async (trx) => {
      const existing = await trx('cust_address').where({ user_id: cleanUid }).first();
      const makeDefault = input.isDefault === true || !existing;
      const now = new Date();
      if (makeDefault) {
        await trx('cust_address').where({ user_id: cleanUid }).update({ is_default: 0, updated_utc: now });
      }
      const id = newUuid();
      await trx('cust_address').insert({
        id,
        user_id: cleanUid,
        label,
        addr_line: addrLine,
        pincode,
        lat_dec: lat,
        lng_dec: lng,
        is_default: makeDefault ? 1 : 0,
        created_utc: now,
        updated_utc: now,
      });
      const row = await trx('cust_address').where({ id }).first();
      return mapAddressRow(row as Record<string, unknown>);
    });
  }

  async update(
    userId: string,
    addressId: string,
    patch: {
      label?: string;
      addrLine?: string;
      pincode?: string;
      latDec?: number | null;
      lngDec?: number | null;
      isDefault?: boolean;
    },
  ): Promise<CustomerAddressDto> {
    const cleanUid = assertUuid36(userId, 'userId');
    const cleanId = assertUuid36(addressId, 'addressId');

    return withTransaction(this.db, async (trx) => {
      const existing = await trx('cust_address').where({ id: cleanId }).first();
      if (!existing) {
        throw new BillingRuleError(404, 'ADDRESS_NOT_FOUND', 'Address not found.');
      }
      if (mapString(pickCol(existing, 'user_id'), 'user_id') !== cleanUid) {
        throw new BillingRuleError(403, 'ADDRESS_FORBIDDEN', 'Cannot edit another user address.');
      }

      const now = new Date();
      const upd: Record<string, unknown> = { updated_utc: now };
      if (patch.label !== undefined) upd.label = patch.label.trim().slice(0, 48) || 'Home';
      if (patch.addrLine !== undefined) {
        const line = patch.addrLine.trim();
        if (line.length < 4 || line.length > 240) {
          throw new BillingRuleError(400, 'INVALID_ADDRESS', 'Address line must be between 4 and 240 characters.');
        }
        upd.addr_line = line;
      }
      if (patch.pincode !== undefined) {
        const pin = patch.pincode.trim();
        if (!/^\d{6}$/.test(pin)) {
          throw new BillingRuleError(400, 'INVALID_PINCODE', 'Pincode must be 6 digits.');
        }
        upd.pincode = pin;
      }
      if (patch.latDec !== undefined) upd.lat_dec = patch.latDec;
      if (patch.lngDec !== undefined) upd.lng_dec = patch.lngDec;
      if (patch.isDefault === true) {
        await trx('cust_address').where({ user_id: cleanUid }).update({ is_default: 0, updated_utc: now });
        upd.is_default = 1;
      } else if (patch.isDefault === false) {
        upd.is_default = 0;
      }

      await trx('cust_address').where({ id: cleanId }).update(upd);
      const row = await trx('cust_address').where({ id: cleanId }).first();
      return mapAddressRow(row as Record<string, unknown>);
    });
  }

  async remove(userId: string, addressId: string): Promise<{ deleted: boolean }> {
    const cleanUid = assertUuid36(userId, 'userId');
    const cleanId = assertUuid36(addressId, 'addressId');
    const existing = await this.db('cust_address').where({ id: cleanId }).first();
    if (!existing) throw new BillingRuleError(404, 'ADDRESS_NOT_FOUND', 'Address not found.');
    if (mapString(pickCol(existing, 'user_id'), 'user_id') !== cleanUid) {
      throw new BillingRuleError(403, 'ADDRESS_FORBIDDEN', 'Cannot delete another user address.');
    }
    await this.db('cust_address').where({ id: cleanId }).delete();
    return { deleted: true };
  }
}
