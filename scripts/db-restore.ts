import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const fileArg = process.argv.find((a) => a.startsWith('--file='));
if (!fileArg) {
  console.error('[db:restore] Missing --file=<path-to-sql>');
  process.exit(1);
}

const sqlFile = path.resolve(fileArg.slice('--file='.length));
if (!fs.existsSync(sqlFile)) {
  console.error('[db:restore] Backup file not found:', sqlFile);
  process.exit(1);
}

const useDev = process.argv.includes('--confirm-dev');
const target = useDev ? process.env.DATABASE_URL : process.env.TEST_DATABASE_URL;
if (!target) {
  console.error('[db:restore] Target database URL is not configured (use TEST_DATABASE_URL by default, or --confirm-dev).');
  process.exit(1);
}

const parsed = new URL(target);
const dbName = parsed.pathname.replace(/^\//, '');
if (!useDev && !dbName.endsWith('_test')) {
  console.error(`[db:restore] Refusing to restore into non-test DB "${dbName}" without --confirm-dev.`);
  process.exit(1);
}

const start = Date.now();
const res = spawnSync('psql', [target, '-v', 'ON_ERROR_STOP=1', '-f', sqlFile], {
  encoding: 'utf8',
});
if (res.status !== 0) {
  console.error('[db:restore] psql restore failed:', res.stderr);
  process.exit(res.status ?? 1);
}

console.log(
  JSON.stringify({
    ok: true,
    action: 'db:restore',
    targetDb: dbName,
    file: path.relative(process.cwd(), sqlFile),
    durationMs: Date.now() - start,
  }),
);
