import 'dotenv/config';
import assert from 'node:assert/strict';
import { createKnex } from '../../server/db/knex.js';
import { newUuid, parseDbTimestampToUtcIso } from '../../server/db/rowMapper.js';
import { UserRepo } from '../../server/repositories/UserRepo.js';

async function main() {
  const testUrl = process.env.TEST_DATABASE_URL;
  assert.ok(testUrl, 'TEST_DATABASE_URL must be set');
  const db = createKnex({ connectionString: testUrl });

  try {
    const tzRes = await db.raw<{ rows: Array<{ TimeZone: string }> }>('SHOW TIME ZONE');
    const sessionTz = tzRes.rows[0]?.TimeZone;
    assert.equal(sessionTz, 'UTC', `Expected PG session TimeZone UTC under process TZ=${process.env.TZ}`);

    const userRepo = new UserRepo(db);
    const id = newUuid();
    const knownIso = '2026-12-07T09:15:30.000Z';

    // Insert via repository then set explicit UTC timestamp to verify both write & read paths across TZ values
    const phone = `+9198999${Math.floor(10000 + Math.random() * 89999)}`;
    await userRepo.upsertUser({ id, fullName: 'TZ Test User', phoneE164: phone });
    await db('app_user').where({ id }).update({ created_utc: new Date(knownIso), updated_utc: new Date(knownIso) });

    // Also inspect PostgreSQL wire formatting via raw TIMESTAMP WITHOUT TIME ZONE cast to ensure OID 1114 parser works cleanly
    const rawCheck = await db.raw<{ rows: Array<{ ts_no_tz: unknown; ts_with_tz: unknown }> }>(
      'SELECT created_utc::timestamp AS ts_no_tz, created_utc AS ts_with_tz FROM app_user WHERE id = ?',
      [id],
    );
    const noTzIso = parseDbTimestampToUtcIso(rawCheck.rows[0].ts_no_tz);
    const withTzIso = parseDbTimestampToUtcIso(rawCheck.rows[0].ts_with_tz);
    const fetched = await userRepo.findById(id);

    assert.ok(fetched);
    assert.equal(noTzIso, knownIso);
    assert.equal(withTzIso, knownIso);
    assert.equal(fetched.createdUtc, knownIso);

    await db('app_user').where({ id }).delete();
    console.log(JSON.stringify({ tz: process.env.TZ || 'default', sessionTz, createdUtc: fetched.createdUtc, noTzIso }));
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error('[tzWorker] FAILED:', err);
  process.exit(1);
});
