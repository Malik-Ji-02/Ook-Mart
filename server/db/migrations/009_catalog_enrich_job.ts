import type { Knex } from 'knex';
import { checkConstraint, fkRef, id, intCol, str, utcTimestamp } from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('cat_enrich_job', (t) => {
    id(t, 'cej', 'id', { primary: true });
    id(t, 'cej', 'cat_item_id');
    str(t, 'job_state', 20);
    str(t, 'provider_name', 32);
    intCol(t, 'attempts', { defaultZero: true });
    str(t, 'last_error', 400, { nullable: true });
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    utcTimestamp(t, knex, 'updated_utc', { defaultNow: true });
    fkRef(t, 'cat_item_id', 'global_catalog', 'id', 'fk_cej_cat');
    checkConstraint(t, 'ck_cej_state', "job_state IN ('pending', 'processing', 'succeeded', 'failed')");
    checkConstraint(t, 'ck_cej_att', 'attempts >= 0');
    t.index(['job_state', 'created_utc'], 'ix_cej_state');
    t.index(['cat_item_id'], 'ix_cej_cat');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('cat_enrich_job');
}
