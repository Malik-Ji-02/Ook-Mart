import type { Knex } from 'knex';
import { newUuid } from '../rowMapper.js';
import { checkConstraint, flag, fkRef, id, intCol, money, str, utcTimestamp } from '../columnHelpers.js';

export async function up(db: Knex): Promise<void> {
  if (!(await db.schema.hasTable('banner'))) {
    await db.schema.createTable('banner', (t) => {
      id(t, 'bn', 'id', { primary: true });
      str(t, 'title_internal', 120);
      str(t, 'advertiser_name', 120, { nullable: true });
      str(t, 'notes', 500, { nullable: true });
      str(t, 'placement', 24);
      str(t, 'media_kind', 12);
      str(t, 'media_key', 80);
      str(t, 'small_key', 80, { nullable: true });
      str(t, 'media_mime', 40);
      money(t, 'media_bytes');
      intCol(t, 'width');
      intCol(t, 'height');
      intCol(t, 'duration_ms', { nullable: true });
      str(t, 'poster_key', 80, { nullable: true });
      str(t, 'alt_text', 200);
      str(t, 'click_kind', 20);
      str(t, 'click_target', 500, { nullable: true });
      utcTimestamp(t, db, 'start_utc', { nullable: true });
      utcTimestamp(t, db, 'end_utc', { nullable: true });
      flag(t, 'bn', 'is_active', true);
      intCol(t, 'sort_order', { defaultZero: true });
      id(t, 'bn', 'created_by');
      utcTimestamp(t, db, 'created_utc');
      utcTimestamp(t, db, 'updated_utc');
      utcTimestamp(t, db, 'deleted_utc', { nullable: true });
      fkRef(t, 'created_by', 'app_user', 'id', 'fk_bn_creator');
      checkConstraint(t, 'ck_bn_place', "placement IN ('customer_home')");
      checkConstraint(t, 'ck_bn_media', "media_kind IN ('image', 'video')");
      checkConstraint(t, 'ck_bn_click', "click_kind IN ('none', 'shop', 'service_category', 'search', 'external')");
      checkConstraint(t, 'ck_bn_window', 'start_utc IS NULL OR end_utc IS NULL OR end_utc > start_utc');
      t.index(['placement', 'is_active'], 'ix_bn_active');
      t.index(['created_by'], 'ix_bn_creator');
    });
  }
  if (!(await db.schema.hasTable('banner_stat_day'))) {
    await db.schema.createTable('banner_stat_day', (t) => {
      id(t, 'bns', 'id', { primary: true });
      id(t, 'bns', 'banner_id');
      str(t, 'day_ist', 10);
      money(t, 'impressions', { defaultZero: true });
      money(t, 'clicks', { defaultZero: true });
      fkRef(t, 'banner_id', 'banner', 'id', 'fk_bns_banner');
      t.unique(['banner_id', 'day_ist'], { indexName: 'uq_bns_day' });
      t.index(['banner_id'], 'ix_bns_banner');
    });
  }
  for (const [key, value] of [
    ['banner_interval_seconds', '5'],
    ['banner_max_active', '8'],
    ['banner_video_max_play_seconds', '15'],
  ]) {
    const existing = await db('platform_setting').where({ setting_key: key }).first();
    if (!existing) await db('platform_setting').insert({
      id: newUuid(), setting_key: key, setting_val: value, updated_by: null, updated_utc: new Date(),
    });
  }
}
export async function down(db: Knex): Promise<void> {
  await db.schema.dropTableIfExists('banner_stat_day');
  await db.schema.dropTableIfExists('banner');
}
