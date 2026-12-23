import type { Knex } from 'knex';
import {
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
    flag(t, 'shp', 'ws_price_incl_tax', false);
  });

  await knex.raw('ALTER TABLE ws_order DROP CONSTRAINT ck_wso_state');
  await knex.schema.alterTable('ws_order', (t) => {
    str(t, 'buyer_gstin', 15, { nullable: true });
    str(t, 'pos_state_code', 2, { nullable: true });
    money(t, 'taxable_paise', { defaultZero: true });
    money(t, 'cgst_paise', { defaultZero: true });
    money(t, 'sgst_paise', { defaultZero: true });
    money(t, 'igst_paise', { defaultZero: true });
    str(t, 'inv_no', 16, { nullable: true });
    str(t, 'inv_no_key', 64, { nullable: true });
    str(t, 'order_no_key', 64, { nullable: true });
    str(t, 'pay_terms', 60, { nullable: true });
    str(t, 'pay_state', 16).defaultTo('unpaid');
    utcTimestamp(t, knex, 'paid_utc', { nullable: true });
    str(t, 'reject_reason', 240, { nullable: true });
    flag(t, 'wso', 'stock_added', false);
    checkConstraint(
      t,
      'ck_wso_state',
      "ws_state IN ('submitted', 'accepted', 'rejected', 'dispatched', 'delivered', 'cancelled')",
    );
    checkConstraint(t, 'ck_wso_pstate', "pay_state IN ('unpaid', 'paid')");
    t.unique(['inv_no_key'], { indexName: 'uq_wso_inv_key' });
    t.unique(['order_no_key'], { indexName: 'uq_wso_ord_key' });
  });

  await knex.schema.createTable('ws_seq_ctr', (t) => {
    id(t, 'wsq', 'id', { primary: true });
    id(t, 'wsq', 'ws_shop_id');
    str(t, 'fy_code', 6);
    str(t, 'seq_kind', 10);
    intCol(t, 'last_seq', { defaultZero: true });
    fkRef(t, 'ws_shop_id', 'shop_store', 'id', 'fk_wsq_shop');
    checkConstraint(t, 'ck_wsq_kind', "seq_kind IN ('order', 'invoice')");
    t.unique(['ws_shop_id', 'fy_code', 'seq_kind'], { indexName: 'uq_wsq_key' });
    t.index(['ws_shop_id'], 'ix_wsq_shop');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('ws_seq_ctr');

  await knex('ws_order').where({ ws_state: 'rejected' }).update({ ws_state: 'cancelled' });
  await knex.raw('ALTER TABLE ws_order DROP CONSTRAINT ck_wso_state');
  await knex.raw('ALTER TABLE ws_order DROP CONSTRAINT ck_wso_pstate');
  await knex.schema.alterTable('ws_order', (t) => {
    t.dropUnique(['inv_no_key'], 'uq_wso_inv_key');
    t.dropUnique(['order_no_key'], 'uq_wso_ord_key');
    t.dropChecks('ck_wso_stock_added');
    t.dropColumns(
      'buyer_gstin',
      'pos_state_code',
      'taxable_paise',
      'cgst_paise',
      'sgst_paise',
      'igst_paise',
      'inv_no',
      'inv_no_key',
      'order_no_key',
      'pay_terms',
      'pay_state',
      'paid_utc',
      'reject_reason',
      'stock_added',
    );
    checkConstraint(
      t,
      'ck_wso_state',
      "ws_state IN ('submitted', 'accepted', 'dispatched', 'delivered', 'cancelled')",
    );
  });

  await knex.schema.alterTable('shop_store', (t) => {
    t.dropChecks('ck_shp_ws_price_incl_tax');
    t.dropColumn('ws_price_incl_tax');
  });
}
