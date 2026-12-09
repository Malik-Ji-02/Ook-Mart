import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapOptionalString,
  mapString,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';
import { recordOnboardingAudit } from './onboardingStateMachine.js';

export class AdminModerationService {
  constructor(private readonly db: Knex) {}

  async listCatalogReports() {
    const reports = await this.db('audit_event as a')
      .leftJoin('global_catalog as g', 'a.entity_id', 'g.id')
      .select(
        'a.id',
        'a.actor_user_id',
        'a.entity_id',
        'a.payload_json',
        'a.created_utc',
        'g.item_name',
        'g.brand_name',
        'g.verify_state',
        'g.hsn_code',
        'g.gst_bps',
      )
      .where('a.action_code', 'catalog.report')
      .orderBy('a.created_utc', 'desc')
      .limit(100);

    return reports.map((r) => ({
      reportId: mapString(pickCol(r, 'id'), 'id'),
      catItemId: mapString(pickCol(r, 'entity_id'), 'entity_id'),
      itemName: mapOptionalString(pickCol(r, 'item_name')) ?? 'Unknown item',
      brandName: mapOptionalString(pickCol(r, 'brand_name')) ?? '',
      verifyState: mapOptionalString(pickCol(r, 'verify_state')) ?? 'ai_generated',
      hsnCode: mapOptionalString(pickCol(r, 'hsn_code')),
      payloadJson: mapOptionalString(pickCol(r, 'payload_json')),
      createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
    }));
  }

  async moderateCatalogItem(params: {
    adminUserId: string;
    catItemId: string;
    action: 'admin_verify' | 'dismiss_report';
  }) {
    const cleanAdminId = assertUuid36(params.adminUserId, 'adminUserId');
    const cleanCatId = assertUuid36(params.catItemId, 'catItemId');

    return withTransaction(this.db, async (trx) => {
      const cat = await trx('global_catalog').where({ id: cleanCatId }).first();
      if (!cat) throw new AuthError(404, 'CATALOG_NOT_FOUND', 'Catalog item not found.');

      if (params.action === 'admin_verify') {
        await trx('global_catalog').where({ id: cleanCatId }).update({ verify_state: 'admin_verified' });
      }
      await recordOnboardingAudit(trx, {
        actorUserId: cleanAdminId,
        entityKind: 'global_catalog',
        entityId: cleanCatId,
        actionCode: params.action === 'admin_verify' ? 'admin.catalog_verified' : 'admin.catalog_report_dismissed',
      });
      return { catItemId: cleanCatId, action: params.action };
    });
  }

  async listAuditLogs(params: { actionCode?: string; entityKind?: string; limit?: number }) {
    const q = this.db('audit_event as a')
      .leftJoin('app_user as u', 'a.actor_user_id', 'u.id')
      .select(
        'a.id',
        'a.actor_user_id',
        'a.entity_kind',
        'a.entity_id',
        'a.action_code',
        'a.payload_json',
        'a.created_utc',
        'u.full_name as actor_name',
        'u.phone_e164 as actor_phone',
      )
      .orderBy('a.created_utc', 'desc')
      .limit(Math.min(200, Math.max(1, params.limit ?? 80)));

    if (params.actionCode && params.actionCode.trim()) {
      q.where('a.action_code', params.actionCode.trim());
    }
    if (params.entityKind && params.entityKind.trim()) {
      q.where('a.entity_kind', params.entityKind.trim());
    }

    const rows = await q;
    return rows.map((r) => ({
      id: mapString(pickCol(r, 'id'), 'id'),
      actorUserId: mapOptionalString(pickCol(r, 'actor_user_id')),
      actorName: mapOptionalString(pickCol(r, 'actor_name')),
      actorPhone: mapOptionalString(pickCol(r, 'actor_phone')),
      entityKind: mapString(pickCol(r, 'entity_kind'), 'entity_kind'),
      entityId: mapString(pickCol(r, 'entity_id'), 'entity_id'),
      actionCode: mapString(pickCol(r, 'action_code'), 'action_code'),
      payloadJson: mapOptionalString(pickCol(r, 'payload_json')),
      createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
    }));
  }
}
