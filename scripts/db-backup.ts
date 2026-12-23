import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const target = process.argv.includes('--test') ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!target) {
  console.error('[db:backup] Missing DATABASE_URL / TEST_DATABASE_URL.');
  process.exit(1);
}

const outDir = path.resolve('backups');
fs.mkdirSync(outDir, { recursive: true });
const outArg = process.argv.find((a) => a.startsWith('--out='));
const outFile = outArg
  ? path.resolve(outArg.slice('--out='.length))
  : path.join(outDir, `ookmart-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`);

const start = Date.now();
const res = spawnSync('pg_dump', ['--clean', '--if-exists', '--no-owner', '--no-privileges', target, '-f', outFile], {
  encoding: 'utf8',
});

if (res.status !== 0) {
  console.error('[db:backup] pg_dump failed:', res.stderr);
  process.exit(res.status ?? 1);
}

const sizeBytes = fs.statSync(outFile).size;
console.log(
  JSON.stringify({
    ok: true,
    action: 'db:backup',
    file: path.relative(process.cwd(), outFile),
    sizeBytes,
    durationMs: Date.now() - start,
  }),
);
