import type { Knex } from 'knex';
import { pickCol } from '../../server/db/rowMapper.js';
import { deriveSeedPassword } from '../../server/services/passwordService.js';

export const TEST_SEED_PASSWORD_SECRET =
  process.env.SEED_PASSWORD_SECRET || 'test-seed-password-secret-at-least-32-chars';

export interface LoginSessionResult {
  accessToken: string;
  user: {
    id: string;
    phone: string;
    name: string;
    activeRole: string;
    roles: string[];
  };
  setCookie: string | null;
}

export async function loginSeededUser(
  baseUrl: string,
  db: Knex,
  phone: string,
  role?: string,
  seedSecret = TEST_SEED_PASSWORD_SECRET,
): Promise<LoginSessionResult> {
  const row = await db('app_user').where({ phone_e164: phone }).first();
  if (!row) throw new Error(`Seeded user not found for phone ${phone}`);
  const userId = String(pickCol(row, 'id'));
  const password = deriveSeedPassword(userId, seedSecret);

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  const loginJson = (await loginRes.json()) as {
    success?: boolean;
    data?: { accessToken: string; user: LoginSessionResult['user'] };
    error?: { message?: string };
  };
  if (!loginRes.ok || !loginJson.success || !loginJson.data) {
    throw new Error(`Password login failed for ${phone}: ${loginRes.status} ${loginJson.error?.message || ''}`);
  }

  let accessToken = loginJson.data.accessToken;
  let user = loginJson.data.user;
  let setCookie = loginRes.headers.get('set-cookie');

  if (role && user.activeRole !== role) {
    const swRes = await fetch(`${baseUrl}/api/auth/switch-role`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ role }),
    });
    const swJson = (await swRes.json()) as {
      success?: boolean;
      data?: { accessToken: string; activeRole?: string; roles?: string[]; user?: LoginSessionResult['user'] };
      error?: { message?: string };
    };
    if (!swRes.ok || !swJson.success || !swJson.data) {
      throw new Error(`switch-role to ${role} failed for ${phone}: ${swRes.status} ${swJson.error?.message || ''}`);
    }
    accessToken = swJson.data.accessToken;
    if (swJson.data.user) {
      user = swJson.data.user;
    } else {
      user = { ...user, activeRole: swJson.data.activeRole || role, roles: swJson.data.roles || user.roles };
    }
    if (swRes.headers.get('set-cookie')) {
      setCookie = swRes.headers.get('set-cookie');
    }
  }

  return { accessToken, user, setCookie };
}
