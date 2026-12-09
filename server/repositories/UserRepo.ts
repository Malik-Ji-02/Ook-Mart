import type { Knex } from 'knex';
import {
  assertUuid36,
  mapFlag,
  mapOptionalString,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../db/rowMapper.js';
import { BaseRepo } from './BaseRepo.js';
import type {
  CanonicalRoleCode,
  IUserRepo,
  UpsertUserInput,
  UserRecord,
  UserRoleLinkRecord,
} from './interfaces.js';

function mapUserRow(row: Record<string, unknown>): UserRecord {
  return {
    id: mapString(pickCol(row, 'id'), 'id'),
    fullName: mapString(pickCol(row, 'full_name'), 'full_name'),
    phoneE164: mapString(pickCol(row, 'phone_e164'), 'phone_e164'),
    emailAddr: mapOptionalString(pickCol(row, 'email_addr')),
    cityCode: mapOptionalString(pickCol(row, 'city_code')),
    isActive: mapFlag(pickCol(row, 'is_active')),
    createdUtc: parseDbTimestampToUtcIso(pickCol(row, 'created_utc')),
    updatedUtc: parseDbTimestampToUtcIso(pickCol(row, 'updated_utc')),
  };
}

function mapRoleRow(row: Record<string, unknown>): UserRoleLinkRecord {
  return {
    id: mapString(pickCol(row, 'id'), 'id'),
    userId: mapString(pickCol(row, 'user_id'), 'user_id'),
    roleCode: mapString(pickCol(row, 'role_code'), 'role_code') as CanonicalRoleCode,
    isActive: mapFlag(pickCol(row, 'is_active')),
    pendActiv: mapFlag(pickCol(row, 'pend_activ') ?? 0),
    createdUtc: parseDbTimestampToUtcIso(pickCol(row, 'created_utc')),
  };
}

export class UserRepo extends BaseRepo implements IUserRepo {
  async findById(id: string, trx?: Knex.Transaction): Promise<UserRecord | null> {
    const cleanId = assertUuid36(id, 'user.id');
    const row = await this.conn(trx)('app_user').where({ id: cleanId }).first();
    return row ? mapUserRow(row) : null;
  }

  async findByPhone(phoneE164: string, trx?: Knex.Transaction): Promise<UserRecord | null> {
    const cleanPhone = this.normStr(phoneE164);
    if (!cleanPhone) return null;
    const row = await this.conn(trx)('app_user').where({ phone_e164: cleanPhone }).first();
    return row ? mapUserRow(row) : null;
  }

  async upsertUser(input: UpsertUserInput, trx?: Knex.Transaction): Promise<UserRecord> {
    const c = this.conn(trx);
    const now = this.nowUtc();
    const existing = input.id
      ? await this.findById(input.id, trx)
      : await this.findByPhone(input.phoneE164, trx);

    if (existing) {
      await c('app_user')
        .where({ id: existing.id })
        .update({
          full_name: mapString(this.normStr(input.fullName), 'fullName'),
          phone_e164: mapString(this.normStr(input.phoneE164), 'phoneE164'),
          email_addr: this.normStr(input.emailAddr),
          city_code: this.normStr(input.cityCode),
          is_active: this.normFlag(input.isActive, existing.isActive),
          updated_utc: now,
        });
      const updated = await this.findById(existing.id, trx);
      if (!updated) throw new Error(`Updated user ${existing.id} not found`);
      return updated;
    }

    const userId = this.ensureUuid(input.id, 'user.id');
    await c('app_user').insert({
      id: userId,
      full_name: mapString(this.normStr(input.fullName), 'fullName'),
      phone_e164: mapString(this.normStr(input.phoneE164), 'phoneE164'),
      email_addr: this.normStr(input.emailAddr),
      city_code: this.normStr(input.cityCode),
      is_active: this.normFlag(input.isActive, true),
      created_utc: now,
      updated_utc: now,
    });
    const inserted = await this.findById(userId, trx);
    if (!inserted) throw new Error(`Inserted user ${userId} not found`);
    return inserted;
  }

  async listRoles(userId: string, trx?: Knex.Transaction): Promise<UserRoleLinkRecord[]> {
    const cleanId = assertUuid36(userId, 'userId');
    const rows = await this.conn(trx)('user_role_link')
      .where({ user_id: cleanId })
      .orderBy('created_utc', 'asc');
    return rows.map(mapRoleRow);
  }

  async grantRole(
    userId: string,
    roleCode: CanonicalRoleCode,
    trx?: Knex.Transaction,
  ): Promise<UserRoleLinkRecord> {
    const cleanId = assertUuid36(userId, 'userId');
    const c = this.conn(trx);
    const existing = await c('user_role_link').where({ user_id: cleanId, role_code: roleCode }).first();
    if (existing) {
      if (!mapFlag(pickCol(existing, 'is_active'))) {
        await c('user_role_link')
          .where({ id: mapString(pickCol(existing, 'id'), 'id') })
          .update({ is_active: 1, pend_activ: 0 });
      }
      const refreshed = await c('user_role_link').where({ user_id: cleanId, role_code: roleCode }).first();
      return mapRoleRow(refreshed!);
    }

    const linkId = newUuid();
    await c('user_role_link').insert({
      id: linkId,
      user_id: cleanId,
      role_code: roleCode,
      is_active: 1,
      pend_activ: 0,
      created_utc: this.nowUtc(),
    });
    const row = await c('user_role_link').where({ id: linkId }).first();
    if (!row) throw new Error(`Inserted user_role_link ${linkId} not found`);
    return mapRoleRow(row);
  }

  async requestPendingRole(
    userId: string,
    roleCode: CanonicalRoleCode,
    trx?: Knex.Transaction,
  ): Promise<UserRoleLinkRecord> {
    const cleanId = assertUuid36(userId, 'userId');
    const c = this.conn(trx);
    const existing = await c('user_role_link').where({ user_id: cleanId, role_code: roleCode }).first();
    if (existing) {
      if (!mapFlag(pickCol(existing, 'is_active')) && !mapFlag(pickCol(existing, 'pend_activ') ?? 0)) {
        await c('user_role_link')
          .where({ id: mapString(pickCol(existing, 'id'), 'id') })
          .update({ pend_activ: 1 });
      }
      const refreshed = await c('user_role_link').where({ user_id: cleanId, role_code: roleCode }).first();
      return mapRoleRow(refreshed!);
    }

    const linkId = newUuid();
    await c('user_role_link').insert({
      id: linkId,
      user_id: cleanId,
      role_code: roleCode,
      is_active: 0,
      pend_activ: 1,
      created_utc: this.nowUtc(),
    });
    const row = await c('user_role_link').where({ id: linkId }).first();
    if (!row) throw new Error(`Inserted pending user_role_link ${linkId} not found`);
    return mapRoleRow(row);
  }

  async activateRole(
    userId: string,
    roleCode: CanonicalRoleCode,
    trx?: Knex.Transaction,
  ): Promise<UserRoleLinkRecord> {
    const cleanId = assertUuid36(userId, 'userId');
    const c = this.conn(trx);
    const existing = await c('user_role_link').where({ user_id: cleanId, role_code: roleCode }).first();
    if (existing) {
      await c('user_role_link')
        .where({ id: mapString(pickCol(existing, 'id'), 'id') })
        .update({ is_active: 1, pend_activ: 0 });
      const refreshed = await c('user_role_link').where({ user_id: cleanId, role_code: roleCode }).first();
      return mapRoleRow(refreshed!);
    }
    return this.grantRole(cleanId, roleCode, trx);
  }

  async setRoleActive(
    userId: string,
    roleCode: CanonicalRoleCode,
    isActive: boolean,
    trx?: Knex.Transaction,
  ): Promise<void> {
    const cleanId = assertUuid36(userId, 'userId');
    await this.conn(trx)('user_role_link')
      .where({ user_id: cleanId, role_code: roleCode })
      .update({ is_active: this.normFlag(isActive, false) });
  }
}
