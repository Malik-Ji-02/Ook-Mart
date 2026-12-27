import type { Knex } from 'knex';
import { str } from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('ws_order', (t) => {
    t.setNullable('buyer_shop_id');
    str(t, 'raw_buyer_name', 120, { nullable: true });
    str(t, 'raw_buyer_phone', 24, { nullable: true });
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('ws_order', (t) => {
    t.dropColumns('raw_buyer_name', 'raw_buyer_phone');
  });
}
