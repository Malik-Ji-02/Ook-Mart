import crypto from 'node:crypto';
import { COMMON_PASSWORDS_LIST } from '../data/commonPasswordsData.js';

const COMMON_PASSWORDS = new Set(COMMON_PASSWORDS_LIST);

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const UNAMBIGUOUS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';

// Precomputed valid hash so unknown-phone logins take constant scrypt time
const DUMMY_SALT = Buffer.from('0123456789abcdef0123456789abcdef', 'hex');
const DUMMY_DERIVED = crypto.scryptSync('dummy-timing-guard-password', DUMMY_SALT, SCRYPT_KEYLEN, {
  N: SCRYPT_N,
  r: SCRYPT_R,
  p: SCRYPT_P,
});
const DUMMY_SCRYPT_HASH = `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${DUMMY_SALT.toString('base64')}$${DUMMY_DERIVED.toString('base64')}`;

function applyPepper(password: string, pepper?: string): string {
  const cleanPepper = (pepper || '').trim();
  if (!cleanPepper) return password;
  return crypto.createHmac('sha256', cleanPepper).update(password).digest('hex');
}

function scryptAsync(secret: string, salt: Buffer, n: number, r: number, p: number, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(secret, salt, keylen, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string, pepper?: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const input = applyPepper(password, pepper);
  const derived = await scryptAsync(input, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P, SCRYPT_KEYLEN);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
  pepper?: string,
): Promise<{ ok: boolean; needsRehash: boolean }> {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return { ok: false, needsRehash: false };
  }
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], 'base64');
  const expected = Buffer.from(parts[5], 'base64');
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p) || salt.length === 0 || expected.length === 0) {
    return { ok: false, needsRehash: false };
  }

  const input = applyPepper(password, pepper);
  const actual = await scryptAsync(input, salt, n, r, p, expected.length);
  const ok = actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  const needsRehash = ok && (n !== SCRYPT_N || r !== SCRYPT_R || p !== SCRYPT_P || expected.length !== SCRYPT_KEYLEN);
  return { ok, needsRehash };
}

export async function verifyDummyPassword(password: string, pepper?: string): Promise<void> {
  await verifyPassword(password, DUMMY_SCRYPT_HASH, pepper);
}

export interface PasswordPolicyResult {
  valid: boolean;
  error?: string;
  strength: 'weak' | 'fair' | 'strong';
}

export function validatePasswordPolicy(
  password: string,
  opts: { isAdmin?: boolean; phone?: string; name?: string } = {},
): PasswordPolicyResult {
  const minLen = opts.isAdmin ? 12 : 8;
  if (typeof password !== 'string' || password.length < minLen) {
    return { valid: false, error: `Password must be at least ${minLen} characters.`, strength: 'weak' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must not exceed 128 characters.', strength: 'weak' };
  }

  const lower = password.trim().toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    return { valid: false, error: 'This password is too common. Choose a stronger password.', strength: 'weak' };
  }

  if (opts.phone) {
    const cleanPhone = opts.phone.replace(/\D/g, '');
    const last10 = cleanPhone.slice(-10);
    const pwDigits = password.replace(/\D/g, '');
    if (pwDigits && (pwDigits === cleanPhone || (last10.length === 10 && pwDigits === last10))) {
      return { valid: false, error: 'Password cannot be your phone number.', strength: 'weak' };
    }
  }

  if (opts.name) {
    const cleanName = opts.name.trim().toLowerCase();
    if (cleanName.length >= 3 && lower === cleanName) {
      return { valid: false, error: 'Password cannot match your name.', strength: 'weak' };
    }
  }

  let variety = 0;
  if (/[a-z]/.test(password)) variety++;
  if (/[A-Z]/.test(password)) variety++;
  if (/\d/.test(password)) variety++;
  if (/[^A-Za-z0-9]/.test(password)) variety++;
  const strength = password.length >= 12 && variety >= 3 ? 'strong' : password.length >= 10 || variety >= 2 ? 'fair' : 'weak';

  return { valid: true, strength };
}

/**
 * Deterministic 14-character synthetic seed password derived via HMAC-SHA256(secret, userKey).
 * Never logged to console; written only to gitignored .local/test-credentials.md.
 */
export function deriveSeedPassword(userKey: string, seedPasswordSecret: string): string {
  const clean = seedPasswordSecret.trim();
  if (!clean) {
    throw new Error('SEED_PASSWORD_SECRET is required to derive seed passwords.');
  }
  const digest = crypto.createHmac('sha256', clean).update(userKey).digest();
  let out = '';
  for (let i = 0; i < 14; i++) {
    out += UNAMBIGUOUS_ALPHABET[digest[i] % UNAMBIGUOUS_ALPHABET.length];
  }
  return out;
}
