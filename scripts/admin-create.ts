import 'dotenv/config';
import { createKnex, withTransaction } from '../server/db/knex.js';
import { newUuid } from '../server/db/rowMapper.js';
import { UserRepo } from '../server/repositories/UserRepo.js';
import { normalizeIndianPhone } from '../server/services/otpService.js';
import { hashPassword, validatePasswordPolicy } from '../server/services/passwordService.js';

function readArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

async function promptHiddenPassword(label: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error('Interactive TTY is required for hidden admin password entry.');
  }
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    process.stdout.write(label);
    let buf = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const cleanup = () => {
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
      stdin.removeListener('data', onData);
    };

    const onData = (ch: string) => {
      if (ch === '\r' || ch === '\n') {
        process.stdout.write('\n');
        cleanup();
        resolve(buf);
      } else if (ch === '\u0003') {
        process.stdout.write('\n');
        cleanup();
        reject(new Error('Aborted by user.'));
      } else if (ch === '\u007f' || ch === '\b') {
        if (buf.length > 0) buf = buf.slice(0, -1);
      } else {
        buf += ch;
      }
    };
    stdin.on('data', onData);
  });
}

export async function runAdminBootstrap(
  argv: string[],
  env: NodeJS.ProcessEnv = process.env,
  passwordReader?: () => Promise<{ password: string; confirm: string }>,
): Promise<void> {
  if (!argv.includes('--confirm')) {
    throw new Error('Refusing admin bootstrap without explicit --confirm flag.');
  }
  if (argv.some((a) => a === '--password' || a.startsWith('--password=') || a === '-p')) {
    throw new Error('Passwords must never be passed as CLI arguments; use the interactive hidden prompt.');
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

  const creds = passwordReader
    ? await passwordReader()
    : {
        password: await promptHiddenPassword('Enter admin password (>= 12 chars): '),
        confirm: await promptHiddenPassword('Confirm admin password: '),
      };
  if (creds.password !== creds.confirm) {
    throw new Error('Passwords do not match.');
  }
  const policy = validatePasswordPolicy(creds.password, { isAdmin: true, phone: phoneE164, name: fullName });
  if (!policy.valid) {
    throw new Error(policy.error || 'Admin password does not meet policy requirements.');
  }
  const pwHash = await hashPassword(creds.password, env.PASSWORD_PEPPER);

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

      const now = new Date();
      const existingCred = await trx('user_credential').where({ user_id: user.id }).first();
      if (existingCred) {
        await trx('user_credential')
          .where({ user_id: user.id })
          .update({ pw_hash: pwHash, pw_updated_utc: now, must_set_pw: 0, failed_count: 0, locked_until_utc: null });
      } else {
        await trx('user_credential').insert({
          id: newUuid(),
          user_id: user.id,
          pw_hash: pwHash,
          pw_updated_utc: now,
          must_set_pw: 0,
          failed_count: 0,
          locked_until_utc: null,
          last_login_utc: null,
          reauth_until_utc: null,
        });
      }

      await trx('audit_event').insert({
        id: newUuid(),
        actor_user_id: user.id,
        entity_kind: 'app_user',
        entity_id: user.id,
        action_code: 'admin.bootstrap',
        payload_json: JSON.stringify({ phoneE164, env: env.NODE_ENV || 'development' }),
        created_utc: now,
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
