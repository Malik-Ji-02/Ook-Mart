import 'dotenv/config';
import { createKnex } from '../server/db/knex.js';
import { mapNumber, pickCol } from '../server/db/rowMapper.js';

const TABLES = [
  'app_user', 'user_role_link', 'cust_qr_token',
  'shop_store', 'shop_inv_seq', 'shop_tier_cfg', 'shop_cust_tier',
  'global_catalog', 'shop_inventory',
  'bill_doc', 'bill_line', 'stock_resv', 'bill_payment',
  'driver_profile', 'driver_doc', 'delivery_job', 'driver_loc_ping',
  'ws_order', 'ws_order_line', 'audit_event',
];

async function main() {
  const useTestDb = process.argv.includes('--test');
  const db = createKnex({ connectionString: useTestDb ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL });

  try {
    console.log(`\n=== Ook Mart Database Summary (${useTestDb ? 'TEST' : 'DEV'}) ===`);
    for (const t of TABLES) {
      const row = await db(t).count({ cnt: '*' }).first();
      const cnt = mapNumber(pickCol(row as Record<string, unknown>, 'cnt'), `${t}.cnt`, { isInteger: true });
      console.log(`  ${t.padEnd(20)} ${String(cnt).padStart(5)}`);
    }
    const roleCounts = await db('user_role_link').select('role_code').count({ cnt: '*' }).groupBy('role_code').orderBy('role_code');
    console.log('\nRoles:', roleCounts.map((r) => `${pickCol(r, 'role_code')}=${pickCol(r, 'cnt')}`).join(', '));
    const billStates = await db('bill_doc').select('bill_state').count({ cnt: '*' }).groupBy('bill_state').orderBy('bill_state');
    console.log('Bills:', billStates.map((b) => `${pickCol(b, 'bill_state')}=${pickCol(b, 'cnt')}`).join(', '));
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error('[db:summary] FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
