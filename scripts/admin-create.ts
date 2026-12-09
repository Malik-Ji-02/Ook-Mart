import 'dotenv/config';
import { createKnex, withTransaction } from '../server/db/knex.js';
import { newUuid } from '../server/db/rowMapper.js';
import { UserRepo } from '../server/repositories/UserRepo.js';
import { normalizeIndianPhone } from '../server/services/otpService.js';

function readArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

export async function runAdminBootstrap(argv: string[], env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (!argv.includes('--confirm')) {
    throw new Error('Refusing admin bootstrap without explicit --confirm flag.');
  }

  const dbUrl = env.DATABASE_URL || '';
  const isProd = env.NODE_ENV === 'production';
  if (isProd && env.ADMIN_BOOTSTRAP !== 'true') {
    throw new Error('Refusing admin bootstrap in NODE_ENV=production unless ADMIN_BOOTSTRAP=true is explicitly set.');
  }
  if (!isProd && dbUrl) {
    const parsed = new URL(dbUrl);
    if (!['localhost', '127.0.0.1'].includes(parsed.hostname)) {
      throw new Error(`Refusing non-local admin bootstrap against ${parsed.hostname} without NODE_ENV=production + ADMIN_BOOTSTRAP=true.`);
    }
  }

  const phoneRaw = readArg('--phone') || env.ADMIN_PHONE;
  const fullName = (readArg('--name') || env.ADMIN_NAME || 'Ook Mart Operator').trim();
  const emailAddr = (readArg('--email') || env.ADMIN_EMAIL || '').trim() || null;

  if (!phoneRaw) {
    throw new Error('Missing --phone +91... (or ADMIN_PHONE env var).');
  }
  const phoneE164 = normalizeIndianPhone(phoneRaw);
  if (fullName.length < 2 || fullName.length > 80) {
    throw new Error('Admin name must be 2 to 80 characters.');
  }

  const db = createKnex({ connectionString: dbUrl || undefined });
  try {
    await withTransaction(db, async (trx) => {
      const users = new UserRepo(db);
      const existing = await users.findByPhone(phoneE164, trx);
      const user = await users.upsertUser(
        {
          id: existing?.id,
          fullName,
          phoneE164,
          emailAddr: emailAddr ?? existing?.emailAddr ?? null,
          cityCode: existing?.cityCode ?? 'panipat_in',
          isActive: true,
        },
        trx,
      );
      await users.activateRole(user.id, 'customer', trx);
      await users.activateRole(user.id, 'admin', trx);
      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: user.id,
        entity_kind: 'app_user',
        entity_id: user.id,
        action_code: 'admin.bootstrap',
        payload_json: JSON.stringify({ phoneE164, env: env.NODE_ENV || 'development' }),
        created_utc: new Date(),
      });
      console.log(`[admin:create] Admin role granted to user ${user.id} (${fullName}, ${phoneE164}).`);
    });
  } finally {
    await db.destroy();
  }
}

const isEntrypoint = process.argv[1]?.endsWith('admin-create.ts') || process.argv[1]?.endsWith('admin-create.js');
if (isEntrypoint) {
  runAdminBootstrap(process.argv, process.env).catch((err) => {
    console.error('[admin:create] FAILED:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
