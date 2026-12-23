import 'dotenv/config';
import { createKnex } from '../server/db/knex.js';

async function main() {
  const url = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL / DATABASE_URL missing');
  const db = createKnex({ connectionString: url });

  try {
    const shopRow = await db('shop_store').where({ store_kind: 'retail', app_state: 'approved' }).first();
    const custRow = await db('app_user').where({ phone_e164: '+919000000011' }).first();
    const shopId = shopRow.id as string;
    const custId = custRow.id as string;

    const queries: Array<{ name: string; sql: string; bindings: unknown[] }> = [
      {
        name: '1. Public approved open retail shops discovery',
        sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
              SELECT id, store_name, lat_dec, lng_dec, is_open, is_deliv_now, min_deliv_fee_paise
              FROM shop_store
              WHERE store_kind = ? AND verify_state = ? AND app_state = ? AND is_susp = 0`,
        bindings: ['retail', 'verified', 'approved'],
      },
      {
        name: '2. Shop inventory + catalog join',
        sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
              SELECT si.id, si.sell_paise, si.mrp_paise, si.stock_qty, si.resv_qty, gc.item_name, gc.brand_name
              FROM shop_inventory si
              JOIN global_catalog gc ON gc.id = si.cat_item_id
              WHERE si.shop_id = ? AND si.is_active = 1
              ORDER BY gc.item_name ASC
              LIMIT 50`,
        bindings: [shopId],
      },
      {
        name: '3. Shopkeeper bill queue ordered by created_utc DESC',
        sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
              SELECT id, bill_no, bill_state, total_paise, fulfill_mode, created_utc
              FROM bill_doc
              WHERE shop_id = ?
              ORDER BY created_utc DESC
              LIMIT 50`,
        bindings: [shopId],
      },
      {
        name: '4. Customer order history',
        sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
              SELECT id, shop_id, bill_no, bill_state, total_paise, created_utc
              FROM bill_doc
              WHERE cust_user_id = ?
              ORDER BY created_utc DESC
              LIMIT 50`,
        bindings: [custId],
      },
      {
        name: '5. Driver online/approved dispatch candidates',
        sql: `EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
              SELECT dp.user_id, dp.veh_kind, dp.is_online
              FROM driver_profile dp
              WHERE dp.is_online = 1 AND dp.app_state = ? AND dp.is_susp = 0`,
        bindings: ['approved'],
      },
    ];

    for (const q of queries) {
      const res = await db.raw(q.sql, q.bindings);
      const rows = (res.rows as Array<{ 'QUERY PLAN': string }>).map((r) => r['QUERY PLAN']);
      const execLine = rows.find((l) => l.includes('Execution Time:')) || '';
      console.log(`=== ${q.name} ===`);
      console.log(rows.slice(0, 6).join('\n'));
      if (execLine) console.log(execLine.trim());
    }
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
