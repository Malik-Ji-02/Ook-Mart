import type { Knex } from 'knex';
import {
  bps,
  checkConstraint,
  fixedChar,
  fkRef,
  flag,
  id,
  intCol,
  money,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('bill_doc', (t) => {
    id(t, 'bil', 'id', { primary: true });
    str(t, 'bill_no', 16, { nullable: true });
    str(t, 'bill_no_key', 56, { nullable: true });
    id(t, 'bil', 'shop_id');
    id(t, 'bil', 'cust_user_id', { nullable: true });
    str(t, 'cust_phone', 20, { nullable: true });
    str(t, 'bill_cat', 12);
    str(t, 'bill_state', 20);
    str(t, 'fulfill_mode', 16, { nullable: true });
    str(t, 'shop_gstin', 15, { nullable: true });
    fixedChar(t, 'bil', 'pos_state_code', 2, { nullable: true });
    money(t, 'subtotal_paise', { defaultZero: true });
    money(t, 'disc_paise', { defaultZero: true });
    money(t, 'tier_disc_paise', { defaultZero: true });
    money(t, 'deliv_fee_paise', { defaultZero: true });
    money(t, 'taxable_paise', { defaultZero: true });
    money(t, 'cgst_paise', { defaultZero: true });
    money(t, 'sgst_paise', { defaultZero: true });
    money(t, 'igst_paise', { defaultZero: true });
    money(t, 'total_paise', { defaultZero: true });
    flag(t, 'bil', 'is_immutable', false);
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    utcTimestamp(t, knex, 'paid_utc', { nullable: true });
    utcTimestamp(t, knex, 'closed_utc', { nullable: true });
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_bill_shop');
    fkRef(t, 'cust_user_id', 'app_user', 'id', 'fk_bill_cust');
    checkConstraint(t, 'ck_bill_cat', "bill_cat IN ('local', 'gst')");
    checkConstraint(
      t,
      'ck_bill_state',
      "bill_state IN ('draft', 'submitted', 'verified', 'payment_pending', 'paid', 'closed', 'cancelled')",
    );
    t.unique(['bill_no_key'], { indexName: 'uq_bill_no_key' });
    t.index(['shop_id', 'bill_state', 'created_utc'], 'ix_bill_shop');
    t.index(['cust_user_id', 'created_utc'], 'ix_bill_cust');
    t.index(['cust_phone'], 'ix_bill_phone');
  });

  await knex.schema.createTable('bill_line', (t) => {
    id(t, 'bln', 'id', { primary: true });
    id(t, 'bln', 'bill_id');
    id(t, 'bln', 'inv_item_id');
    str(t, 'item_title', 160);
    str(t, 'pack_label', 48, { nullable: true });
    str(t, 'hsn_code', 12, { nullable: true });
    intCol(t, 'qty');
    money(t, 'unit_mrp_paise');
    money(t, 'unit_sell_paise');
    money(t, 'line_disc_paise', { defaultZero: true });
    bps(t, 'gst_bps', { defaultZero: true });
    money(t, 'taxable_paise', { defaultZero: true });
    money(t, 'cgst_paise', { defaultZero: true });
    money(t, 'sgst_paise', { defaultZero: true });
    money(t, 'igst_paise', { defaultZero: true });
    money(t, 'line_tot_paise', { defaultZero: true });
    fkRef(t, 'bill_id', 'bill_doc', 'id', 'fk_bln_bill');
    fkRef(t, 'inv_item_id', 'shop_inventory', 'id', 'fk_bln_inv');
    checkConstraint(t, 'ck_bline_qty', 'qty > 0');
    t.index(['bill_id'], 'ix_bline_bill');
    t.index(['inv_item_id'], 'ix_bline_inv');
  });

  await knex.schema.createTable('stock_resv', (t) => {
    id(t, 'res', 'id', { primary: true });
    id(t, 'res', 'bill_id');
    id(t, 'res', 'inv_item_id');
    intCol(t, 'resv_qty');
    str(t, 'resv_state', 16);
    utcTimestamp(t, knex, 'expires_utc');
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    fkRef(t, 'bill_id', 'bill_doc', 'id', 'fk_sresv_bill');
    fkRef(t, 'inv_item_id', 'shop_inventory', 'id', 'fk_sresv_inv');
    checkConstraint(t, 'ck_sresv_qty', 'resv_qty > 0');
    checkConstraint(
      t,
      'ck_sresv_state',
      "resv_state IN ('active', 'committed', 'released', 'expired')",
    );
    t.unique(['bill_id', 'inv_item_id'], { indexName: 'uq_sresv_line' });
    t.index(['inv_item_id'], 'ix_sresv_inv');
    t.index(['resv_state', 'expires_utc'], 'ix_sresv_exp');
  });

  await knex.schema.createTable('bill_payment', (t) => {
    id(t, 'bpy', 'id', { primary: true });
    id(t, 'bpy', 'bill_id');
    str(t, 'provider_code', 24);
    str(t, 'pay_method', 16);
    str(t, 'pay_state', 16);
    money(t, 'amount_paise');
    str(t, 'qr_payload', 255, { nullable: true });
    str(t, 'txn_ref', 80, { nullable: true });
    id(t, 'bpy', 'conf_by_user_id', { nullable: true });
    utcTimestamp(t, knex, 'expires_utc', { nullable: true });
    utcTimestamp(t, knex, 'captured_utc', { nullable: true });
    fkRef(t, 'bill_id', 'bill_doc', 'id', 'fk_bpay_bill');
    fkRef(t, 'conf_by_user_id', 'app_user', 'id', 'fk_bpay_conf');
    checkConstraint(t, 'ck_bpay_prov', "provider_code IN ('manual_confirm', 'mock')");
    checkConstraint(t, 'ck_bpay_meth', "pay_method IN ('upi_qr', 'cash', 'online')");
    checkConstraint(
      t,
      'ck_bpay_state',
      "pay_state IN ('pending', 'captured', 'failed', 'expired')",
    );
    t.index(['bill_id', 'pay_state'], 'ix_bpay_bill');
    t.index(['conf_by_user_id'], 'ix_bpay_conf_by');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('bill_payment');
  await knex.schema.dropTableIfExists('stock_resv');
  await knex.schema.dropTableIfExists('bill_line');
  await knex.schema.dropTableIfExists('bill_doc');
}
