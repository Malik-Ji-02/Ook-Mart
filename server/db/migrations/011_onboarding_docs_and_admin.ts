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

/**
 * WP-8a Migration (Oracle-portable columnHelpers only):
 * - user_role_link: pend_activ flag (role remains inactive until admin approval)
 * - shop_store: category_code, owner_name, pan_masked, bank_ifsc, bank_acct_mask,
 *               app_state, is_susp, admin_note, reviewed_by, reviewed_utc
 * - shop_doc: private merchant onboarding/compliance document registry
 * - driver_profile: app_state, is_susp, dl_num, pan_masked, bank_ifsc, bank_acct_mask, upi_vpa, city_code, reviewed_utc
 * - driver_doc: mime_type, byte_size, sha256_hex, reviewer_id, reviewed_utc, reject_reason; removes aadhaar_mask
 */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('user_role_link', (t) => {
    flag(t, 'url', 'pend_activ', false);
    checkConstraint(t, 'ck_url_pend_act', 'is_active = 0 OR pend_activ = 0');
  });

  await knex.raw('ALTER TABLE shop_store DROP CONSTRAINT ck_shop_vstate');
  await knex.schema.alterTable('shop_store', (t) => {
    str(t, 'category_code', 48, { nullable: true });
    str(t, 'owner_name', 120, { nullable: true });
    str(t, 'pan_masked', 16, { nullable: true });
    str(t, 'bank_ifsc', 16, { nullable: true });
    str(t, 'bank_acct_mask', 24, { nullable: true });
    str(t, 'app_state', 16).notNullable().defaultTo('approved');
    flag(t, 'shp', 'is_susp', false);
    str(t, 'admin_note', 240, { nullable: true });
    id(t, 'shp', 'reviewed_by', { nullable: true });
    utcTimestamp(t, knex, 'reviewed_utc', { nullable: true });
    fkRef(t, 'reviewed_by', 'app_user', 'id', 'fk_shp_rev');
    checkConstraint(
      t,
      'ck_shop_vstate',
      "verify_state IN ('draft', 'pending', 'verified', 'rejected', 'suspended')",
    );
    checkConstraint(
      t,
      'ck_shp_appst',
      "app_state IN ('draft', 'submitted', 'approved', 'rejected', 'suspended')",
    );
    t.index(['reviewed_by'], 'ix_shp_rev');
    t.index(['app_state'], 'ix_shp_appst');
  });

  await knex('shop_store')
    .where({ verify_state: 'pending' })
    .update({ app_state: 'submitted' });
  await knex('shop_store')
    .where({ verify_state: 'rejected' })
    .update({ app_state: 'rejected' });

  await knex.schema.createTable('shop_doc', (t) => {
    id(t, 'sdc', 'id', { primary: true });
    id(t, 'sdc', 'shop_id');
    str(t, 'doc_kind', 24);
    str(t, 'masked_ref', 48, { nullable: true });
    str(t, 'obj_key', 240);
    str(t, 'mime_type', 64);
    intCol(t, 'byte_size', { defaultZero: true });
    str(t, 'sha256_hex', 64, { nullable: true });
    utcTimestamp(t, knex, 'expires_utc', { nullable: true });
    str(t, 'rev_state', 16);
    id(t, 'sdc', 'reviewer_id', { nullable: true });
    utcTimestamp(t, knex, 'reviewed_utc', { nullable: true });
    str(t, 'reject_reason', 240, { nullable: true });
    utcTimestamp(t, knex, 'uploaded_utc', { defaultNow: true });
    fkRef(t, 'shop_id', 'shop_store', 'id', 'fk_sdoc_shop');
    fkRef(t, 'reviewer_id', 'app_user', 'id', 'fk_sdoc_rev');
    checkConstraint(
      t,
      'ck_sdoc_kind',
      "doc_kind IN ('gstin_cert', 'fssai_cert', 'pan_mask', 'bank_proof', 'shop_photo')",
    );
    checkConstraint(
      t,
      'ck_sdoc_revst',
      "rev_state IN ('pending', 'approved', 'rejected')",
    );
    t.index(['shop_id', 'doc_kind'], 'ix_sdoc_shop');
    t.index(['reviewer_id'], 'ix_sdoc_rev');
  });

  await knex.raw('ALTER TABLE driver_profile DROP CONSTRAINT ck_drv_kyc');
  await knex.schema.alterTable('driver_profile', (t) => {
    str(t, 'app_state', 16).notNullable().defaultTo('submitted');
    flag(t, 'drv', 'is_susp', false);
    str(t, 'dl_num', 32, { nullable: true });
    str(t, 'pan_masked', 16, { nullable: true });
    str(t, 'bank_ifsc', 16, { nullable: true });
    str(t, 'bank_acct_mask', 24, { nullable: true });
    str(t, 'upi_vpa', 100, { nullable: true });
    str(t, 'city_code', 60, { nullable: true });
    utcTimestamp(t, knex, 'reviewed_utc', { nullable: true });
    checkConstraint(
      t,
      'ck_drv_kyc',
      "kyc_state IN ('draft', 'pending', 'approved', 'rejected', 'suspended')",
    );
    checkConstraint(
      t,
      'ck_drv_appst',
      "app_state IN ('draft', 'submitted', 'approved', 'rejected', 'suspended')",
    );
    checkConstraint(t, 'ck_drv_susp_off', 'is_online = 0 OR is_susp = 0');
    t.index(['app_state'], 'ix_drv_appst');
  });

  await knex('driver_profile').where({ kyc_state: 'approved' }).update({ app_state: 'approved' });
  await knex('driver_profile').where({ kyc_state: 'rejected' }).update({ app_state: 'rejected' });

  await knex('driver_doc').where({ doc_kind: 'aadhaar_mask' }).delete();
  await knex.raw('ALTER TABLE driver_doc DROP CONSTRAINT ck_ddoc_kind');
  await knex.schema.alterTable('driver_doc', (t) => {
    str(t, 'mime_type', 64, { nullable: true });
    intCol(t, 'byte_size', { defaultZero: true });
    str(t, 'sha256_hex', 64, { nullable: true });
    id(t, 'ddc', 'reviewer_id', { nullable: true });
    utcTimestamp(t, knex, 'reviewed_utc', { nullable: true });
    str(t, 'reject_reason', 240, { nullable: true });
    fkRef(t, 'reviewer_id', 'app_user', 'id', 'fk_ddoc_rev');
    checkConstraint(
      t,
      'ck_ddoc_kind',
      "doc_kind IN ('dl', 'rc', 'insurance', 'puc', 'selfie', 'pan_mask', 'bank_proof')",
    );
    t.index(['reviewer_id'], 'ix_ddoc_rev');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('driver_doc', (t) => {
    t.dropForeign(['reviewer_id'], 'fk_ddoc_rev');
    t.dropIndex(['reviewer_id'], 'ix_ddoc_rev');
    t.dropColumn('reject_reason');
    t.dropColumn('reviewed_utc');
    t.dropColumn('reviewer_id');
    t.dropColumn('sha256_hex');
    t.dropColumn('byte_size');
    t.dropColumn('mime_type');
  });
  await knex('driver_doc').whereIn('doc_kind', ['puc', 'selfie', 'bank_proof']).delete();
  await knex.raw('ALTER TABLE driver_doc DROP CONSTRAINT ck_ddoc_kind');
  await knex.schema.alterTable('driver_doc', (t) => {
    checkConstraint(
      t,
      'ck_ddoc_kind',
      "doc_kind IN ('dl', 'rc', 'insurance', 'pan_mask', 'aadhaar_mask')",
    );
  });

  await knex('driver_profile').whereIn('kyc_state', ['draft', 'suspended']).update({ kyc_state: 'pending' });
  await knex.raw('ALTER TABLE driver_profile DROP CONSTRAINT ck_drv_susp_off');
  await knex.raw('ALTER TABLE driver_profile DROP CONSTRAINT ck_drv_appst');
  await knex.raw('ALTER TABLE driver_profile DROP CONSTRAINT ck_drv_kyc');
  await knex.schema.alterTable('driver_profile', (t) => {
    t.dropIndex(['app_state'], 'ix_drv_appst');
    t.dropColumn('reviewed_utc');
    t.dropColumn('city_code');
    t.dropColumn('upi_vpa');
    t.dropColumn('bank_acct_mask');
    t.dropColumn('bank_ifsc');
    t.dropColumn('pan_masked');
    t.dropColumn('dl_num');
    t.dropColumn('is_susp');
    t.dropColumn('app_state');
    checkConstraint(t, 'ck_drv_kyc', "kyc_state IN ('pending', 'approved', 'rejected')");
  });

  await knex.schema.dropTableIfExists('shop_doc');

  await knex('shop_store').whereIn('verify_state', ['draft', 'suspended']).update({ verify_state: 'pending' });
  await knex.raw('ALTER TABLE shop_store DROP CONSTRAINT ck_shp_appst');
  await knex.raw('ALTER TABLE shop_store DROP CONSTRAINT ck_shop_vstate');
  await knex.schema.alterTable('shop_store', (t) => {
    t.dropForeign(['reviewed_by'], 'fk_shp_rev');
    t.dropIndex(['app_state'], 'ix_shp_appst');
    t.dropIndex(['reviewed_by'], 'ix_shp_rev');
    t.dropColumn('reviewed_utc');
    t.dropColumn('reviewed_by');
    t.dropColumn('admin_note');
    t.dropColumn('is_susp');
    t.dropColumn('app_state');
    t.dropColumn('bank_acct_mask');
    t.dropColumn('bank_ifsc');
    t.dropColumn('pan_masked');
    t.dropColumn('owner_name');
    t.dropColumn('category_code');
    checkConstraint(t, 'ck_shop_vstate', "verify_state IN ('pending', 'verified', 'rejected')");
  });

  await knex.raw('ALTER TABLE user_role_link DROP CONSTRAINT ck_url_pend_act');
  await knex.schema.alterTable('user_role_link', (t) => {
    t.dropColumn('pend_activ');
  });
}
