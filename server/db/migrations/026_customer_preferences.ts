import type { Knex } from 'knex';
export async function up(db: Knex) {
  await db.schema.alterTable('app_user', t => {
    t.string('smart_mode', 12).nullable();
    t.string('preferred_fulfillment', 12).nullable();
    t.integer('prefer_verified_quality').nullable();
  });
}
export async function down(db: Knex) {
  await db.schema.alterTable('app_user', t => {
    t.dropColumn('smart_mode'); t.dropColumn('preferred_fulfillment'); t.dropColumn('prefer_verified_quality');
  });
}
