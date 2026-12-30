import type { Knex } from 'knex';
import { assertUuid36, mapNumber, mapOptionalString, newUuid, pickCol } from '../db/rowMapper.js';
import { AuthError } from './otpService.js';
import { recordAdminAudit } from './admin/adminTypes.js';
import { validateBanner } from './bannerValidation.js';
import { mapBanner } from './bannerMapper.js';
import { BannerUploads } from './bannerUpload.js';
import type { BannerAssets, BannerInput } from './bannerTypes.js';
import type { SseHub } from './sseHub.js';

const settingKeys = ['banner_interval_seconds', 'banner_max_active', 'banner_video_max_play_seconds'];
const limits = [[3, 15], [1, 30], [1, 30]];
const assetColumns = (a: BannerAssets) => ({
  media_key: a.mediaKey, small_key: a.smallKey, poster_key: a.posterKey, media_kind: a.mediaKind,
  media_mime: a.mediaMime, media_bytes: a.mediaBytes, width: a.width, height: a.height, duration_ms: a.durationMs,
});
const keys = (r: Record<string, unknown>) => ['media_key', 'small_key', 'poster_key'].map(k => mapOptionalString(pickCol(r, k)));
const istDay = (now: number) => new Date(now + 330 * 60_000).toISOString().slice(0, 10);
export class BannerService {
  readonly uploads: BannerUploads;
  constructor(private db: Knex, env: NodeJS.ProcessEnv, private hub?: SseHub) { this.uploads = new BannerUploads(env); }
  changed() { this.hub?.emitPublicRetail('banner:changed', {}); }
  private async targetVisible(row: ReturnType<typeof mapBanner>, db: Knex | Knex.Transaction) {
    if (row.clickKind === 'shop') {
      return !!await db('shop_store').where({ id: row.clickTarget!, store_kind: 'retail', verify_state: 'verified',
        app_state: 'approved', is_susp: 0 }).andWhere(function () { this.where('sells_products', 1).orWhere('offers_services', 1); }).first();
    }
    if (row.clickKind === 'service_category') return !!await db('service_category').where({ id: row.clickTarget!, is_active: 1 }).first();
    return true;
  }
  async settings() {
    const rows = await this.db('platform_setting').whereIn('setting_key', settingKeys).select('setting_key', 'setting_val');
    const values = new Map(rows.map(r => [String(pickCol(r, 'setting_key')), Number(mapOptionalString(pickCol(r, 'setting_val')))]));
    const n = (i: number, fallback: number) => {
      const value = values.get(settingKeys[i]);
      return value && Number.isInteger(value) && value >= limits[i][0] && value <= limits[i][1] ? value : fallback;
    };
    return { intervalSeconds: n(0, 5), maxActive: n(1, 8), videoMaxSeconds: n(2, 15) };
  }
  async updateSettings(actor: string, values: Record<string, unknown>) {
    const nums = [values.intervalSeconds, values.maxActive, values.videoMaxSeconds];
    if (nums.some((n, i) => typeof n !== 'number' || !Number.isInteger(n) || n < limits[i][0] || n > limits[i][1]))
      throw new AuthError(400, 'INVALID_SETTINGS', 'Invalid banner settings.');
    await this.db.transaction(async trx => {
      for (let i = 0; i < settingKeys.length; i++) {
        const row = await trx('platform_setting').where({ setting_key: settingKeys[i] }).first();
        const data = { setting_val: String(nums[i]), updated_by: actor, updated_utc: new Date() };
        if (row) await trx('platform_setting').where({ setting_key: settingKeys[i] }).update(data);
        else await trx('platform_setting').insert({ id: newUuid(), setting_key: settingKeys[i], ...data });
      }
      await recordAdminAudit(trx, { actorUserId: actor, entityKind: 'banner_settings', entityId: actor, actionCode: 'banner.settings', after: nums });
    });
    this.changed();
  }
  async live(now = Date.now(), db: Knex | Knex.Transaction = this.db) {
    const rows = await db('banner').where({ placement: 'customer_home', is_active: 1 }).whereNull('deleted_utc')
      .orderBy('sort_order').orderBy('created_utc').orderBy('id');
    const candidates = rows.map(r => mapBanner(r, now)).filter(r => r.status === 'live');
    const visible = [];
    for (const item of candidates) if (await this.targetVisible(item, db)) visible.push(item);
    return visible;
  }
  async publicList(cityCode?: string | null) {
    const [all, settings] = await Promise.all([this.live(), this.settings()]);
    const items = all.filter(b => !b.cityCode || b.cityCode === cityCode);
    return { items: items.slice(0, settings.maxActive).map(({ id, kind, mediaUrl, smallUrl, posterUrl, altText, clickKind, clickTarget, durationMs }) =>
      ({ id, kind, mediaUrl, smallUrl, posterUrl, altText, clickKind, clickTarget, durationMs })), ...settings };
  }
  async adminList(status = 'all', page = 1, limit = 20) {
    if (!['all', 'live', 'scheduled', 'expired', 'inactive', 'deleted'].includes(status) ||
        !Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100)
      throw new AuthError(400, 'INVALID_PAGE', 'Invalid banner page.');
    const rows = await this.db('banner').orderBy('sort_order').orderBy('created_utc').orderBy('id');
    const all = rows.map(r => mapBanner(r));
    const filtered = all.filter(b => status === 'all' || b.status === status);
    const selected = filtered.slice((page - 1) * limit, page * limit);
    const stats = selected.length ? await this.db('banner_stat_day').whereIn('banner_id', selected.map(b => b.id))
      .select('banner_id', 'day_ist', 'impressions', 'clicks').orderBy('day_ist', 'desc') : [];
    const byId = new Map<string, Array<{ day: string; views: number; clicks: number }>>();
    for (const row of stats) {
      const id = String(pickCol(row, 'banner_id')).trim();
      const list = byId.get(id) || [];
      list.push({ day: String(pickCol(row, 'day_ist')), views: mapNumber(pickCol(row, 'impressions'), 'impressions'), clicks: mapNumber(pickCol(row, 'clicks'), 'clicks') });
      byId.set(id, list);
    }
    const items = selected.map(banner => {
      const days = byId.get(banner.id) || [];
      const views = days.reduce((s, d) => s + d.views, 0), clicks = days.reduce((s, d) => s + d.clicks, 0);
      const cutoff = istDay(Date.now() - 29 * 86400_000);
      return { ...banner, views, clicks, ctr: views ? clicks / views * 100 : 0, days: days.filter(d => d.day >= cutoff) };
    });
    return { items, settings: await this.settings(), liveCount: (await this.live()).length,
      total: filtered.length, page, limit, orderedIds: all.filter(b => b.status !== 'deleted').map(b => b.id) };
  }
  async save(actor: string, raw: Partial<BannerInput>, assets?: BannerAssets, rawId?: string) {
    const id = rawId ? assertUuid36(rawId) : newUuid();
    let oldKeys: Array<string | null> = [];
    try {
      const fields = await validateBanner(this.db, raw);
      if (!rawId && !assets) throw new AuthError(400, 'MEDIA_REQUIRED', 'Media is required.');
      await this.db.transaction(async trx => {
        const before = rawId ? await trx('banner').where({ id }).whereNull('deleted_utc').forUpdate().first() : null;
        if (rawId && !before) throw new AuthError(404, 'NOT_FOUND', 'Banner not found.');
        if (before && assets) oldKeys = keys(before);
        const data = { ...fields, ...(assets ? assetColumns(assets) : {}), updated_utc: new Date() };
        if (rawId) await trx('banner').where({ id }).update(data);
        else await trx('banner').insert({ id, ...data, placement: 'customer_home', created_by: actor, created_utc: new Date() });
        await recordAdminAudit(trx, { actorUserId: actor, entityKind: 'banner', entityId: id,
          actionCode: rawId ? 'banner.update' : 'banner.create', before: before ? mapBanner(before) : null, after: fields });
      });
    } catch (err) {
      if (assets) await this.uploads.remove([assets.mediaKey, assets.smallKey, assets.posterKey]);
      throw err;
    }
    await this.uploads.remove(oldKeys);
    this.changed();
    return { id };
  }
  async reorder(actor: string, ids: unknown) {
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length)
      throw new AuthError(400, 'INVALID_ORDER', 'Provide each banner once.');
    const clean = ids.map(id => assertUuid36(id));
    await this.db.transaction(async trx => {
      const rows = await trx('banner').whereNull('deleted_utc').select('id').forUpdate();
      const existing = new Set(rows.map(r => String(pickCol(r, 'id')).trim()));
      if (existing.size !== clean.length || clean.some(id => !existing.has(id))) throw new AuthError(400, 'INVALID_ORDER', 'Provide the full banner order.');
      for (let i = 0; i < clean.length; i++) await trx('banner').where({ id: clean[i] }).update({ sort_order: i, updated_utc: new Date() });
      await recordAdminAudit(trx, { actorUserId: actor, entityKind: 'banner', entityId: actor, actionCode: 'banner.reorder', after: clean });
    });
    this.changed();
  }
  async remove(actor: string, rawId: string, permanent: boolean) {
    const id = assertUuid36(rawId);
    let removeKeys: Array<string | null> = [];
    await this.db.transaction(async trx => {
      const row = await trx('banner').where({ id }).forUpdate().first();
      if (!row) throw new AuthError(404, 'NOT_FOUND', 'Banner not found.');
      if (permanent) {
        removeKeys = keys(row);
        await trx('banner_stat_day').where({ banner_id: id }).delete();
        await trx('banner').where({ id }).delete();
      } else await trx('banner').where({ id }).update({ deleted_utc: new Date(), is_active: 0, updated_utc: new Date() });
      await recordAdminAudit(trx, { actorUserId: actor, entityKind: 'banner', entityId: id,
        actionCode: permanent ? 'banner.purge' : 'banner.delete', before: mapBanner(row) });
    });
    await this.uploads.remove(removeKeys); this.changed();
  }
  async count(rawId: string, event: 'view' | 'click') {
    let id: string;
    try { id = assertUuid36(rawId); } catch { return; }
    const now = Date.now();
    await this.db.transaction(async trx => {
      const row = await trx('banner').where({ id }).forUpdate().first();
      if (!row || mapBanner(row, now).status !== 'live' || !await this.targetVisible(mapBanner(row, now), trx)) return;
      const day = istDay(now), column = event === 'view' ? 'impressions' : 'clicks';
      const exists = await trx('banner_stat_day').where({ banner_id: id, day_ist: day }).first();
      if (exists) await trx('banner_stat_day').where({ banner_id: id, day_ist: day }).increment(column, 1);
      else await trx('banner_stat_day').insert({ id: newUuid(), banner_id: id, day_ist: day, impressions: event === 'view' ? 1 : 0, clicks: event === 'click' ? 1 : 0 });
    });
  }
}
