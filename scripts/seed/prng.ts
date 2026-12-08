import crypto from 'node:crypto';

/** Fixed namespace UUID (RFC 4122) so all seed UUIDv5 IDs are 100% deterministic. */
export const OOKMART_SEED_NS = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';

/** Fixed base UTC timestamp (2026-12-01T08:00:00Z) for reproducible seed timestamps. */
export const SEED_BASE_MS = Date.parse('2026-12-01T08:00:00.000Z');

function uuidToBytes(uuid: string): Buffer {
  const hex = uuid.replace(/-/g, '');
  if (hex.length !== 32) {
    throw new Error(`Invalid namespace UUID: ${uuid}`);
  }
  return Buffer.from(hex, 'hex');
}

/** Generates a deterministic lowercase 36-char RFC 4122 UUIDv5 from name + namespace. */
export function uuidV5(name: string, namespace: string = OOKMART_SEED_NS): string {
  const nsBytes = uuidToBytes(namespace);
  const hash = crypto.createHash('sha1').update(nsBytes).update(name, 'utf8').digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10xx

  const h = bytes.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** Deterministic PRNG (FNV-1a seed + mulberry32) returning [0, 1). */
export function createSeedRng(seedLabel: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedLabel.length; i++) {
    h ^= seedLabel.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function seedTimestamp(offsetMinutes: number): Date {
  return new Date(SEED_BASE_MS + offsetMinutes * 60_000);
}
