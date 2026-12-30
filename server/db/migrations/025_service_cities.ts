import type { Knex } from 'knex';
import { newUuid } from '../rowMapper.js';
import { flag, id, str } from '../columnHelpers.js';

export async function up(db: Knex) {
  await db.schema.createTable('service_city', t => {
    id(t, 'sc', 'id', { primary: true });
    str(t, 'city_code', 40); t.unique(['city_code'], { indexName: 'uq_sc_code' });
    str(t, 'city_name', 80); str(t, 'state_name', 80);
    t.decimal('center_lat', 10, 7).notNullable();
    t.decimal('center_lng', 10, 7).notNullable();
    t.decimal('radius_km', 8, 2).notNullable();
    flag(t, 'sc', 'is_active', true);
  });
  await db.schema.alterTable('app_user', t => {
    t.decimal('location_lat', 10, 7).nullable();
    t.decimal('location_lng', 10, 7).nullable();
    t.string('location_source', 12).nullable();
  });
  await db.schema.alterTable('banner', t => { t.string('city_code', 40).nullable(); });
  const code = (process.env.SERVICE_CITY_CODE || 'panipat_in').trim().toLowerCase();
  await db('service_city').insert({
    id: newUuid(), city_code: code, city_name: process.env.SERVICE_CITY_NAME || 'Panipat',
    state_name: process.env.SERVICE_STATE_NAME || 'Haryana',
    center_lat: Number(process.env.SERVICE_CENTER_LAT) || 29.3885,
    center_lng: Number(process.env.SERVICE_CENTER_LNG) || 76.9652,
    radius_km: Number(process.env.SERVICE_MAX_RADIUS_KM) || 25, is_active: 1,
  });
}
export async function down(db: Knex) {
  await db.schema.alterTable('banner', t => { t.dropColumn('city_code'); });
  await db.schema.alterTable('app_user', t => { t.dropColumn('location_lat'); t.dropColumn('location_lng'); t.dropColumn('location_source'); });
  await db.schema.dropTable('service_city');
}
