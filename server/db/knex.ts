import path from 'path';
import { fileURLToPath } from 'url';
import knex, { type Knex } from 'knex';
import pg from 'pg';
import { buildOracleKnexConfig } from './oracleConfig.js';
import { parseDbTimestampToUtcIso } from './rowMapper.js';

export type SupportedDbClient = 'pg' | 'oracledb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let pgParsersRegistered = false;

/** Configures node-postgres so TIMESTAMP / TIMESTAMPTZ values always read as UTC ISO strings regardless of process TZ. */
export function registerPgUtcTypeParsers(): void {
  if (pgParsersRegistered) return;
  pgParsersRegistered = true;

  // OID 1114 = TIMESTAMP WITHOUT TIME ZONE; OID 1184 = TIMESTAMPTZ
  pg.types.setTypeParser(1114, (val: string) => parseDbTimestampToUtcIso(val));
  pg.types.setTypeParser(1184, (val: string) => parseDbTimestampToUtcIso(val));
}

export function resolvePoolMax(raw?: number | string): number {
  const n = Number(raw ?? process.env.DB_POOL_MAX ?? 20);
  if (!Number.isFinite(n) || n < 1) return 20;
  return Math.min(20, Math.floor(n));
}

export function resolveDbClient(raw?: string): SupportedDbClient {
  const client = (raw ?? process.env.DB_CLIENT ?? 'pg').trim().toLowerCase();
  if (client === 'pg' || client === 'oracledb') return client;
  throw new Error(`Unsupported DB_CLIENT="${client}". Expected "pg" or "oracledb".`);
}

export interface CreateKnexOptions {
  client?: SupportedDbClient;
  connectionString?: string;
  poolMax?: number;
  migrationsDir?: string;
}

export function buildKnexConfig(options: CreateKnexOptions = {}): Knex.Config {
  const client = resolveDbClient(options.client);
  const poolMax = resolvePoolMax(options.poolMax);
  const migrationsDir = options.migrationsDir ?? path.join(__dirname, 'migrations');

  if (client === 'oracledb') {
    return buildOracleKnexConfig(poolMax, migrationsDir);
  }

  registerPgUtcTypeParsers();
  const connectionString = options.connectionString ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL must be configured when DB_CLIENT=pg.');
  }

  return {
    client: 'pg',
    connection: connectionString,
    pool: {
      min: 1,
      max: poolMax,
      afterCreate: (
        conn: { query: (sql: string, cb: (err?: Error) => void) => void },
        done: (err: Error | undefined, conn: unknown) => void,
      ) => {
        conn.query("SET TIME ZONE 'UTC'", (err?: Error) => done(err, conn));
      },
    },
    migrations: {
      tableName: 'knex_migrations',
      directory: migrationsDir,
    },
  };
}

export function createKnex(options: CreateKnexOptions = {}): Knex {
  return knex(buildKnexConfig(options));
}

let sharedDb: Knex | null = null;

export function getDb(): Knex {
  if (!sharedDb) {
    sharedDb = createKnex();
  }
  return sharedDb;
}

export async function closeDb(): Promise<void> {
  if (sharedDb) {
    await sharedDb.destroy();
    sharedDb = null;
  }
}

export async function withTransaction<T>(
  db: Knex,
  work: (trx: Knex.Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(work);
}
