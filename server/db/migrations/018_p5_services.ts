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
  await knex.schema.alterTable('shop_store', (t) => {
    flag(t, 'shp', 'sells_products', true);
    flag(t, 'shp', 'offers_services', false);
  });

  await knex.schema.createTable('service_category', (t) => {
    id(t, 'scat', 'id', { primary: true });
    str(t, 'slug', 60);
    str(t, 'name_en', 120);
    str(t, 'name_hi', 120);
    str(t, 'icon_name', 40);
    intCol(t, 'sort_order').defaultTo(0);
    flag(t, 'scat', 'is_active', true);
    t.unique(['slug'], { indexName: 'uq_scat_slug' });
  });

  await knex.schema.createTable('shop_profession', (t) => {
    id(t, 'sprf', 'id', { primary: true });
    id(t, 'sprf', 'shop_id');
    id(t, 'sprf', 'cat_id');
    flag(t, 'sprf', 'is_active', true);
    utcTimestamp(t, knex, 'created_utc');
    t.unique(['shop_id', 'cat_id'], { indexName: 'uq_sprf_shp_cat' });
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_sprf_shp');
    fkRef(t, 'cat_id', 'service_category', 'id', 'fk_sprf_cat');
    t.index(['shop_id'], 'ix_sprf_shp');
    t.index(['cat_id'], 'ix_sprf_cat');
  });

  await knex.schema.createTable('shop_service', (t) => {
    id(t, 'ssvc', 'id', { primary: true });
    id(t, 'ssvc', 'shop_id');
    id(t, 'ssvc', 'cat_id');
    str(t, 'title', 160);
    bigText(t, 'descr_text', { nullable: true });
    money(t, 'price_paise', { nullable: true });
    str(t, 'price_unit', 40, { nullable: true });
    flag(t, 'ssvc', 'is_active', true);
    utcTimestamp(t, knex, 'created_utc');
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_ssvc_shp');
    fkRef(t, 'cat_id', 'service_category', 'id', 'fk_ssvc_cat');
    t.index(['shop_id'], 'ix_ssvc_shp');
    t.index(['cat_id'], 'ix_ssvc_cat');
  });

  await knex.schema.createTable('service_request', (t) => {
    id(t, 'sreq', 'id', { primary: true });
    id(t, 'sreq', 'shop_id');
    id(t, 'sreq', 'cust_user_id');
    id(t, 'sreq', 'service_id', { nullable: true });
    id(t, 'sreq', 'cat_id');
    str(t, 'req_state', 24).defaultTo('requested');
    bigText(t, 'note_text', { nullable: true });
    str(t, 'pref_slot', 80, { nullable: true });
    str(t, 'addr_line', 240, { nullable: true });
    str(t, 'cust_phone', 32, { nullable: true });
    str(t, 'shop_note', 240, { nullable: true });
    utcTimestamp(t, knex, 'created_utc');
    utcTimestamp(t, knex, 'updated_utc');
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_sreq_shp');
    fkRef(t, 'cust_user_id', 'app_user', 'id', 'fk_sreq_cust');
    fkRef(t, 'service_id', 'shop_service', 'id', 'fk_sreq_svc');
    fkRef(t, 'cat_id', 'service_category', 'id', 'fk_sreq_cat');
    t.index(['shop_id'], 'ix_sreq_shp');
    t.index(['cust_user_id'], 'ix_sreq_cust');
    t.index(['service_id'], 'ix_sreq_svc');
    t.index(['cat_id'], 'ix_sreq_cat');
    t.index(['req_state'], 'ix_sreq_state');
    checkConstraint(t, 'ck_sreq_state', "req_state IN ('requested', 'accepted', 'completed', 'cancelled')");
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('service_request');
  await knex.schema.dropTableIfExists('shop_service');
  await knex.schema.dropTableIfExists('shop_profession');
  await knex.schema.dropTableIfExists('service_category');
  await knex.schema.alterTable('shop_store', (t) => {
    t.dropChecks(['ck_shp_sells_products', 'ck_shp_offers_services']);
    t.dropColumn('offers_services');
    t.dropColumn('sells_products');
  });
}
