import type { Knex } from 'knex';
import {
  bigText,
  bps,
  checkConstraint,
  fkRef,
  flag,
  id,
  latLng,
  money,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

/**
 * WP-7a Migration:
 * - shop_store: upi_vpa (nullable, validated format, owner-editable), deliv_gst_bps (default 0)
 * - cust_address: customer delivery addresses
 * - bill_doc: drop_addr/lat/lng snapshots, origin_kind, cancel_reason, needs_cust_ack, cust_snap_json, deliv_gst_bps, deliv_tax_paise
 * - bill_payment: utr_ref
 * - Strict DB immutability triggers blocking direct SQL mutation of paid/closed bill_doc financials and bill_line rows.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('shop_store', (t) => {
    str(t, 'upi_vpa', 100, { nullable: true });
    bps(t, 'deliv_gst_bps', { defaultZero: true });
    checkConstraint(t, 'ck_shp_deliv_gst', 'deliv_gst_bps >= 0 AND deliv_gst_bps <= 2800');
  });

  await knex.schema.createTable('cust_address', (t) => {
    id(t, 'cad', 'id', { primary: true });
    id(t, 'cad', 'user_id');
    str(t, 'label', 48);
    str(t, 'addr_line', 240);
    str(t, 'pincode', 10);
    latLng(t, 'lat_dec', { nullable: true });
    latLng(t, 'lng_dec', { nullable: true });
    flag(t, 'cad', 'is_default', false);
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    utcTimestamp(t, knex, 'updated_utc', { defaultNow: true });
    fkRef(t, 'user_id', 'app_user', 'id', 'fk_cad_user');
    t.index(['user_id'], 'ix_cad_user');
  });

  await knex.schema.alterTable('bill_doc', (t) => {
    str(t, 'drop_addr', 240, { nullable: true });
    latLng(t, 'drop_lat', { nullable: true });
    latLng(t, 'drop_lng', { nullable: true });
    str(t, 'cancel_reason', 240, { nullable: true });
    str(t, 'origin_kind', 20, { nullable: true });
    flag(t, 'bil', 'needs_cust_ack', false);
    bigText(t, 'cust_snap_json', { nullable: true });
    bps(t, 'deliv_gst_bps', { defaultZero: true });
    money(t, 'deliv_tax_paise', { defaultZero: true });
    checkConstraint(
      t,
      'ck_bill_origin',
      "origin_kind IS NULL OR origin_kind IN ('customer_cart', 'walk_in')",
    );
  });

  await knex.schema.alterTable('bill_payment', (t) => {
    str(t, 'utr_ref', 64, { nullable: true });
  });

  const client = String(knex.client?.config?.client || '').toLowerCase();
  if (client === 'pg' || client === 'postgres' || client === 'postgresql') {
    await knex.raw(`
      CREATE OR REPLACE FUNCTION fn_bill_term_guard()
      RETURNS trigger AS $$
      DECLARE
        financials_unchanged BOOLEAN;
      BEGIN
        IF OLD.bill_state = 'cancelled' AND NEW.bill_state <> 'cancelled' THEN
          RAISE EXCEPTION 'cancelled bill is terminal and cannot transition to %', NEW.bill_state;
        END IF;

        IF OLD.bill_state IN ('paid', 'closed') OR OLD.is_immutable = 1 THEN
          IF OLD.bill_state = 'closed' AND NEW.bill_state <> 'closed' THEN
            RAISE EXCEPTION 'closed bill cannot transition to %', NEW.bill_state;
          END IF;
          IF OLD.bill_state = 'paid' AND NEW.bill_state NOT IN ('paid', 'closed') THEN
            RAISE EXCEPTION 'immutable paid bill cannot transition to %', NEW.bill_state;
          END IF;

          financials_unchanged :=
            NEW.shop_id = OLD.shop_id
            AND NEW.bill_no IS NOT DISTINCT FROM OLD.bill_no
            AND NEW.bill_no_key IS NOT DISTINCT FROM OLD.bill_no_key
            AND NEW.bill_cat = OLD.bill_cat
            AND NEW.fulfill_mode IS NOT DISTINCT FROM OLD.fulfill_mode
            AND NEW.shop_gstin IS NOT DISTINCT FROM OLD.shop_gstin
            AND NEW.pos_state_code IS NOT DISTINCT FROM OLD.pos_state_code
            AND NEW.subtotal_paise = OLD.subtotal_paise
            AND NEW.disc_paise = OLD.disc_paise
            AND NEW.tier_disc_paise = OLD.tier_disc_paise
            AND NEW.deliv_fee_paise = OLD.deliv_fee_paise
            AND NEW.deliv_tax_paise = OLD.deliv_tax_paise
            AND NEW.taxable_paise = OLD.taxable_paise
            AND NEW.cgst_paise = OLD.cgst_paise
            AND NEW.sgst_paise = OLD.sgst_paise
            AND NEW.igst_paise = OLD.igst_paise
            AND NEW.total_paise = OLD.total_paise
            AND NEW.is_immutable = 1;

          IF NOT financials_unchanged THEN
            RAISE EXCEPTION 'immutable bill amounts and tax snapshots cannot be modified';
          END IF;

          IF NEW.bill_state = OLD.bill_state THEN
            -- Allow only attaching cust_user_id when linking previously unlinked walk-in bill by phone
            IF NOT (OLD.cust_user_id IS NULL AND NEW.cust_user_id IS NOT NULL) THEN
              RAISE EXCEPTION 'immutable % bill cannot be edited directly', OLD.bill_state;
            END IF;
          END IF;
        END IF;

        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await knex.raw(`
      CREATE OR REPLACE FUNCTION fn_bline_immut_guard()
      RETURNS trigger AS $$
      DECLARE
        parent_bill_id CHAR(36);
        parent_immut SMALLINT;
      BEGIN
        parent_bill_id := COALESCE(NEW.bill_id, OLD.bill_id);
        SELECT is_immutable INTO parent_immut FROM bill_doc WHERE id = parent_bill_id;
        IF COALESCE(parent_immut, 0) = 1 THEN
          RAISE EXCEPTION 'cannot modify bill_line rows of immutable bill %', parent_bill_id;
        END IF;
        RETURN COALESCE(NEW, OLD);
      END;
      $$ LANGUAGE plpgsql;
    `);

    await knex.raw(`
      CREATE TRIGGER tr_bline_immut_guard
      BEFORE INSERT OR UPDATE OR DELETE ON bill_line
      FOR EACH ROW
      EXECUTE FUNCTION fn_bline_immut_guard();
    `);
  } else if (client === 'oracledb' || client === 'oracle') {
    await knex.raw(`
      CREATE OR REPLACE TRIGGER "tr_bill_term_guard"
      BEFORE UPDATE ON "bill_doc"
      FOR EACH ROW
      BEGIN
        IF :OLD."bill_state" = 'cancelled' AND :NEW."bill_state" <> 'cancelled' THEN
          RAISE_APPLICATION_ERROR(-20001, 'cancelled bill is terminal and cannot transition');
        END IF;
        IF :OLD."bill_state" IN ('paid', 'closed') OR :OLD."is_immutable" = 1 THEN
          IF :OLD."bill_state" = 'closed' AND :NEW."bill_state" <> 'closed' THEN
            RAISE_APPLICATION_ERROR(-20003, 'closed bill cannot transition');
          END IF;
          IF :OLD."bill_state" = 'paid' AND :NEW."bill_state" NOT IN ('paid', 'closed') THEN
            RAISE_APPLICATION_ERROR(-20002, 'paid bill cannot transition');
          END IF;
          IF :NEW."subtotal_paise" <> :OLD."subtotal_paise"
             OR :NEW."disc_paise" <> :OLD."disc_paise"
             OR :NEW."tier_disc_paise" <> :OLD."tier_disc_paise"
             OR :NEW."deliv_fee_paise" <> :OLD."deliv_fee_paise"
             OR :NEW."total_paise" <> :OLD."total_paise"
             OR :NEW."is_immutable" <> 1 THEN
            RAISE_APPLICATION_ERROR(-20004, 'immutable bill financials cannot be modified');
          END IF;
          IF :NEW."bill_state" = :OLD."bill_state" AND NOT (:OLD."cust_user_id" IS NULL AND :NEW."cust_user_id" IS NOT NULL) THEN
            RAISE_APPLICATION_ERROR(-20005, 'immutable bill cannot be edited directly');
          END IF;
        END IF;
      END;
    `);
    await knex.raw(`
      CREATE OR REPLACE TRIGGER "tr_bline_immut_guard"
      BEFORE INSERT OR UPDATE OR DELETE ON "bill_line"
      FOR EACH ROW
      DECLARE
        v_immut NUMBER(3);
      BEGIN
        SELECT "is_immutable" INTO v_immut FROM "bill_doc" WHERE "id" = COALESCE(:NEW."bill_id", :OLD."bill_id");
        IF NVL(v_immut, 0) = 1 THEN
          RAISE_APPLICATION_ERROR(-20006, 'cannot modify bill_line of immutable bill');
        END IF;
      END;
    `);
  }
}

export async function down(knex: Knex): Promise<void> {
  const client = String(knex.client?.config?.client || '').toLowerCase();
  if (client === 'pg' || client === 'postgres' || client === 'postgresql') {
    await knex.raw('DROP TRIGGER IF EXISTS tr_bline_immut_guard ON bill_line');
    await knex.raw('DROP FUNCTION IF EXISTS fn_bline_immut_guard()');
    await knex.raw(`
      CREATE OR REPLACE FUNCTION fn_bill_term_guard()
      RETURNS trigger AS $$
      BEGIN
        IF OLD.bill_state = 'cancelled' AND NEW.bill_state <> 'cancelled' THEN
          RAISE EXCEPTION 'cancelled bill is terminal and cannot transition to %', NEW.bill_state;
        END IF;
        IF OLD.bill_state IN ('paid', 'closed') AND NEW.bill_state NOT IN ('paid', 'closed') THEN
          RAISE EXCEPTION 'immutable % bill cannot transition to %', OLD.bill_state, NEW.bill_state;
        END IF;
        IF OLD.bill_state = 'closed' AND NEW.bill_state = 'paid' THEN
          RAISE EXCEPTION 'closed bill cannot transition back to paid';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
  } else if (client === 'oracledb' || client === 'oracle') {
    await knex.raw(`
      BEGIN
        EXECUTE IMMEDIATE 'DROP TRIGGER "tr_bline_immut_guard"';
      EXCEPTION
        WHEN OTHERS THEN IF SQLCODE != -4080 THEN RAISE; END IF;
      END;
    `);
  }

  await knex.schema.alterTable('bill_payment', (t) => {
    t.dropColumns('utr_ref');
  });

  await knex.schema.alterTable('bill_doc', (t) => {
    t.dropChecks(['ck_bill_origin', 'ck_bil_needs_cust_ack']);
    t.dropColumns(
      'drop_addr',
      'drop_lat',
      'drop_lng',
      'cancel_reason',
      'origin_kind',
      'needs_cust_ack',
      'cust_snap_json',
      'deliv_gst_bps',
      'deliv_tax_paise',
    );
  });

  await knex.schema.dropTableIfExists('cust_address');

  await knex.schema.alterTable('shop_store', (t) => {
    t.dropChecks(['ck_shp_deliv_gst']);
    t.dropColumns('upi_vpa', 'deliv_gst_bps');
  });
}
