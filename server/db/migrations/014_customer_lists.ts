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
  await knex.schema.createTable('cust_list', (t) => {
    id(t, 'cls', 'id', { primary: true });
    id(t, 'cls', 'user_id');
    str(t, 'title', 80);
    money(t, 'budget_paise', { defaultZero: true });
    utcTimestamp(t, knex, 'updated_utc', { defaultNow: true });
    fkRef(t, 'user_id', 'app_user', 'id', 'fk_clst_user');
    t.index(['user_id'], 'ix_clst_user');
  });

  await knex.schema.createTable('cust_list_item', (t) => {
    id(t, 'cli', 'id', { primary: true });
    id(t, 'cli', 'list_id');
    id(t, 'cli', 'cat_item_id', { nullable: true });
    str(t, 'item_label', 160);
    str(t, 'size_label', 40, { nullable: true });
    intCol(t, 'qty');
    flag(t, 'cli', 'is_checked', false);
    fkRef(t, 'list_id', 'cust_list', 'id', 'fk_clit_list');
    fkRef(t, 'cat_item_id', 'global_catalog', 'id', 'fk_clit_cat');
    checkConstraint(t, 'ck_clit_qty', 'qty > 0');
    t.index(['list_id'], 'ix_clit_list');
    t.index(['cat_item_id'], 'ix_clit_cat');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('cust_list_item');
  await knex.schema.dropTableIfExists('cust_list');
}
