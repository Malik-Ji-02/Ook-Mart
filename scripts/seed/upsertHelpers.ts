import type { Knex } from 'knex';
import { pickCol } from '../../server/db/rowMapper.js';
import type { CanonicalRoleCode } from '../../server/repositories/interfaces.js';
import { uuidV5 } from './prng.js';

/**
 * Oracle-portable insert-or-update by UUID primary key without using Knex .onConflict()
 * or PostgreSQL-only RETURNING syntax.
 */
export async function upsertById(
  trx: Knex.Transaction,
  tableName: string,
  id: string,
  insertRow: Record<string, unknown>,
  updateRow?: Record<string, unknown>,
): Promise<void> {
  const existing = await trx(tableName).select('id').where({ id }).first();
  if (existing) {
    if (updateRow && Object.keys(updateRow).length > 0) {
      await trx(tableName).where({ id }).update(updateRow);
    }
    return;
  }
  await trx(tableName).insert({ id, ...insertRow });
}

/**
 * Upserts a row matching an arbitrary natural unique column tuple, updating on match or inserting.
 * Preserves Oracle compatibility (no .onConflict()).
 */
export async function upsertByWhere(
  trx: Knex.Transaction,
  tableName: string,
  where: Record<string, unknown>,
  id: string,
  insertRow: Record<string, unknown>,
  updateRow?: Record<string, unknown>,
): Promise<string> {
  const existing = await trx(tableName).select('id').where(where).first();
  if (existing) {
    const existingId = String(pickCol(existing, 'id'));
    if (updateRow && Object.keys(updateRow).length > 0) {
      await trx(tableName).where({ id: existingId }).update(updateRow);
    }
    return existingId;
  }
  await trx(tableName).insert({ id, ...insertRow });
  return id;
}

export async function ensureRoleLink(
  trx: Knex.Transaction,
  userId: string,
  roleCode: CanonicalRoleCode,
  createdUtc: Date,
): Promise<void> {
  const id = uuidV5(`user_role_link:${userId}:${roleCode}`);
  await upsertByWhere(
    trx,
    'user_role_link',
    { user_id: userId, role_code: roleCode },
    id,
    {
      user_id: userId,
      role_code: roleCode,
      is_active: 1,
      pend_activ: 0,
      created_utc: createdUtc,
    },
    { is_active: 1, pend_activ: 0 },
  );
}

export async function ensurePendingRoleLink(
  trx: Knex.Transaction,
  userId: string,
  roleCode: CanonicalRoleCode,
  createdUtc: Date,
): Promise<void> {
  const id = uuidV5(`user_role_link:${userId}:${roleCode}`);
  await upsertByWhere(
    trx,
    'user_role_link',
    { user_id: userId, role_code: roleCode },
    id,
    {
      user_id: userId,
      role_code: roleCode,
      is_active: 0,
      pend_activ: 1,
      created_utc: createdUtc,
    },
    { is_active: 0, pend_activ: 1 },
  );
}
