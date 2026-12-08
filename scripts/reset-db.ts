import 'dotenv/config';
import { assertSeedAllowed } from '../server/config/envGuard.js';
import { createKnex } from '../server/db/knex.js';
import { seedAll } from './seed/index.js';

async function main() {
  assertSeedAllowed(process.env, { requireDevNodeEnv: true });
  const useTestDb = process.argv.includes('--test');
  const connectionString = useTestDb ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  const db = createKnex({ connectionString });

  try {
    console.log(`[db:reset] Rolling back & re-migrating ${useTestDb ? 'TEST_DATABASE_URL' : 'DATABASE_URL'}...`);
    await db.migrate.rollback(undefined, true);
    await db.migrate.latest();
    await seedAll(db, process.env);
    console.log('[db:reset] Clean migrate + deterministic seed complete.');
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error('[db:reset] FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
