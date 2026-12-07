import type { Knex } from 'knex';
import {
  checkConstraint,
  fkRef,
  flag,
  id,
  latLng,
  money,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('driver_profile', (t) => {
    id(t, 'drv', 'id', { primary: true });
    id(t, 'drv', 'user_id');
    str(t, 'veh_kind', 24);
    str(t, 'veh_reg_no', 24);
    str(t, 'kyc_state', 16);
    flag(t, 'drv', 'is_approved', false);
    flag(t, 'drv', 'is_online', false);
    latLng(t, 'last_lat', { nullable: true });
    latLng(t, 'last_lng', { nullable: true });
    utcTimestamp(t, knex, 'last_ping_utc', { nullable: true });
    id(t, 'drv', 'reviewed_by', { nullable: true });
    str(t, 'review_note', 240, { nullable: true });
    fkRef(t, 'user_id', 'app_user', 'id', 'fk_drv_user');
    fkRef(t, 'reviewed_by', 'app_user', 'id', 'fk_drv_rev');
    checkConstraint(t, 'ck_drv_kyc', "kyc_state IN ('pending', 'approved', 'rejected')");
    checkConstraint(t, 'ck_drv_onl_app', 'is_online = 0 OR is_approved = 1');
    t.unique(['user_id'], { indexName: 'uq_drv_user' });
    t.index(['is_online', 'is_approved', 'last_lat', 'last_lng'], 'ix_drv_geo');
    t.index(['reviewed_by'], 'ix_drv_rev');
  });

  await knex.schema.createTable('driver_doc', (t) => {
    id(t, 'ddc', 'id', { primary: true });
    id(t, 'ddc', 'driver_id');
    str(t, 'doc_kind', 20);
    str(t, 'masked_ref', 32, { nullable: true });
    str(t, 'obj_key', 240);
    utcTimestamp(t, knex, 'expires_utc', { nullable: true });
    str(t, 'verify_state', 16);
    utcTimestamp(t, knex, 'uploaded_utc', { defaultNow: true });
    fkRef(t, 'driver_id', 'driver_profile', 'id', 'fk_ddoc_drv');
    checkConstraint(
      t,
      'ck_ddoc_kind',
      "doc_kind IN ('dl', 'rc', 'insurance', 'pan_mask', 'aadhaar_mask')",
    );
    checkConstraint(t, 'ck_ddoc_vstate', "verify_state IN ('pending', 'approved', 'rejected')");
    t.index(['driver_id', 'doc_kind'], 'ix_ddoc_drv');
  });

  await knex.schema.createTable('delivery_job', (t) => {
    id(t, 'djb', 'id', { primary: true });
    id(t, 'djb', 'bill_id');
    id(t, 'djb', 'shop_id');
    id(t, 'djb', 'driver_id', { nullable: true });
    str(t, 'deliv_mode', 12);
    str(t, 'deliv_state', 20);
    money(t, 'fee_paise', { defaultZero: true });
    utcTimestamp(t, knex, 'eta_utc', { nullable: true });
    utcTimestamp(t, knex, 'max_due_utc', { nullable: true });
    latLng(t, 'drop_lat');
    latLng(t, 'drop_lng');
    str(t, 'drop_addr', 240);
    utcTimestamp(t, knex, 'assigned_utc', { nullable: true });
    utcTimestamp(t, knex, 'picked_utc', { nullable: true });
    utcTimestamp(t, knex, 'delivered_utc', { nullable: true });
    fkRef(t, 'bill_id', 'bill_doc', 'id', 'fk_djob_bill');
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_djob_shop');
    fkRef(t, 'driver_id', 'driver_profile', 'id', 'fk_djob_drv');
    checkConstraint(t, 'ck_djob_mode', "deliv_mode IN ('own', 'platform')");
    checkConstraint(
      t,
      'ck_djob_state',
      "deliv_state IN ('requested', 'broadcasting', 'assigned', 'picked_up', 'delivered', 'cancelled')",
    );
    t.unique(['bill_id'], { indexName: 'uq_djob_bill' });
    t.index(['shop_id'], 'ix_djob_shop');
    t.index(['deliv_state', 'deliv_mode'], 'ix_djob_state');
    t.index(['driver_id', 'deliv_state'], 'ix_djob_drv');
  });

  await knex.schema.createTable('driver_loc_ping', (t) => {
    id(t, 'dlp', 'id', { primary: true });
    id(t, 'dlp', 'driver_id');
    id(t, 'dlp', 'deliv_job_id');
    latLng(t, 'lat_dec');
    latLng(t, 'lng_dec');
    utcTimestamp(t, knex, 'ping_utc', { defaultNow: true });
    fkRef(t, 'driver_id', 'driver_profile', 'id', 'fk_dloc_drv');
    fkRef(t, 'deliv_job_id', 'delivery_job', 'id', 'fk_dloc_job');
    t.index(['deliv_job_id', 'ping_utc'], 'ix_dloc_job');
    t.index(['driver_id'], 'ix_dloc_drv');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('driver_loc_ping');
  await knex.schema.dropTableIfExists('delivery_job');
  await knex.schema.dropTableIfExists('driver_doc');
  await knex.schema.dropTableIfExists('driver_profile');
}
