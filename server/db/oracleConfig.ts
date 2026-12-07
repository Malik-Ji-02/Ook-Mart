import path from 'path';
import type { Knex } from 'knex';

export interface OracleEnvConfig {
  user: string;
  password: string;
  connectString: string;
  walletDir?: string;
  walletPassword?: string;
}

/** Reads Oracle Always Free Autonomous DB connection settings from environment variables only. */
export function readOracleEnvConfig(env: NodeJS.ProcessEnv = process.env): OracleEnvConfig {
  const user = (env.ORACLE_USER || '').trim();
  const password = env.ORACLE_PASSWORD || '';
  const connectString = (env.ORACLE_CONNECT_STRING || '').trim();
  const walletDir = (env.ORACLE_WALLET_DIR || '').trim() || undefined;
  const walletPassword = env.ORACLE_WALLET_PASSWORD || undefined;

  if (!user || !password || !connectString) {
    throw new Error(
      'Oracle configuration incomplete: ORACLE_USER, ORACLE_PASSWORD, and ORACLE_CONNECT_STRING must be set in .env.',
    );
  }

  if (walletDir) {
    const resolvedWallet = path.resolve(walletDir);
    const repoRoot = path.resolve(process.cwd());
    if (resolvedWallet === repoRoot || resolvedWallet.startsWith(repoRoot + path.sep)) {
      throw new Error(
        'Unsafe ORACLE_WALLET_DIR: wallet directory must reside strictly outside the repository directory.',
      );
    }
  }

  return { user, password, connectString, walletDir, walletPassword };
}

/**
 * Builds a Knex config targeting Oracle Autonomous Database using node-oracledb Thin mode.
 * Does NOT call oracledb.initOracleClient(), keeping execution 100% Thin mode.
 */
export function buildOracleKnexConfig(
  poolMax: number = 20,
  migrationsDir?: string,
  env: NodeJS.ProcessEnv = process.env,
): Knex.Config {
  const cfg = readOracleEnvConfig(env);
  const cappedPoolMax = Math.min(20, Math.max(1, Math.floor(poolMax)));

  const connectionConfig: Record<string, unknown> = {
    user: cfg.user,
    password: cfg.password,
    connectString: cfg.connectString,
  };

  if (cfg.walletDir) {
    connectionConfig.walletLocation = cfg.walletDir;
    connectionConfig.configDir = cfg.walletDir;
    if (cfg.walletPassword) {
      connectionConfig.walletPassword = cfg.walletPassword;
    }
  }

  return {
    client: 'oracledb',
    connection: connectionConfig,
    pool: {
      min: 1,
      max: cappedPoolMax,
      afterCreate: (conn: { execute: (sql: string) => Promise<unknown> }, done: (err: Error | null, conn: unknown) => void) => {
        conn
          .execute("ALTER SESSION SET TIME_ZONE = 'UTC'")
          .then(() => done(null, conn))
          .catch((err: Error) => done(err, conn));
      },
    },
    migrations: {
      tableName: 'knex_migrations',
      ...(migrationsDir ? { directory: migrationsDir } : {}),
    },
  };
}
