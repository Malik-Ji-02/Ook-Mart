import type { Knex } from 'knex';
import { fkRef, id, utcTimestamp } from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('app_user', (t) => {
    utcTimestamp(t, knex, 'sessions_valid_after', { nullable: true });
  });

  await knex.schema.alterTable('user_credential', (t) => {
    utcTimestamp(t, knex, 'force_reset_utc', { nullable: true });
    id(t, 'ucred', 'force_reset_by', { nullable: true });
    fkRef(t, 'force_reset_by', 'app_user', 'id', 'fk_ucred_fr_by');
    t.index(['force_reset_by'], 'ix_ucred_fr_by');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('user_credential', (t) => {
    t.dropIndex(['force_reset_by'], 'ix_ucred_fr_by');
    t.dropForeign(['force_reset_by'], 'fk_ucred_fr_by');
    t.dropColumn('force_reset_by');
    t.dropColumn('force_reset_utc');
  });

  await knex.schema.alterTable('app_user', (t) => {
    t.dropColumn('sessions_valid_after');
  });
}
