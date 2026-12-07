import 'dotenv/config';
import assert from 'node:assert/strict';
import oracledb from 'oracledb';
import { createKnex, withTransaction } from '../server/db/knex.js';
import { readOracleEnvConfig } from '../server/db/oracleConfig.js';
import { newUuid } from '../server/db/rowMapper.js';
import { ShopRepo } from '../server/repositories/ShopRepo.js';
import { UserRepo } from '../server/repositories/UserRepo.js';

/**
 * Oracle Autonomous Database (Always Free) Verification Script.
 * Uses node-oracledb Thin mode (no Oracle Instant Client required).
 * Pending owner setup: populate ORACLE_USER, ORACLE_PASSWORD, ORACLE_CONNECT_STRING
 * (and optional external ORACLE_WALLET_DIR / ORACLE_WALLET_PASSWORD) in .env first.
 */
async function main() {
  // Validates presence of ORACLE_* env vars and ensures wallet dir is outside repo (never logs secrets).
  readOracleEnvConfig(process.env);
  assert.equal(oracledb.thin, true, 'Expected node-oracledb to run in Thin mode');

  const db = createKnex({ client: 'oracledb' });

  try {
    console.log('[verify-oracle] Running migrations up -> down -> up in Thin mode...');
    await db.migrate.latest();
    await db.migrate.rollback(undefined, true);
    const [batch, applied] = await db.migrate.latest();
    console.log(`[verify-oracle] Migrations re-applied cleanly (batch ${batch}, files=${applied.length}).`);

    // Smoke test UserRepo, ShopRepo, rowMapper parity, and transaction rollback inside rollback test
    const users = new UserRepo(db);
    const shops = new ShopRepo(db);
    const tag = Date.now().toString().slice(-6);
    const phone = `+9190009${tag}`;

    await assert.rejects(
      () =>
        withTransaction(db, async (trx) => {
          const u = await users.upsertUser(
            {
              id: newUuid(),
              fullName: 'Oracle Smoke User',
              phoneE164: phone,
              emailAddr: '', // verifies '' normalized to NULL on both engines
            },
            trx,
          );
          assert.equal(u.emailAddr, null);
          assert.equal(typeof u.isActive, 'boolean');
          assert.match(u.createdUtc, /Z$/);

          await users.grantRole(u.id, 'shopkeeper', trx);
          await shops.upsertShop(
            {
              id: newUuid(),
              ownerUserId: u.id,
              storeName: 'Oracle Smoke Store',
              storeKind: 'retail',
              billCat: 'local',
              latDec: 29.3885,
              lngDec: 76.9652,
            },
            trx,
          );
          throw new Error('INTENTIONAL_ROLLBACK_CHECK');
        }),
      /INTENTIONAL_ROLLBACK_CHECK/,
    );

    const leaked = await users.findByPhone(phone);
    assert.equal(leaked, null, 'Transaction rollback should leave zero persisted rows');
    console.log('[verify-oracle] Thin mode smoke + transaction rollback passed cleanly.');
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error('[verify-oracle] FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
