import type { Knex } from 'knex';
import {
  bigText,
  bps,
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
  await knex.schema.createTable('global_catalog', (t) => {
    id(t, 'gct', 'id', { primary: true });
    str(t, 'barcode_ean', 32, { nullable: true });
    str(t, 'item_name', 160);
    str(t, 'brand_name', 120);
    str(t, 'pack_qty', 32);
    str(t, 'pack_unit', 24);
    str(t, 'norm_name', 160);
    str(t, 'norm_brand', 120);
    str(t, 'norm_qty', 32);
    str(t, 'norm_unit', 24);
    str(t, 'verify_state', 24);
    str(t, 'category_code', 48, { nullable: true });
    str(t, 'hsn_code', 12, { nullable: true });
    bps(t, 'gst_bps', { defaultZero: true });
    str(t, 'fssai_code', 14, { nullable: true });
    str(t, 'mfg_name', 160, { nullable: true });
    bigText(t, 'cert_json', { nullable: true });
    bigText(t, 'ingred_json', { nullable: true });
    bigText(t, 'qual_evidence', { nullable: true });
    str(t, 'source_ref', 240, { nullable: true });
    bigText(t, 'ground_html', { nullable: true });
    str(t, 'enrich_src', 24, { nullable: true });
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    checkConstraint(
      t,
      'ck_gcat_vstate',
      "verify_state IN ('ai_generated', 'shopkeeper_confirmed', 'admin_verified')",
    );
    t.unique(['barcode_ean'], { indexName: 'uq_gcat_ean' });
    t.unique(['norm_brand', 'norm_name', 'norm_qty', 'norm_unit'], { indexName: 'uq_gcat_norm' });
    t.index(['norm_name'], 'ix_gcat_name');
  });

  await knex.schema.createTable('shop_inventory', (t) => {
    id(t, 'inv', 'id', { primary: true });
    id(t, 'inv', 'shop_id');
    id(t, 'inv', 'cat_item_id');
    money(t, 'mrp_paise');
    money(t, 'sell_paise');
    intCol(t, 'stock_qty', { defaultZero: true });
    intCol(t, 'resv_qty', { defaultZero: true });
    intCol(t, 'low_thresh', { defaultZero: true });
    flag(t, 'inv', 'hsn_conf', false);
    bps(t, 'gst_bps_ovrd', { nullable: true });
    flag(t, 'inv', 'is_active', true);
    utcTimestamp(t, knex, 'updated_utc', { defaultNow: true });
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_inv_shop');
    fkRef(t, 'cat_item_id', 'global_catalog', 'id', 'fk_inv_cat');
    checkConstraint(t, 'ck_inv_mrp', 'mrp_paise > 0');
    checkConstraint(t, 'ck_inv_sell', 'sell_paise > 0 AND sell_paise <= mrp_paise');
    checkConstraint(t, 'ck_inv_stock', 'stock_qty >= 0');
    checkConstraint(t, 'ck_inv_resv', 'resv_qty >= 0');
    t.unique(['shop_id', 'cat_item_id'], { indexName: 'uq_inv_shop_cat' });
    t.index(['shop_id', 'is_active'], 'ix_inv_shop');
    t.index(['cat_item_id'], 'ix_inv_cat');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('shop_inventory');
  await knex.schema.dropTableIfExists('global_catalog');
}
