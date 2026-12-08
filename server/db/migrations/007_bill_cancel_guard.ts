import type { Knex } from 'knex';
import { checkConstraint } from '../columnHelpers.js';

/**
 * Enforces bill state-machine safety at the database layer:
 * 1. `ck_bill_immut_st`: `paid`/`closed` bills must have `is_immutable = 1`; all other states must have `is_immutable = 0`.
 * 2. `tr_bill_term_guard`: `cancelled` is strictly terminal, and `paid`/`closed` bills can never revert to
 *    `cancelled` or earlier states (`draft`, `submitted`, `verified`, `payment_pending`).
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('bill_doc', (t) => {
    checkConstraint(
      t,
      'ck_bill_immut_st',
      "(is_immutable = 0 AND bill_state NOT IN ('paid', 'closed')) OR (is_immutable = 1 AND bill_state IN ('paid', 'closed'))",
    );
  });

  const client = String(knex.client?.config?.client || '').toLowerCase();
  if (client === 'pg' || client === 'postgres' || client === 'postgresql') {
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
    await knex.raw(`
      CREATE TRIGGER tr_bill_term_guard
      BEFORE UPDATE ON bill_doc
      FOR EACH ROW
      EXECUTE FUNCTION fn_bill_term_guard();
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
        IF :OLD."bill_state" IN ('paid', 'closed') AND :NEW."bill_state" NOT IN ('paid', 'closed') THEN
          RAISE_APPLICATION_ERROR(-20002, 'paid or closed bill cannot transition to cancelled or earlier state');
        END IF;
        IF :OLD."bill_state" = 'closed' AND :NEW."bill_state" = 'paid' THEN
          RAISE_APPLICATION_ERROR(-20003, 'closed bill cannot transition back to paid');
        END IF;
      END;
    `);
  }
}

export async function down(knex: Knex): Promise<void> {
  const client = String(knex.client?.config?.client || '').toLowerCase();
  if (client === 'pg' || client === 'postgres' || client === 'postgresql') {
    await knex.raw('DROP TRIGGER IF EXISTS tr_bill_term_guard ON bill_doc');
    await knex.raw('DROP FUNCTION IF EXISTS fn_bill_term_guard()');
  } else if (client === 'oracledb' || client === 'oracle') {
    await knex.raw(`
      BEGIN
        EXECUTE IMMEDIATE 'DROP TRIGGER "tr_bill_term_guard"';
      EXCEPTION
        WHEN OTHERS THEN
          IF SQLCODE != -4080 THEN
            RAISE;
          END IF;
      END;
    `);
  }

  await knex.schema.alterTable('bill_doc', (t) => {
    t.dropChecks(['ck_bill_immut_st']);
  });
}
