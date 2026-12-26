import fs from 'node:fs';
import path from 'node:path';
import type { Knex } from 'knex';
import { newUuid } from '../../server/db/rowMapper.js';
import { deriveSeedPassword, hashPassword } from '../../server/services/passwordService.js';

/**
 * Assigns a deterministic HMAC-derived password to every seeded user in user_credential
 * and writes gitignored .local/test-credentials.md without printing passwords to stdout.
 */
export async function seedCredentialsAndWriteFile(
  trx: Knex.Transaction,
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const secret = (env.SEED_PASSWORD_SECRET || '').trim();
  if (!secret) {
    throw new Error('SEED_PASSWORD_SECRET must be set before seeding user credentials.');
  }
  const pepper = env.PASSWORD_PEPPER;

  const users = await trx('app_user')
    .select('id', 'full_name', 'phone_e164')
    .orderBy('phone_e164', 'asc');
  const roleLinks = await trx('user_role_link').select('user_id', 'role_code', 'is_active', 'pend_activ');

  const rolesByUser = new Map<string, string[]>();
  for (const r of roleLinks) {
    const uid = r.user_id as string;
    const list = rolesByUser.get(uid) ?? [];
    const suffix = r.pend_activ ? ' (pending)' : r.is_active ? '' : ' (inactive)';
    list.push(`${r.role_code as string}${suffix}`);
    rolesByUser.set(uid, list);
  }

  const rowsForFile: Array<{ phone: string; roles: string; password: string; name: string }> = [];
  const now = new Date();

  for (const u of users) {
    const uid = u.id as string;
    const phone = u.phone_e164 as string;
    const name = u.full_name as string;
    const password = deriveSeedPassword(uid, secret);
    const pwHash = await hashPassword(password, pepper);

    const existingCred = await trx('user_credential').where({ user_id: uid }).first();
    if (existingCred) {
      await trx('user_credential')
        .where({ user_id: uid })
        .update({
          pw_hash: pwHash,
          pw_updated_utc: now,
          must_set_pw: 0,
          failed_count: 0,
          locked_until_utc: null,
        });
    } else {
      await trx('user_credential').insert({
        id: newUuid(),
        user_id: uid,
        pw_hash: pwHash,
        pw_updated_utc: now,
        must_set_pw: 0,
        failed_count: 0,
        locked_until_utc: null,
        last_login_utc: null,
        reauth_until_utc: null,
      });
    }

    rowsForFile.push({
      phone,
      roles: (rolesByUser.get(uid) ?? ['customer']).join(', '),
      password,
      name,
    });
  }

  if (env.WRITE_SEED_CREDENTIALS_FILE !== 'false') {
    const dir = path.resolve(process.cwd(), '.local');
    fs.mkdirSync(dir, { recursive: true });
    const lines = [
      '# Ook Mart — Local Dev Seed Credentials (Git-Ignored)',
      '',
      '> Generated automatically by `npm run db:seed` using `SEED_PASSWORD_SECRET`. Never commit or share.',
      '',
      '| Phone | Roles | Password | Description |',
      '| :--- | :--- | :--- | :--- |',
      ...rowsForFile.map((r) => `| \`${r.phone}\` | ${r.roles} | \`${r.password}\` | ${r.name} |`),
      '',
    ];
    fs.writeFileSync(path.join(dir, 'test-credentials.md'), lines.join('\n'), 'utf8');
  }
}
