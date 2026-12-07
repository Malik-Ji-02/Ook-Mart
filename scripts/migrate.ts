import 'dotenv/config';
import { closeDb, createKnex } from '../server/db/knex.js';

async function main() {
  const args = process.argv.slice(2);
  const useTestDb = args.includes('--test');
  const cmd = args.find((a) => !a.startsWith('-')) || 'up';

  const connectionString = useTestDb ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
  const db = createKnex({ connectionString });

  try {
    if (cmd === 'up') {
      const [batchNo, log] = await db.migrate.latest();
      console.log(`[migrate] up complete (batch ${batchNo}): ${log.length ? log.join(', ') : 'already up to date'}`);
    } else if (cmd === 'down') {
      const [batchNo, log] = await db.migrate.rollback(undefined, true);
      console.log(`[migrate] rollback complete (batch ${batchNo}): ${log.length ? log.join(', ') : 'nothing to roll back'}`);
    } else if (cmd === 'status') {
      const [completed, pending] = await db.migrate.list();
      console.log(`[migrate] completed=${completed.length}, pending=${pending.length}`);
      if (pending.length) {
        console.log('[migrate] pending:', pending.map((m: { name?: string }) => m.name || m).join(', '));
      }
    } else {
      throw new Error(`Unknown command "${cmd}". Expected up | down | status.`);
    }
  } finally {
    await db.destroy();
    await closeDb();
  }
}

main().catch((err) => {
  console.error('[migrate] FAILED:', err);
  process.exit(1);
});
