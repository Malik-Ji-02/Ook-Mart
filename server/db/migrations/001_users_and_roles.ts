import type { Knex } from 'knex';
import {
  checkConstraint,
  fkRef,
  flag,
  id,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('app_user', (t) => {
    id(t, 'usr', 'id', { primary: true });
    str(t, 'full_name', 120);
    str(t, 'phone_e164', 20);
    str(t, 'email_addr', 160, { nullable: true });
    str(t, 'city_code', 60, { nullable: true });
    flag(t, 'usr', 'is_active', true);
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    utcTimestamp(t, knex, 'updated_utc', { defaultNow: true });
    t.unique(['phone_e164'], { indexName: 'uq_user_phone' });
  });

  await knex.schema.createTable('user_role_link', (t) => {
    id(t, 'url', 'id', { primary: true });
    id(t, 'url', 'user_id');
    str(t, 'role_code', 24);
    flag(t, 'url', 'is_active', true);
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    fkRef(t, 'user_id', 'app_user', 'id', 'fk_url_user');
    checkConstraint(
      t,
      'ck_url_role_code',
      "role_code IN ('customer', 'shopkeeper', 'driver', 'wholesaler', 'admin')",
    );
    t.unique(['user_id', 'role_code'], { indexName: 'uq_user_role' });
    t.index(['user_id'], 'ix_url_user');
  });

  await knex.schema.createTable('cust_qr_token', (t) => {
    id(t, 'cqr', 'id', { primary: true });
    id(t, 'cqr', 'user_id');
    str(t, 'token_code', 64);
    flag(t, 'cqr', 'is_active', true);
    utcTimestamp(t, knex, 'rotated_utc', { defaultNow: true });
    fkRef(t, 'user_id', 'app_user', 'id', 'fk_cqr_user');
    t.unique(['user_id'], { indexName: 'uq_qr_user' });
    t.unique(['token_code'], { indexName: 'uq_qr_token' });
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('cust_qr_token');
  await knex.schema.dropTableIfExists('user_role_link');
  await knex.schema.dropTableIfExists('app_user');
}
