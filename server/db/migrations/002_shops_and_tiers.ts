import type { Knex } from 'knex';
import {
  bps,
  checkConstraint,
  fixedChar,
  fkRef,
  flag,
  id,
  intCol,
  latLng,
  money,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('shop_store', (t) => {
    id(t, 'shp', 'id', { primary: true });
    id(t, 'shp', 'owner_user_id');
    str(t, 'store_name', 140);
    str(t, 'store_kind', 16);
    str(t, 'bill_cat', 12);
    str(t, 'gstin_code', 15, { nullable: true });
    fixedChar(t, 'shp', 'state_code', 2, { nullable: true });
    str(t, 'fssai_code', 14, { nullable: true });
    str(t, 'verify_state', 16);
    flag(t, 'shp', 'is_open', true);
    flag(t, 'shp', 'is_deliv_now', true);
    flag(t, 'shp', 'own_deliv_only', false);
    money(t, 'min_deliv_fee_paise', { defaultZero: true });
    money(t, 'min_order_paise', { defaultZero: true });
    str(t, 'city_code', 60, { nullable: true });
    str(t, 'addr_line', 240, { nullable: true });
    str(t, 'pincode', 10, { nullable: true });
    latLng(t, 'lat_dec');
    latLng(t, 'lng_dec');
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    utcTimestamp(t, knex, 'updated_utc', { defaultNow: true });
    fkRef(t, 'owner_user_id', 'app_user', 'id', 'fk_shp_owner');
    checkConstraint(t, 'ck_shop_kind', "store_kind IN ('retail', 'wholesale')");
    checkConstraint(t, 'ck_shop_bcat', "bill_cat IN ('local', 'gst')");
    checkConstraint(t, 'ck_shop_vstate', "verify_state IN ('pending', 'verified', 'rejected')");
    t.index(['city_code', 'store_kind', 'is_open', 'lat_dec', 'lng_dec'], 'ix_shop_geo');
    t.index(['owner_user_id'], 'ix_shop_owner');
  });

  await knex.schema.createTable('shop_inv_seq', (t) => {
    id(t, 'seq', 'id', { primary: true });
    id(t, 'seq', 'shop_id');
    str(t, 'fy_code', 6);
    str(t, 'prefix_code', 6);
    intCol(t, 'last_seq', { defaultZero: true });
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_seq_shop');
    checkConstraint(t, 'ck_seq_nonneg', 'last_seq >= 0');
    t.unique(['shop_id', 'fy_code'], { indexName: 'uq_shop_fy' });
  });

  await knex.schema.createTable('shop_tier_cfg', (t) => {
    id(t, 'stc', 'id', { primary: true });
    id(t, 'stc', 'shop_id');
    str(t, 'tier_code', 16);
    intCol(t, 'tier_rank');
    money(t, 'min_spend_paise', { defaultZero: true });
    bps(t, 'disc_bps', { defaultZero: true });
    utcTimestamp(t, knex, 'updated_utc', { defaultNow: true });
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_stc_shop');
    checkConstraint(
      t,
      'ck_stc_tier',
      "tier_code IN ('bronze', 'silver', 'gold', 'diamond', 'platinum')",
    );
    checkConstraint(t, 'ck_stc_rank', 'tier_rank >= 1 AND tier_rank <= 5');
    checkConstraint(t, 'ck_stc_disc', 'disc_bps >= 0 AND disc_bps <= 5000');
    t.unique(['shop_id', 'tier_code'], { indexName: 'uq_shop_tier' });
  });

  await knex.schema.createTable('shop_cust_tier', (t) => {
    id(t, 'sct', 'id', { primary: true });
    id(t, 'sct', 'shop_id');
    id(t, 'sct', 'cust_user_id');
    str(t, 'tier_code', 16);
    money(t, 'total_spend_paise', { defaultZero: true });
    intCol(t, 'points_bal', { defaultZero: true });
    flag(t, 'sct', 'is_manual_ovrd', false);
    str(t, 'ovrd_reason', 200, { nullable: true });
    utcTimestamp(t, knex, 'updated_utc', { defaultNow: true });
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_sct_shop');
    fkRef(t, 'cust_user_id', 'app_user', 'id', 'fk_sct_cust');
    checkConstraint(
      t,
      'ck_sct_tier',
      "tier_code IN ('bronze', 'silver', 'gold', 'diamond', 'platinum')",
    );
    t.unique(['shop_id', 'cust_user_id'], { indexName: 'uq_shop_cust' });
    t.index(['cust_user_id'], 'ix_sct_cust');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('shop_cust_tier');
  await knex.schema.dropTableIfExists('shop_tier_cfg');
  await knex.schema.dropTableIfExists('shop_inv_seq');
  await knex.schema.dropTableIfExists('shop_store');
}
