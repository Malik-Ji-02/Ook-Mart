import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import type { FullConfig } from '@playwright/test';
import { assertSeedAllowed } from '../../server/config/envGuard.js';
import { createKnex } from '../../server/db/knex.js';
import { seedAll } from '../../scripts/seed/index.js';

export default async function globalSetup(_config: FullConfig) {
  const repoRoot = path.resolve(process.cwd());
  const fixturePath = path.resolve(repoRoot, 'tests/fixtures/wemart.test.sqlite');
  const targetPath = process.env.SQLITE_PATH;

  if (!targetPath) {
    throw new Error('Playwright globalSetup: SQLITE_PATH must be set before launching tests.');
  }

  const resolvedTarget = path.resolve(targetPath);
  if (resolvedTarget === repoRoot || resolvedTarget.startsWith(repoRoot + path.sep)) {
    throw new Error(`Unsafe SQLITE_PATH inside repo: ${resolvedTarget}`);
  }

  if (!fs.existsSync(resolvedTarget)) {
    fs.copyFileSync(fixturePath, resolvedTarget);
  }

  // Ensure seeded ookmart_test PostgreSQL database is clean & fresh before smoke tests
  const testDbUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!testDbUrl) {
    throw new Error('Playwright globalSetup: TEST_DATABASE_URL is required.');
  }
  assertSeedAllowed(
    { ...process.env, NODE_ENV: 'development', ALLOW_DEV_SEED: 'true', DATABASE_URL: testDbUrl },
    { requireDevNodeEnv: true },
  );
  const db = createKnex({ connectionString: testDbUrl });
  try {
    await db.migrate.rollback(undefined, true);
    await db.migrate.latest();
    await seedAll(db, { ...process.env, NODE_ENV: 'development', ALLOW_DEV_SEED: 'true' });
  } finally {
    await db.destroy();
  }

  return async () => {
    for (const suffix of ['', '-wal', '-shm']) {
      const p = `${resolvedTarget}${suffix}`;
      if (fs.existsSync(p)) {
        try {
          fs.unlinkSync(p);
        } catch {}
      }
    }
  };
}
