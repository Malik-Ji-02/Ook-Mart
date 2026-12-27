import crypto from 'node:crypto';
import { DEV_DEFAULT_JWT_SECRET, DEV_DEFAULT_OTP_SECRET } from '../config/envGuard.js';
import type { CanonicalRoleCode } from '../repositories/interfaces.js';

export interface AccessTokenClaims {
  sub: string;
  activeRole: CanonicalRoleCode;
  roles: CanonicalRoleCode[];
  iat: number;
  exp: number;
  jti: string;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function fromBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function resolveJwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  const val = (env.JWT_SECRET || '').trim();
  if (val) return val;
  if ((env.NODE_ENV || 'development').trim().toLowerCase() === 'production') {
    throw new Error('JWT_SECRET missing in production');
  }
  return DEV_DEFAULT_JWT_SECRET;
}

export function resolveOtpHmacSecret(env: NodeJS.ProcessEnv = process.env): string {
  const val = (env.OTP_HMAC_SECRET || '').trim();
  if (val) return val;
  if ((env.NODE_ENV || 'development').trim().toLowerCase() === 'production') {
    throw new Error('OTP_HMAC_SECRET missing in production');
  }
  return DEV_DEFAULT_OTP_SECRET;
}

export function hmacSha256Hex(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export function signAccessJwt(
  payload: { sub: string; activeRole: CanonicalRoleCode; roles: CanonicalRoleCode[] },
  secret: string,
  ttlSec = 900,
  minIatSec?: number,
): string {
  const nowSec = Math.max(Math.floor(Date.now() / 1000), minIatSec ?? 0);
  const fullClaims: AccessTokenClaims = {
    sub: payload.sub,
    activeRole: payload.activeRole,
    roles: payload.roles,
    iat: nowSec,
    exp: nowSec + Math.max(1, ttlSec),
    jti: crypto.randomUUID(),
  };

  const headerB64 = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const claimsB64 = toBase64Url(JSON.stringify(fullClaims));
  const signingInput = `${headerB64}.${claimsB64}`;
  const sig = crypto.createHmac('sha256', secret).update(signingInput, 'utf8').digest('base64url');
  return `${signingInput}.${sig}`;
}

export function verifyAccessJwt(token: string, secret: string): AccessTokenClaims {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }
  const [headerB64, claimsB64, sigB64] = parts;
  const header = JSON.parse(fromBase64Url(headerB64)) as { alg?: string; typ?: string };
  if (header.alg !== 'HS256' || header.typ !== 'JWT') {
    throw new Error('Unsupported JWT header');
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${claimsB64}`, 'utf8')
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new Error('Invalid JWT signature');
  }

  const claims = JSON.parse(fromBase64Url(claimsB64)) as AccessTokenClaims;
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || claims.exp <= nowSec) {
    throw new Error('JWT expired');
  }
  if (!claims.sub || !claims.activeRole || !Array.isArray(claims.roles)) {
    throw new Error('Incomplete JWT claims');
  }
  return claims;
}

/** 256 bits of cryptographic randomness for opaque refresh tokens. */
export function generateOpaqueRefreshToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/** At least 128 bits of cryptographic randomness for customer in-store QR tokens. */
export function generateCustomerQrToken(): string {
  return `OOK-QR-${crypto.randomBytes(16).toString('hex')}`;
}

export function parseCookieHeader(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  const result: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) result[key] = val;
  }
  return result;
}
