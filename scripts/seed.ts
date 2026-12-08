import 'dotenv/config';
import { assertSeedAllowed } from '../server/config/envGuard.js';
import { createKnex } from '../server/db/knex.js';
import { seedAll } from './seed/index.js';

async function main() {
  assertSeedAllowed(process.env);
  const useTestDb = process.argv.includes('--test');
  const connectionString = useTestDb ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  const db = createKnex({ connectionString });

  try {
    console.log(`[db:seed] Running idempotent seed against ${useTestDb ? 'TEST_DATABASE_URL' : 'DATABASE_URL'}...`);
    await db.migrate.latest();
    const ctx = await seedAll(db, process.env);
    console.log(
      `[db:seed] Seeded: 1 admin, ${ctx.customerIds.length} customers, ${ctx.retailShops.length} retail shops, ` +
        `${ctx.wholesaleShops.length} wholesalers, ${ctx.driverProfileIds.length} drivers, ${ctx.catalog.length} catalog SKUs.`,
    );
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error('[db:seed] FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
