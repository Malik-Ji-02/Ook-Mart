import type { Knex } from 'knex';
import {
  bigText,
  checkConstraint,
  fkRef,
  id,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('platform_setting', (t) => {
    id(t, 'pset', 'id', { primary: true });
    str(t, 'setting_key', 80);
    bigText(t, 'setting_val', { nullable: true });
    id(t, 'pset', 'updated_by', { nullable: true });
    utcTimestamp(t, knex, 'updated_utc');
    t.unique(['setting_key'], { indexName: 'uq_pset_key' });
    fkRef(t, 'updated_by', 'app_user', 'id', 'fk_pset_upd');
    t.index(['updated_by'], 'ix_pset_upd');
  });

  await knex.schema.createTable('support_ticket', (t) => {
    id(t, 'stkt', 'id', { primary: true });
    id(t, 'stkt', 'user_id');
    str(t, 'role_code', 24);
    id(t, 'stkt', 'bill_id', { nullable: true });
    str(t, 'subject', 140);
    bigText(t, 'detail', { nullable: true });
    str(t, 'ticket_state', 24).defaultTo('open');
    bigText(t, 'admin_note', { nullable: true });
    id(t, 'stkt', 'resolved_by', { nullable: true });
    utcTimestamp(t, knex, 'created_utc');
    utcTimestamp(t, knex, 'updated_utc');
    fkRef(t, 'user_id', 'app_user', 'id', 'fk_stkt_user');
    fkRef(t, 'resolved_by', 'app_user', 'id', 'fk_stkt_res');
    t.index(['user_id'], 'ix_stkt_user');
    t.index(['resolved_by'], 'ix_stkt_res');
    t.index(['ticket_state'], 'ix_stkt_state');
    checkConstraint(t, 'ck_stkt_state', "ticket_state IN ('open', 'in_progress', 'resolved', 'closed')");
  });

  await knex.schema.alterTable('app_user', (t) => {
    str(t, 'susp_reason', 240, { nullable: true });
    utcTimestamp(t, knex, 'susp_utc', { nullable: true });
    utcTimestamp(t, knex, 'deact_utc', { nullable: true });
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('app_user', (t) => {
    t.dropColumn('deact_utc');
    t.dropColumn('susp_utc');
    t.dropColumn('susp_reason');
  });
  await knex.schema.dropTableIfExists('support_ticket');
  await knex.schema.dropTableIfExists('platform_setting');
}
