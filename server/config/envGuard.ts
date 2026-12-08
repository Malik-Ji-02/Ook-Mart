import type { Knex } from 'knex';
import { createKnex } from '../db/knex.js';

export const SEED_PHONE_PREFIX = '+9190000000';
export const SEED_EMAIL_SUFFIX = '@ookmart.example.test';

/**
 * Synchronous validation of environment flags before serving traffic.
 * Fails closed when NODE_ENV === 'production' if dev flags or unsafe CORS settings are enabled.
 */
export function validateEnvFlags(env: NodeJS.ProcessEnv = process.env): void {
  const nodeEnv = (env.NODE_ENV || 'development').trim().toLowerCase();
  if (nodeEnv !== 'production') {
    return;
  }

  const violations: string[] = [];
  if ((env.ALLOW_DEV_AUTH || '').trim().toLowerCase() === 'true') {
    violations.push('ALLOW_DEV_AUTH=true is forbidden when NODE_ENV=production');
  }
  if ((env.ALLOW_DEV_SEED || '').trim().toLowerCase() === 'true') {
    violations.push('ALLOW_DEV_SEED=true is forbidden when NODE_ENV=production');
  }
  if ((env.MOCK_PAYMENT_PROVIDER || '').trim().toLowerCase() === 'true') {
    violations.push('MOCK_PAYMENT_PROVIDER=true is forbidden when NODE_ENV=production');
  }
  if (!(env.CORS_ALLOWED_ORIGINS || '').trim()) {
    violations.push('CORS_ALLOWED_ORIGINS must be set when NODE_ENV=production');
  }

  if (violations.length > 0) {
    throw new Error(`[ook-mart-api] FATAL: ${violations.join('; ')}.`);
  }
}

/**
 * Inspects app_user for dev seed markers (+9190000000xx phones or @ookmart.example.test emails)
 * using portable ANSI SQL LIKE predicates compatible with both PostgreSQL and Oracle.
 */
export async function hasSeedMarkersInDb(db: Knex): Promise<boolean> {
  const hasUsersTable = await db.schema.hasTable('app_user');
  if (!hasUsersTable) {
    return false;
  }

  const row = await db('app_user')
    .select('id')
    .where('phone_e164', 'like', `${SEED_PHONE_PREFIX}%`)
    .orWhere('email_addr', 'like', `%${SEED_EMAIL_SUFFIX}`)
    .first();

  return Boolean(row);
}

/**
 * Full startup guard executed before listening in production:
 * 1. Validates synchronous production environment flags.
 * 2. When NODE_ENV === 'production' and a database is configured (or injected), verifies no dev seed rows exist.
 */
export async function assertProdSafeStartup(
  env: NodeJS.ProcessEnv = process.env,
  dbOverride?: Knex,
): Promise<void> {
  validateEnvFlags(env);

  const nodeEnv = (env.NODE_ENV || 'development').trim().toLowerCase();
  if (nodeEnv !== 'production') {
    return;
  }

  const hasConfiguredDb = Boolean(
    dbOverride || (env.DATABASE_URL || '').trim() || (env.ORACLE_USER || '').trim(),
  );
  if (!hasConfiguredDb) {
    return;
  }

  const db = dbOverride ?? createKnex();
  try {
    const foundSeedRows = await hasSeedMarkersInDb(db);
    if (foundSeedRows) {
      throw new Error(
        '[ook-mart-api] FATAL: Dev seed data markers detected in database while NODE_ENV=production.',
      );
    }
  } finally {
    if (!dbOverride) {
      await db.destroy();
    }
  }
}

/** Ensures dev seed/reset scripts can never execute against production or without explicit ALLOW_DEV_SEED=true. */
export function assertSeedAllowed(
  env: NodeJS.ProcessEnv = process.env,
  options: { requireDevNodeEnv?: boolean } = {},
): void {
  const nodeEnv = (env.NODE_ENV || 'development').trim().toLowerCase();
  if (nodeEnv === 'production') {
    throw new Error('Refusing database seed/reset when NODE_ENV=production.');
  }
  if (options.requireDevNodeEnv && nodeEnv !== 'development') {
    throw new Error(
      `Refusing destructive database reset when NODE_ENV="${nodeEnv || 'unset'}" (expected "development").`,
    );
  }
  if ((env.ALLOW_DEV_SEED || '').trim().toLowerCase() !== 'true') {
    throw new Error('Refusing database seed/reset unless ALLOW_DEV_SEED=true is set in environment.');
  }
}
