import type { Knex } from 'knex';
import { withTransaction } from '../../server/db/knex.js';
import { seedBillsAndDeliveries } from './seedBillsAndDeliveries.js';
import { seedCredentialsAndWriteFile } from './seedCredentials.js';
import { seedDriversAndCatalog } from './seedDriversAndCatalog.js';
import { seedUsersAndShops } from './seedShops.js';
import { seedServices } from './seedServices.js';
import { readSeedGeoCenter, type SeedEntitiesContext } from './seedTypes.js';
import { seedWholesaleOrders } from './seedWholesale.js';

/**
 * Runs deterministic, Oracle-portable, transactional seed across all domain tables.
 * Safe to invoke twice (idempotent) via deterministic UUIDv5 keys & natural-key upserts.
 */
export async function seedAll(
  db: Knex,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SeedEntitiesContext> {
  const center = readSeedGeoCenter(env);
  return withTransaction(db, async (trx) => {
    const shopsCtx = await seedUsersAndShops(trx, center);
    const invCtx = await seedDriversAndCatalog(
      trx,
      center,
      shopsCtx.adminUserId,
      shopsCtx.retailShops,
      shopsCtx.wholesaleShops,
    );
    const fullCtx: SeedEntitiesContext = { ...shopsCtx, ...invCtx };
    await seedBillsAndDeliveries(trx, fullCtx);
    await seedWholesaleOrders(trx, fullCtx);
    await seedServices(trx, fullCtx);
    await seedCredentialsAndWriteFile(trx, env);
    return fullCtx;
  });
}
