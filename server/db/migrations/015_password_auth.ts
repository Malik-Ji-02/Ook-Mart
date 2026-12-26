import crypto from 'node:crypto';
import type { Knex } from 'knex';
import {
  checkConstraint,
  fkRef,
  flag,
  id,
  intCol,
  str,
  utcTimestamp,
} from '../columnHelpers.js';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('user_credential', (t) => {
    id(t, 'ucr', 'id', { primary: true });
    id(t, 'ucr', 'user_id');
    str(t, 'pw_hash', 255, { nullable: true });
    utcTimestamp(t, knex, 'pw_updated_utc', { nullable: true });
    flag(t, 'ucr', 'must_set_pw', false);
    intCol(t, 'failed_count', { defaultZero: true });
    utcTimestamp(t, knex, 'locked_until_utc', { nullable: true });
    utcTimestamp(t, knex, 'last_login_utc', { nullable: true });
    utcTimestamp(t, knex, 'reauth_until_utc', { nullable: true });
    fkRef(t, 'user_id', 'app_user', 'id', 'fk_ucr_user');
    t.unique(['user_id'], { indexName: 'uq_ucr_user' });
    checkConstraint(t, 'ck_ucr_failed', 'failed_count >= 0');
  });

  await knex.schema.alterTable('otp_challenge', (t) => {
    str(t, 'purpose', 20).defaultTo('signup');
    str(t, 'proof_token', 128, { nullable: true });
    utcTimestamp(t, knex, 'proof_exp_utc', { nullable: true });
    t.index(['proof_token'], 'ix_otp_proof');
  });

  // Backfill existing users without credentials as must_set_pw=1
  const existingUsers = await knex('app_user').select('id');
  for (const row of existingUsers) {
    const uid = row.id as string;
    const hasCred = await knex('user_credential').where({ user_id: uid }).first();
    if (!hasCred) {
      await knex('user_credential').insert({
        id: crypto.randomUUID(),
        user_id: uid,
        pw_hash: null,
        pw_updated_utc: null,
        must_set_pw: 1,
        failed_count: 0,
        locked_until_utc: null,
        last_login_utc: null,
        reauth_until_utc: null,
      });
    }
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('otp_challenge', (t) => {
    t.dropIndex(['proof_token'], 'ix_otp_proof');
    t.dropColumn('proof_exp_utc');
    t.dropColumn('proof_token');
    t.dropColumn('purpose');
  });
  await knex.schema.dropTableIfExists('user_credential');
}
