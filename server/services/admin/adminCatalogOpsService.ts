import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  mapFlag,
  mapNumber,
  mapOptionalString,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
  toDbString,
} from '../../db/rowMapper.js';
import { AuthError } from '../otpService.js';
import { assertAdminReason, assertRecentReauth, buildCsvExport, type PageQuery, recordAdminAudit } from './adminTypes.js';

export class AdminCatalogOpsService {
  constructor(private readonly db: Knex) {}

  async listCatalog(query: PageQuery & { verifyState?: string }) {
    const rows = await this.db('global_catalog')
      .select('id', 'brand_name', 'item_name', 'pack_qty', 'pack_unit', 'hsn_code', 'gst_bps', 'verify_state', 'barcode_ean')
      .orderBy('item_name', 'asc');
    const needle = query.q.toLowerCase();
    const mapped = rows
      .map((r) => ({
        id: mapString(pickCol(r, 'id'), 'id'),
        brand: mapString(pickCol(r, 'brand_name'), 'brand_name'),
        itemName: mapString(pickCol(r, 'item_name'), 'item_name'),
        packQty: mapString(pickCol(r, 'pack_qty'), 'pack_qty'),
        packUnit: mapString(pickCol(r, 'pack_unit'), 'pack_unit'),
        hsnCode: mapOptionalString(pickCol(r, 'hsn_code')),
        gstBps: pickCol(r, 'gst_bps') != null ? mapNumber(pickCol(r, 'gst_bps'), 'gst_bps', { isInteger: true }) : null,
        verifyState: mapString(pickCol(r, 'verify_state'), 'verify_state'),
        barcodeEan: mapOptionalString(pickCol(r, 'barcode_ean')),
      }))
      .filter((c) => {
        if (query.verifyState && c.verifyState !== query.verifyState) return false;
        if (needle && !`${c.id} ${c.brand} ${c.itemName} ${c.hsnCode || ''} ${c.barcodeEan || ''}`.toLowerCase().includes(needle)) return false;
        return true;
      });
    return { items: mapped.slice(query.offset, query.offset + query.limit), total: mapped.length, page: query.page, limit: query.limit };
  }

  async updateCatalogItem(
    adminUserId: string,
    catItemId: string,
    patch: { brand?: unknown; itemName?: unknown; hsnCode?: unknown; gstBps?: unknown; verifyState?: unknown },
  ) {
    return withTransaction(this.db, async (trx) => {
      const c = await trx('global_catalog').where({ id: catItemId }).first();
      if (!c) throw new AuthError(404, 'CATALOG_NOT_FOUND', 'Catalog item not found.');
      const next: Record<string, unknown> = {};
      if (typeof patch.brand === 'string' && patch.brand.trim()) next.brand_name = patch.brand.trim().slice(0, 80);
      if (typeof patch.itemName === 'string' && patch.itemName.trim()) next.item_name = patch.itemName.trim().slice(0, 120);
      if (patch.hsnCode !== undefined) next.hsn_code = toDbString(typeof patch.hsnCode === 'string' ? patch.hsnCode.trim() : null);
      if (patch.gstBps !== undefined) {
        const bps = Number(patch.gstBps);
        if (!Number.isInteger(bps) || bps < 0 || bps > 2800) throw new AuthError(400, 'INVALID_GST_BPS', 'GST bps must be 0–2800.');
        next.gst_bps = bps;
      }
      if (patch.verifyState === 'ai_generated' || patch.verifyState === 'shopkeeper_confirmed' || patch.verifyState === 'admin_verified') {
        next.verify_state = patch.verifyState;
      }
      if (Object.keys(next).length > 0) {
        await trx('global_catalog').where({ id: catItemId }).update(next);
      }
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'global_catalog',
        entityId: catItemId,
        actionCode: 'admin.catalog_edit',
        before: { hsnCode: c.hsn_code, gstBps: c.gst_bps, verifyState: c.verify_state },
        after: next,
      });
      return { updated: true };
    });
  }

  async listEnrichmentJobs(query: PageQuery & { jobState?: string }) {
    const rows = await this.db('cat_enrich_job as j')
      .leftJoin('global_catalog as c', 'j.cat_item_id', 'c.id')
      .select('j.id', 'j.cat_item_id', 'j.job_state', 'j.attempts', 'j.last_error', 'j.created_utc', 'c.brand_name', 'c.item_name')
      .orderBy('j.created_utc', 'desc');
    const mapped = rows
      .map((r) => ({
        id: mapString(pickCol(r, 'id'), 'id'),
        catItemId: mapString(pickCol(r, 'cat_item_id'), 'cat_item_id'),
        jobState: mapString(pickCol(r, 'job_state'), 'job_state'),
        attempts: mapNumber(pickCol(r, 'attempts'), 'attempts', { isInteger: true }),
        errMsg: mapOptionalString(pickCol(r, 'last_error')),
        brand: mapOptionalString(pickCol(r, 'brand_name')) || '—',
        itemName: mapOptionalString(pickCol(r, 'item_name')) || '—',
        createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
      }))
      .filter((j) => (!query.jobState || j.jobState === query.jobState));
    return { items: mapped.slice(query.offset, query.offset + query.limit), total: mapped.length, page: query.page, limit: query.limit };
  }

  async retryEnrichmentJob(adminUserId: string, jobId: string) {
    return withTransaction(this.db, async (trx) => {
      const j = await trx('cat_enrich_job').where({ id: jobId }).first();
      if (!j) throw new AuthError(404, 'JOB_NOT_FOUND', 'Enrichment job not found.');
      await trx('cat_enrich_job').where({ id: jobId }).update({ job_state: 'pending', last_error: null, updated_utc: new Date() });
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'cat_enrich_job',
        entityId: jobId,
        actionCode: 'admin.enrich_retry',
      });
      return { queued: true };
    });
  }

  async listWholesaleOrders(query: PageQuery & { orderState?: string }) {
    const rows = await this.db('ws_order as o')
      .leftJoin('shop_store as ws', 'o.ws_shop_id', 'ws.id')
      .leftJoin('shop_store as ret', 'o.buyer_shop_id', 'ret.id')
      .select('o.id', 'o.order_no', 'o.inv_no', 'o.ws_state', 'o.total_paise', 'o.paid_utc', 'o.created_utc', 'ws.store_name as ws_name', 'ret.store_name as retail_name')
      .orderBy('o.created_utc', query.sortDir);
    const mapped = rows
      .map((r) => ({
        id: mapString(pickCol(r, 'id'), 'id'),
        orderNo: mapOptionalString(pickCol(r, 'order_no')),
        invNo: mapOptionalString(pickCol(r, 'inv_no')),
        orderState: mapString(pickCol(r, 'ws_state'), 'ws_state'),
        totalPaise: mapNumber(pickCol(r, 'total_paise'), 'total_paise', { isInteger: true }),
        isPaid: pickCol(r, 'paid_utc') != null,
        wsName: mapOptionalString(pickCol(r, 'ws_name')) || '—',
        retailName: mapOptionalString(pickCol(r, 'retail_name')) || '—',
        createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
      }))
      .filter((o) => (!query.orderState || o.orderState === query.orderState));
    return { items: mapped.slice(query.offset, query.offset + query.limit), total: mapped.length, page: query.page, limit: query.limit };
  }

  async listTickets(query: PageQuery & { ticketState?: string }) {
    const rows = await this.db('support_ticket as t')
      .leftJoin('app_user as u', 't.user_id', 'u.id')
      .select('t.id', 't.user_id', 't.role_code', 't.bill_id', 't.subject', 't.detail', 't.ticket_state', 't.admin_note', 't.created_utc', 'u.full_name', 'u.phone_e164')
      .orderBy('t.created_utc', 'desc');
    const needle = query.q.toLowerCase();
    const mapped = rows
      .map((r) => ({
        id: mapString(pickCol(r, 'id'), 'id'),
        userId: mapString(pickCol(r, 'user_id'), 'user_id'),
        userName: mapOptionalString(pickCol(r, 'full_name')) || '—',
        userPhone: mapOptionalString(pickCol(r, 'phone_e164')) || '—',
        roleCode: mapString(pickCol(r, 'role_code'), 'role_code'),
        billId: mapOptionalString(pickCol(r, 'bill_id')),
        subject: mapString(pickCol(r, 'subject'), 'subject'),
        detail: mapOptionalString(pickCol(r, 'detail')),
        ticketState: mapString(pickCol(r, 'ticket_state'), 'ticket_state'),
        adminNote: mapOptionalString(pickCol(r, 'admin_note')),
        createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
      }))
      .filter((t) => {
        if (query.ticketState && t.ticketState !== query.ticketState) return false;
        if (needle && !`${t.subject} ${t.userName} ${t.userPhone}`.toLowerCase().includes(needle)) return false;
        return true;
      });
    return { items: mapped.slice(query.offset, query.offset + query.limit), total: mapped.length, page: query.page, limit: query.limit };
  }

  async updateTicket(adminUserId: string, ticketId: string, patch: { ticketState?: unknown; adminNote?: unknown }) {
    const valid = ['open', 'in_progress', 'resolved', 'closed'];
    return withTransaction(this.db, async (trx) => {
      const t = await trx('support_ticket').where({ id: ticketId }).first();
      if (!t) throw new AuthError(404, 'TICKET_NOT_FOUND', 'Support ticket not found.');
      const next: Record<string, unknown> = { updated_utc: new Date(), resolved_by: adminUserId };
      if (typeof patch.ticketState === 'string' && valid.includes(patch.ticketState)) next.ticket_state = patch.ticketState;
      if (typeof patch.adminNote === 'string') next.admin_note = toDbString(patch.adminNote.trim().slice(0, 1000));
      await trx('support_ticket').where({ id: ticketId }).update(next);
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'support_ticket',
        entityId: ticketId,
        actionCode: 'admin.ticket_update',
        after: next,
      });
      return { updated: true };
    });
  }

  async getSettings(env: NodeJS.ProcessEnv = process.env, conn: Knex | Knex.Transaction = this.db) {
    const rows = await conn('platform_setting').select('setting_key', 'setting_val', 'updated_utc');
    const dbMap: Record<string, string | null> = {};
    for (const r of rows) {
      dbMap[mapString(pickCol(r, 'setting_key'), 'setting_key')] = mapOptionalString(pickCol(r, 'setting_val'));
    }
    return {
      centerLat: Number(dbMap.center_lat ?? env.SEED_CENTER_LAT ?? 29.3885),
      centerLng: Number(dbMap.center_lng ?? env.SEED_CENTER_LNG ?? 76.9652),
      serviceRadiusKm: Number(dbMap.service_radius_km ?? env.SERVICE_AREA_RADIUS_KM ?? 15),
      cityCode: dbMap.city_code ?? env.SEED_CITY_CODE ?? 'panipat_in',
      defaultDelivRadiusKm: Number(dbMap.default_deliv_radius_km ?? 5),
      adsKillSwitch: dbMap.ads_kill_switch === 'true',
    };
  }

  async updateSettings(adminUserId: string, patch: Record<string, unknown>) {
    await assertRecentReauth(this.db, adminUserId);
    const reason = assertAdminReason(patch.reason);
    const entries: Array<[string, string]> = [];
    if (patch.centerLat !== undefined) entries.push(['center_lat', String(Number(patch.centerLat))]);
    if (patch.centerLng !== undefined) entries.push(['center_lng', String(Number(patch.centerLng))]);
    if (patch.serviceRadiusKm !== undefined) entries.push(['service_radius_km', String(Number(patch.serviceRadiusKm))]);
    if (typeof patch.cityCode === 'string' && patch.cityCode.trim()) entries.push(['city_code', patch.cityCode.trim()]);
    if (patch.defaultDelivRadiusKm !== undefined) entries.push(['default_deliv_radius_km', String(Number(patch.defaultDelivRadiusKm))]);
    if (typeof patch.adsKillSwitch === 'boolean') entries.push(['ads_kill_switch', String(patch.adsKillSwitch)]);

    return withTransaction(this.db, async (trx) => {
      const now = new Date();
      for (const [k, v] of entries) {
        const existing = await trx('platform_setting').where({ setting_key: k }).first();
        if (existing) {
          await trx('platform_setting').where({ setting_key: k }).update({ setting_val: v, updated_by: adminUserId, updated_utc: now });
        } else {
          await trx('platform_setting').insert({ id: newUuid(), setting_key: k, setting_val: v, updated_by: adminUserId, updated_utc: now });
        }
      }
      await recordAdminAudit(trx, {
        actorUserId: adminUserId,
        entityKind: 'platform_setting',
        entityId: '00000000-0000-0000-0000-000000000000',
        actionCode: 'admin.settings_update',
        reason,
        after: Object.fromEntries(entries),
      });
      return this.getSettings(process.env, trx);
    });
  }

  async exportCsv(adminUserId: string, resource: string, rows: Array<Record<string, unknown>>, columns: string[]) {
    await recordAdminAudit(this.db, {
      actorUserId: adminUserId,
      entityKind: resource,
      entityId: '00000000-0000-0000-0000-000000000000',
      actionCode: 'admin.csv_export',
      after: { resource, rowCount: Math.min(rows.length, 10000) },
    });
    return buildCsvExport(rows, columns);
  }
}
