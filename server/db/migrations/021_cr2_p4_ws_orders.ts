import type { Knex } from 'knex';
import { checkConstraint, str } from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('ws_order', (t) => {
    str(t, 'fulfill_mode', 16).defaultTo('delivery');
    str(t, 'order_kind', 16).defaultTo('online');
    checkConstraint(t, 'ck_wso_fulfill', "fulfill_mode IN ('delivery', 'pickup')");
    checkConstraint(t, 'ck_wso_kind', "order_kind IN ('online', 'counter', 'raw')");
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('ws_order', (t) => {
    t.dropChecks('ck_wso_fulfill');
    t.dropChecks('ck_wso_kind');
    t.dropColumns('fulfill_mode', 'order_kind');
  });
}
