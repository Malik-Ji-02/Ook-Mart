import type { Knex } from 'knex';
import {
  bigText,
  checkConstraint,
  fkRef,
  flag,
  id,
  intCol,
  money,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('ALTER TABLE delivery_job DROP CONSTRAINT ck_djob_state');
  await knex.schema.alterTable('delivery_job', (t) => {
    str(t, 'deliv_code_hash', 128, { nullable: true });
    str(t, 'deliv_code_enc', 128, { nullable: true });
    intCol(t, 'code_attempts', { defaultZero: true });
    flag(t, 'djb', 'code_locked', false);
    intCol(t, 'ring_level', { defaultZero: true });
    utcTimestamp(t, knex, 'ring_exp_utc', { nullable: true });
    str(t, 'cancel_reason', 240, { nullable: true });
    str(t, 'refund_note', 240, { nullable: true });
    checkConstraint(
      t,
      'ck_djob_state',
      "deliv_state IN ('requested', 'broadcasting', 'assigned', 'picked_up', 'delivered', 'cancelled', 'failed')",
    );
  });

  await knex.schema.createTable('dispatch_offer', (t) => {
    id(t, 'dof', 'id', { primary: true });
    id(t, 'dof', 'job_id');
    id(t, 'dof', 'driver_id');
    str(t, 'offer_state', 16);
    intCol(t, 'ring_idx', { defaultZero: true });
    intCol(t, 'dist_meters', { defaultZero: true });
    utcTimestamp(t, knex, 'offered_utc', { defaultNow: true });
    utcTimestamp(t, knex, 'expires_utc');
    utcTimestamp(t, knex, 'responded_utc', { nullable: true });
    fkRef(t, 'job_id', 'delivery_job', 'id', 'fk_doff_job');
    fkRef(t, 'driver_id', 'driver_profile', 'id', 'fk_doff_drv');
    checkConstraint(
      t,
      'ck_doff_state',
      "offer_state IN ('offered', 'accepted', 'declined', 'expired')",
    );
    t.unique(['job_id', 'driver_id'], { indexName: 'uq_doff_job_drv' });
    t.index(['job_id', 'offer_state'], 'ix_doff_job');
    t.index(['driver_id', 'offer_state'], 'ix_doff_drv');
  });

  await knex.schema.createTable('dispatch_event', (t) => {
    id(t, 'dev', 'id', { primary: true });
    id(t, 'dev', 'job_id');
    id(t, 'dev', 'driver_id', { nullable: true });
    str(t, 'event_kind', 32);
    intCol(t, 'ring_idx', { defaultZero: true });
    intCol(t, 'eta_est_min', { nullable: true });
    intCol(t, 'actual_min', { nullable: true });
    bigText(t, 'meta_json', { nullable: true });
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    fkRef(t, 'job_id', 'delivery_job', 'id', 'fk_dev_job');
    fkRef(t, 'driver_id', 'driver_profile', 'id', 'fk_dev_drv');
    t.index(['job_id', 'created_utc'], 'ix_dev_job');
    t.index(['driver_id'], 'ix_dev_drv');
  });

  await knex.schema.createTable('driver_ledger', (t) => {
    id(t, 'dlg', 'id', { primary: true });
    id(t, 'dlg', 'job_id');
    id(t, 'dlg', 'driver_id');
    id(t, 'dlg', 'shop_id');
    money(t, 'amount_paise', { defaultZero: true });
    str(t, 'ledger_state', 16);
    utcTimestamp(t, knex, 'settled_utc', { nullable: true });
    id(t, 'dlg', 'settled_by', { nullable: true });
    str(t, 'note', 240, { nullable: true });
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    fkRef(t, 'job_id', 'delivery_job', 'id', 'fk_dlg_job');
    fkRef(t, 'driver_id', 'driver_profile', 'id', 'fk_dlg_drv');
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_dlg_shop');
    fkRef(t, 'settled_by', 'app_user', 'id', 'fk_dlg_by');
    checkConstraint(t, 'ck_dlg_state', "ledger_state IN ('owed', 'settled')");
    t.unique(['job_id'], { indexName: 'uq_dlg_job' });
    t.index(['driver_id', 'ledger_state'], 'ix_dlg_drv');
    t.index(['shop_id', 'ledger_state'], 'ix_dlg_shop');
    t.index(['settled_by'], 'ix_dlg_by');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('driver_ledger');
  await knex.schema.dropTableIfExists('dispatch_event');
  await knex.schema.dropTableIfExists('dispatch_offer');

  await knex('delivery_job').where({ deliv_state: 'failed' }).update({ deliv_state: 'cancelled' });
  await knex.raw('ALTER TABLE delivery_job DROP CONSTRAINT ck_djob_state');
  await knex.schema.alterTable('delivery_job', (t) => {
    t.dropColumn('refund_note');
    t.dropColumn('cancel_reason');
    t.dropColumn('ring_exp_utc');
    t.dropColumn('ring_level');
    t.dropColumn('code_locked');
    t.dropColumn('code_attempts');
    t.dropColumn('deliv_code_enc');
    t.dropColumn('deliv_code_hash');
    checkConstraint(
      t,
      'ck_djob_state',
      "deliv_state IN ('requested', 'broadcasting', 'assigned', 'picked_up', 'delivered', 'cancelled')",
    );
  });
}
