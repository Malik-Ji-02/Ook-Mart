import crypto from 'node:crypto';
import { resolveOtpHmacSecret } from '../tokenService.js';

function deriveAesKey(env: NodeJS.ProcessEnv): Buffer {
  const secret = resolveOtpHmacSecret(env);
  return crypto.createHash('sha256').update(`deliv-pin-aes:${secret}`).digest();
}

export function generateDeliveryPin(): string {
  const n = crypto.randomInt(1000, 10000);
  return String(n);
}

export function hashDeliveryPin(jobId: string, pin: string, env: NodeJS.ProcessEnv = process.env): string {
  const secret = resolveOtpHmacSecret(env);
  return crypto.createHmac('sha256', secret).update(`${jobId}:${pin.trim()}`).digest('hex');
}

export function verifyDeliveryPinHash(
  jobId: string,
  candidatePin: string,
  expectedHash: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const clean = candidatePin.trim();
  if (!/^\d{4}$/.test(clean) || !expectedHash) return false;
  const candidateHash = hashDeliveryPin(jobId, clean, env);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function encryptDeliveryPin(pin: string, env: NodeJS.ProcessEnv = process.env): string {
  const key = deriveAesKey(env);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(pin, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${enc.toString('hex')}`;
}

export function decryptDeliveryPin(payload: string | null, env: NodeJS.ProcessEnv = process.env): string | null {
  if (!payload) return null;
  const parts = payload.split('.');
  if (parts.length !== 3) return null;
  try {
    const key = deriveAesKey(env);
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const data = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
