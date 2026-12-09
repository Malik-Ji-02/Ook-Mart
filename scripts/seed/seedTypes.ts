import type { Knex } from 'knex';
import type { CanonicalRoleCode } from '../../server/repositories/interfaces.js';
import type { SeedCatalogItem } from './catalogData.js';
import { seedTimestamp, uuidV5 } from './prng.js';
import { ensurePendingRoleLink, ensureRoleLink, upsertByWhere } from './upsertHelpers.js';

export interface SeedGeoCenter {
  lat: number;
  lng: number;
  cityCode: string;
}

export interface SeededShop {
  id: string;
  ownerUserId: string;
  storeName: string;
  storeKind: 'retail' | 'wholesale';
  billCat: 'local' | 'gst';
  gstinCode: string | null;
  stateCode: string;
  prefixCode: string;
  lat: number;
  lng: number;
}

export interface SeededInventoryRow {
  id: string;
  shopId: string;
  catItem: SeedCatalogItem;
  mrpPaise: number;
  sellPaise: number;
  stockQty: number;
  resvQty: number;
}

export interface SeedEntitiesContext {
  adminUserId: string;
  customerIds: string[];
  retailShops: SeededShop[];
  wholesaleShops: SeededShop[];
  driverProfileIds: string[];
  catalog: SeedCatalogItem[];
  inventoryByShop: Map<string, SeededInventoryRow[]>;
}

export function readSeedGeoCenter(env: NodeJS.ProcessEnv = process.env): SeedGeoCenter {
  const lat = Number(env.SEED_CENTER_LAT ?? 29.3885);
  const lng = Number(env.SEED_CENTER_LNG ?? 76.9652);
  const cityCode = (env.SEED_CITY_CODE || 'panipat_in').trim() || 'panipat_in';
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('SEED_CENTER_LAT and SEED_CENTER_LNG must be valid finite numbers.');
  }
  return { lat, lng, cityCode };
}

export async function seedUser(
  trx: Knex.Transaction,
  params: {
    key: string;
    fullName: string;
    phoneE164: string;
    emailAddr: string;
    cityCode: string;
    roles: CanonicalRoleCode[];
    pendingRoles?: CanonicalRoleCode[];
    createdOffsetMin: number;
  },
): Promise<string> {
  const ts = seedTimestamp(params.createdOffsetMin);
  const id = await upsertByWhere(
    trx,
    'app_user',
    { phone_e164: params.phoneE164 },
    uuidV5(`app_user:${params.key}`),
    {
      full_name: params.fullName,
      phone_e164: params.phoneE164,
      email_addr: params.emailAddr,
      city_code: params.cityCode,
      is_active: 1,
      created_utc: ts,
      updated_utc: ts,
    },
    {
      full_name: params.fullName,
      email_addr: params.emailAddr,
      city_code: params.cityCode,
      is_active: 1,
      updated_utc: ts,
    },
  );
  for (const role of params.roles) {
    await ensureRoleLink(trx, id, role, ts);
  }
  for (const pRole of params.pendingRoles ?? []) {
    if (!params.roles.includes(pRole)) {
      await ensurePendingRoleLink(trx, id, pRole, ts);
    }
  }
  if (params.roles.includes('customer')) {
    const token = `OOK-SEED-QR-${uuidV5(`qr:${params.key}`).slice(0, 8).toUpperCase()}`;
    await upsertByWhere(
      trx,
      'cust_qr_token',
      { user_id: id },
      uuidV5(`cust_qr_token:${params.key}`),
      { user_id: id, token_code: token, is_active: 1, rotated_utc: ts },
      { is_active: 1 },
    );
  }
  return id;
}
