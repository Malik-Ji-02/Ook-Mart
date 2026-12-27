import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  mapFlag,
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
  toDbString,
} from '../../db/rowMapper.js';
import type { CanonicalRoleCode } from '../../repositories/interfaces.js';
import { AuthError } from '../otpService.js';
import type { SseHub } from '../sseHub.js';
import { assertAdminReason, assertRecentReauth, type PageQuery, recordAdminAudit } from './adminTypes.js';

const NON_ADMIN_ROLES: CanonicalRoleCode[] = ['customer', 'shopkeeper', 'driver', 'wholesaler'];

export class AdminUserService {
  constructor(private readonly db: Knex, private readonly sseHub?: SseHub) {}

  async listUsers(query: PageQuery & { role?: string; status?: string }) {
    const users = await this.db('app_user')
      .select('id', 'full_name', 'phone_e164', 'email_addr', 'city_code', 'is_active', 'susp_reason', 'susp_utc', 'deact_utc', 'created_utc')
      .orderBy('created_utc', query.sortDir);

    const roleRows = await this.db('user_role_link').select('user_id', 'role_code', 'is_active', 'pend_activ');
    const credRows = await this.db('user_credential').select('user_id', 'last_login_utc', 'must_set_pw');

    const rolesMap = new Map<string, Array<{ roleCode: string; isActive: boolean; pendActiv: boolean }>>();
    for (const r of roleRows) {
      const uid = mapString(pickCol(r, 'user_id'), 'user_id');
      const arr = rolesMap.get(uid) ?? [];
      arr.push({
        roleCode: mapString(pickCol(r, 'role_code'), 'role_code'),
        isActive: mapFlag(pickCol(r, 'is_active')),
        pendActiv: mapFlag(pickCol(r, 'pend_activ')),
      });
      rolesMap.set(uid, arr);
    }

    const credMap = new Map<string, { lastLoginUtc: string | null; mustSetPw: boolean }>();
    for (const c of credRows) {
      credMap.set(mapString(pickCol(c, 'user_id'), 'user_id'), {
        lastLoginUtc: mapOptionalUtcIso(pickCol(c, 'last_login_utc')),
        mustSetPw: mapFlag(pickCol(c, 'must_set_pw')),
      });
    }

    const needle = query.q.toLowerCase();
    const mapped = users
      .map((u) => {
        const id = mapString(pickCol(u, 'id'), 'id');
        const fullName = mapString(pickCol(u, 'full_name'), 'full_name');
        const phoneE164 = mapString(pickCol(u, 'phone_e164'), 'phone_e164');
        const emailAddr = mapOptionalString(pickCol(u, 'email_addr'));
        const isActive = mapFlag(pickCol(u, 'is_active'));
        const cred = credMap.get(id);
        const roles = rolesMap.get(id) ?? [];
        return {
          id,
          fullName,
          phoneE164,
          emailAddr,
          cityCode: mapOptionalString(pickCol(u, 'city_code')),
          isActive,
          suspReason: mapOptionalString(pickCol(u, 'susp_reason')),
          suspUtc: mapOptionalUtcIso(pickCol(u, 'susp_utc')),
          deactUtc: mapOptionalUtcIso(pickCol(u, 'deact_utc')),
          createdUtc: parseDbTimestampToUtcIso(pickCol(u, 'created_utc')),
          lastLoginUtc: cred?.lastLoginUtc ?? null,
          mustSetPw: cred?.mustSetPw ?? false,
          roles,
        };
      })
      .filter((u) => {
        if (needle) {
          const hay = `${u.id} ${u.fullName} ${u.phoneE164} ${u.emailAddr || ''}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        if (query.role && !u.roles.some((r) => r.roleCode === query.role && r.isActive)) return false;
        if (query.status === 'active' && !u.isActive) return false;
        if (query.status === 'suspended' && (u.isActive || u.deactUtc !== null)) return false;
        if (query.status === 'deactivated' && u.deactUtc === null) return false;
        return true;
      });

    if (query.sortBy === 'full_name') {
      mapped.sort((a, b) => (query.sortDir === 'asc' ? a.fullName.localeCompare(b.fullName) : b.fullName.localeCompare(a.fullName)));
    }

    return {
      items: mapped.slice(query.offset, query.offset + query.limit),
      total: mapped.length,
      page: query.page,
      limit: query.limit,
    };
  }

  async getUserDetail(userId: string) {
    const u = await this.db('app_user')
      .select('id', 'full_name', 'phone_e164', 'email_addr', 'city_code', 'is_active', 'susp_reason', 'susp_utc', 'deact_utc', 'created_utc')
      .where({ id: userId })
      .first();
    if (!u) throw new AuthError(404, 'USER_NOT_FOUND', 'User not found.');

    const [roles, cred, addresses, bills, ticketCount] = await Promise.all([
      this.db('user_role_link').select('id', 'role_code', 'is_active', 'pend_activ', 'created_utc').where({ user_id: userId }),
      this.db('user_credential').select('last_login_utc', 'must_set_pw', 'force_reset_utc', 'pw_updated_utc', 'failed_count').where({ user_id: userId }).first(),
      this.db('cust_address').select('id', 'label', 'addr_line', 'pincode', 'is_default').where({ user_id: userId }),
      this.db('bill_doc').select('id', 'bill_no', 'bill_state', 'bill_cat', 'total_paise', 'created_utc').where({ cust_user_id: userId }).orderBy('created_utc', 'desc').limit(30),
      this.db('support_ticket').where({ user_id: userId }).count({ cnt: '*' }).first(),
    ]);

    return {
      user: {
        id: mapString(pickCol(u, 'id'), 'id'),
        fullName: mapString(pickCol(u, 'full_name'), 'full_name'),
        phoneE164: mapString(pickCol(u, 'phone_e164'), 'phone_e164'),
        emailAddr: mapOptionalString(pickCol(u, 'email_addr')),
        cityCode: mapOptionalString(pickCol(u, 'city_code')),
        isActive: mapFlag(pickCol(u, 'is_active')),
        suspReason: mapOptionalString(pickCol(u, 'susp_reason')),
        suspUtc: mapOptionalUtcIso(pickCol(u, 'susp_utc')),
        deactUtc: mapOptionalUtcIso(pickCol(u, 'deact_utc')),
        createdUtc: parseDbTimestampToUtcIso(pickCol(u, 'created_utc')),
        lastLoginUtc: cred ? mapOptionalUtcIso(pickCol(cred, 'last_login_utc')) : null,
        mustSetPw: cred ? mapFlag(pickCol(cred, 'must_set_pw')) : false,
        forceResetUtc: cred ? mapOptionalUtcIso(pickCol(cred, 'force_reset_utc')) : null,
        failedCount: cred ? mapNumber(pickCol(cred, 'failed_count'), 'failed_count', { isInteger: true }) : 0,
      },
      roles: roles.map((r) => ({
        id: mapString(pickCol(r, 'id'), 'id'),
        roleCode: mapString(pickCol(r, 'role_code'), 'role_code'),
        isActive: mapFlag(pickCol(r, 'is_active')),
        pendActiv: mapFlag(pickCol(r, 'pend_activ')),
      })),
      addresses: addresses.map((a) => ({
        id: mapString(pickCol(a, 'id'), 'id'),
        label: mapString(pickCol(a, 'label'), 'label'),
        addrLine: mapString(pickCol(a, 'addr_line'), 'addr_line'),
        pincode: mapOptionalString(pickCol(a, 'pincode')),
        isDefault: mapFlag(pickCol(a, 'is_default')),
      })),
      bills: bills.map((b) => ({
        id: mapString(pickCol(b, 'id'), 'id'),
        billNo: mapOptionalString(pickCol(b, 'bill_no')),
        billState: mapString(pickCol(b, 'bill_state'), 'bill_state'),
        billCat: mapString(pickCol(b, 'bill_cat'), 'bill_cat'),
        totalPaise: mapNumber(pickCol(b, 'total_paise'), 'total_paise', { isInteger: true }),
        createdUtc: parseDbTimestampToUtcIso(pickCol(b, 'created_utc')),
      })),
      ticketCount: mapNumber(pickCol(ticketCount as Record<string, unknown>, 'cnt'), 'cnt', { isInteger: true }),
    };
  }

  async suspendUser(adminUserId: string, userId: string, rawReason: unknown) {
    await assertRecentReauth(this.db, adminUserId);
    const reason = assertAdminReason(rawReason);
    if (adminUserId === userId) throw new AuthError(400, 'SELF_ACTION_BLOCKED', 'Cannot suspend your own admin account.');
    const res = await withTransaction(this.db, async (trx) => {
      const u = await trx('app_user').where({ id: userId }).first();
      if (!u) throw new AuthError(404, 'USER_NOT_FOUND', 'User not found.');
      const now = new Date();
      await trx('app_user').where({ id: userId }).update({ is_active: 0, susp_reason: reason, susp_utc: now, sessions_valid_after: now });
      await trx('auth_refresh_token').where({ user_id: userId }).whereNull('revoked_utc').update({ revoked_utc: now });
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'app_user',
        entityId: userId,
        actionCode: 'admin.user_suspend',
        reason,
        before: { isActive: mapFlag(pickCol(u, 'is_active')) },
        after: { isActive: false },
      });
      return { suspended: true };
    });
    this.sseHub?.closeUserConnections(userId);
    return res;
  }

  async unsuspendUser(adminUserId: string, userId: string, rawReason: unknown) {
    const reason = assertAdminReason(rawReason);
    return withTransaction(this.db, async (trx) => {
      const u = await trx('app_user').where({ id: userId }).first();
      if (!u) throw new AuthError(404, 'USER_NOT_FOUND', 'User not found.');
      if (mapOptionalUtcIso(pickCol(u, 'deact_utc'))) {
        throw new AuthError(409, 'USER_DEACTIVATED', 'Deactivated users cannot be unsuspended.');
      }
      await trx('app_user').where({ id: userId }).update({ is_active: 1, susp_reason: null, susp_utc: null });
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'app_user',
        entityId: userId,
        actionCode: 'admin.user_unsuspend',
        reason,
        before: { isActive: false },
        after: { isActive: true },
      });
      return { suspended: false };
    });
  }

  async forcePasswordReset(adminUserId: string, userId: string, rawReason: unknown) {
    await assertRecentReauth(this.db, adminUserId);
    const reason = assertAdminReason(rawReason);
    const res = await withTransaction(this.db, async (trx) => {
      const u = await trx('app_user').where({ id: userId }).first();
      if (!u) throw new AuthError(404, 'USER_NOT_FOUND', 'User not found.');
      const now = new Date();
      await trx('app_user').where({ id: userId }).update({ sessions_valid_after: now });
      const cred = await trx('user_credential').where({ user_id: userId }).first();
      if (cred) {
        await trx('user_credential').where({ user_id: userId }).update({
          must_set_pw: 1,
          force_reset_utc: now,
          force_reset_by: adminUserId,
        });
      }
      await trx('auth_refresh_token').where({ user_id: userId }).whereNull('revoked_utc').update({ revoked_utc: now });
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'app_user',
        entityId: userId,
        actionCode: 'admin.user_force_reset',
        reason,
        after: { resetPending: true, forceResetUtc: now.toISOString() },
      });
      return { forcedReset: true, resetPending: true, forceResetUtc: now.toISOString() };
    });
    this.sseHub?.closeUserConnections(userId);
    return res;
  }

  async cancelForcedReset(adminUserId: string, userId: string, rawReason: unknown) {
    await assertRecentReauth(this.db, adminUserId);
    const reason = assertAdminReason(rawReason);
    return withTransaction(this.db, async (trx) => {
      const u = await trx('app_user').where({ id: userId }).first();
      if (!u) throw new AuthError(404, 'USER_NOT_FOUND', 'User not found.');
      const cred = await trx('user_credential').where({ user_id: userId }).first();
      if (!cred) throw new AuthError(409, 'NO_CREDENTIAL', 'User has no credential record.');
      await trx('user_credential').where({ user_id: userId }).update({
        must_set_pw: 0,
        force_reset_utc: null,
        force_reset_by: null,
      });
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'app_user',
        entityId: userId,
        actionCode: 'admin.user_cancel_force_reset',
        reason,
        after: { resetPending: false },
      });
      return { forcedReset: false, resetPending: false };
    });
  }

  async updateUserProfile(adminUserId: string, userId: string, patch: { fullName?: unknown; emailAddr?: unknown }) {
    return withTransaction(this.db, async (trx) => {
      const u = await trx('app_user').where({ id: userId }).first();
      if (!u) throw new AuthError(404, 'USER_NOT_FOUND', 'User not found.');
      const prevName = mapString(pickCol(u, 'full_name'), 'full_name');
      const prevEmail = mapOptionalString(pickCol(u, 'email_addr'));
      const nextName = typeof patch.fullName === 'string' && patch.fullName.trim().length >= 2 ? patch.fullName.trim().slice(0, 80) : prevName;
      const nextEmail = patch.emailAddr !== undefined ? toDbString(typeof patch.emailAddr === 'string' ? patch.emailAddr : null) : prevEmail;
      await trx('app_user').where({ id: userId }).update({ full_name: nextName, email_addr: nextEmail });
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'app_user',
        entityId: userId,
        actionCode: 'admin.user_profile_edit',
        before: { fullName: prevName, emailAddr: prevEmail },
        after: { fullName: nextName, emailAddr: nextEmail },
      });
      return { fullName: nextName, emailAddr: nextEmail };
    });
  }

  async setNonAdminRole(adminUserId: string, userId: string, rawRole: unknown, action: 'add' | 'remove', rawReason: unknown) {
    const roleCode = typeof rawRole === 'string' ? rawRole.trim().toLowerCase() : '';
    if (roleCode === 'admin') {
      throw new AuthError(403, 'ADMIN_ROLE_FORBIDDEN', 'Admin roles can only be granted via scripts/admin-create.ts.');
    }
    if (!NON_ADMIN_ROLES.includes(roleCode as CanonicalRoleCode)) {
      throw new AuthError(400, 'INVALID_ROLE', 'Unsupported non-admin role.');
    }
    const reason = assertAdminReason(rawReason);
    return withTransaction(this.db, async (trx) => {
      const u = await trx('app_user').where({ id: userId }).first();
      if (!u) throw new AuthError(404, 'USER_NOT_FOUND', 'User not found.');
      const existing = await trx('user_role_link').where({ user_id: userId, role_code: roleCode }).first();
      if (action === 'add') {
        if (existing) {
          await trx('user_role_link').where({ id: existing.id }).update({ is_active: 1, pend_activ: 0 });
        } else {
          await trx('user_role_link').insert({ id: newUuid(), user_id: userId, role_code: roleCode, is_active: 1, pend_activ: 0, created_utc: new Date() });
        }
      } else if (existing) {
        const now = new Date();
        await trx('user_role_link').where({ id: existing.id }).update({ is_active: 0 });
        await trx('app_user').where({ id: userId }).update({ sessions_valid_after: now });
      }
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'user_role_link',
        entityId: userId,
        actionCode: `admin.role_${action}`,
        reason,
        after: { roleCode, action },
      });
      return { updated: true };
    });
  }

  async deactivateUser(adminUserId: string, userId: string, rawReason: unknown) {
    await assertRecentReauth(this.db, adminUserId);
    const reason = assertAdminReason(rawReason);
    if (adminUserId === userId) throw new AuthError(400, 'SELF_ACTION_BLOCKED', 'Cannot deactivate your own admin account.');
    return withTransaction(this.db, async (trx) => {
      const u = await trx('app_user').where({ id: userId }).first();
      if (!u) throw new AuthError(404, 'USER_NOT_FOUND', 'User not found.');
      const now = new Date();
      await trx('app_user').where({ id: userId }).update({
        is_active: 0,
        deact_utc: now,
        susp_reason: reason,
        sessions_valid_after: now,
      });
      await trx('auth_refresh_token').where({ user_id: userId }).whereNull('revoked_utc').update({ revoked_utc: now });
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'app_user',
        entityId: userId,
        actionCode: 'admin.user_deactivate',
        reason,
        after: { isActive: false, deactivated: true },
      });
      return { deactivated: true };
    });
  }
}
