import type { Knex } from 'knex';
import { checkConstraint, intCol, str } from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('shop_inventory', (t) => {
    str(t, 'selling_unit', 32, { nullable: true });
    intCol(t, 'retail_units_per_unit').defaultTo(1);
    intCol(t, 'min_order_qty').defaultTo(1);
    checkConstraint(t, 'ck_sinv_ret_units', 'retail_units_per_unit >= 1');
    checkConstraint(t, 'ck_sinv_min_ord', 'min_order_qty >= 1');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('shop_inventory', (t) => {
    t.dropChecks('ck_sinv_ret_units');
    t.dropChecks('ck_sinv_min_ord');
    t.dropColumns('selling_unit', 'retail_units_per_unit', 'min_order_qty');
  });
}
