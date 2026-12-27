import type { Knex } from 'knex';
import { fkRef, id, str } from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('global_catalog', (t) => {
    str(t, 'img_key', 160, { nullable: true });
    str(t, 'img_thumb', 160, { nullable: true });
    str(t, 'img_status', 24).defaultTo('none');
    id(t, 'gcat', 'img_by_shop', { nullable: true });
    fkRef(t, 'img_by_shop', 'shop_store', 'id', 'fk_gcat_img_shop');
    str(t, 'img_reject_rsn', 240, { nullable: true });
    t.index(['img_by_shop'], 'idx_gcat_img_shop');
  });

  await knex.schema.alterTable('shop_inventory', (t) => {
    str(t, 'img_key', 160, { nullable: true });
    str(t, 'img_thumb', 160, { nullable: true });
    str(t, 'img_status', 24).defaultTo('none');
    str(t, 'img_reject_rsn', 240, { nullable: true });
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('shop_inventory', (t) => {
    t.dropColumns('img_key', 'img_thumb', 'img_status', 'img_reject_rsn');
  });

  await knex.schema.alterTable('global_catalog', (t) => {
    t.dropIndex(['img_by_shop'], 'idx_gcat_img_shop');
    t.dropForeign(['img_by_shop'], 'fk_gcat_img_shop');
    t.dropColumns('img_key', 'img_thumb', 'img_status', 'img_by_shop', 'img_reject_rsn');
  });
}
