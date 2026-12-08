import type { Knex } from 'knex';
import {
  checkConstraint,
  fkRef,
  id,
  intCol,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('otp_challenge', (t) => {
    id(t, 'otp', 'id', { primary: true });
    str(t, 'phone_e164', 20);
    str(t, 'code_hash', 128);
    utcTimestamp(t, knex, 'expires_utc');
    intCol(t, 'attempts', { defaultZero: true });
    utcTimestamp(t, knex, 'consumed_utc', { nullable: true });
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    checkConstraint(t, 'ck_otp_attempts', 'attempts >= 0');
    t.index(['phone_e164', 'created_utc'], 'ix_otp_phone');
  });

  await knex.schema.createTable('auth_refresh_token', (t) => {
    id(t, 'art', 'id', { primary: true });
    id(t, 'art', 'user_id');
    str(t, 'token_hash', 128);
    id(t, 'art', 'family_id');
    utcTimestamp(t, knex, 'expires_utc');
    utcTimestamp(t, knex, 'revoked_utc', { nullable: true });
    id(t, 'art', 'replaced_by', { nullable: true });
    utcTimestamp(t, knex, 'created_utc', { defaultNow: true });
    fkRef(t, 'user_id', 'app_user', 'id', 'fk_art_user');
    t.unique(['token_hash'], { indexName: 'uq_art_hash' });
    t.index(['user_id', 'revoked_utc'], 'ix_art_user');
    t.index(['family_id'], 'ix_art_family');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('auth_refresh_token');
  await knex.schema.dropTableIfExists('otp_challenge');
}
