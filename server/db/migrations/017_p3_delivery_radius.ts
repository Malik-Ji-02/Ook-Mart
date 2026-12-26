import type { Knex } from 'knex';
import { checkConstraint, intCol } from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('shop_store', (t) => {
    intCol(t, 'deliv_rad_m').defaultTo(5000);
    checkConstraint(t, 'ck_shp_rad_m', 'deliv_rad_m >= 500 AND deliv_rad_m <= 50000');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('shop_store', (t) => {
    t.dropChecks(['ck_shp_rad_m']);
    t.dropColumn('deliv_rad_m');
  });
}
