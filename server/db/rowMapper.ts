import crypto from 'crypto';

const UUID_36_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function newUuid(): string {
  return crypto.randomUUID();
}

export function assertUuid36(value: string, fieldName = 'id'): string {
  if (typeof value !== 'string' || value.length !== 36 || !UUID_36_RE.test(value)) {
    throw new Error(`Invalid ${fieldName}: expected a 36-character UUID string.`);
  }
  return value.toLowerCase();
}

/** Normalizes empty strings to NULL so PostgreSQL and Oracle behave identically. */
export function toDbString(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value;
  return trimmed === '' ? null : trimmed;
}

export function toDbFlag(value: boolean | number): 0 | 1 {
  return value === true || value === 1 ? 1 : 0;
}

export function toDbUtcDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const iso = parseDbTimestampToUtcIso(value);
  return new Date(iso);
}

/** Picks a column case-insensitively (PostgreSQL returns lowercase keys; Oracle often returns uppercase). */
export function pickCol<T = unknown>(row: Record<string, unknown>, col: string): T {
  if (col in row) return row[col] as T;
  const upper = col.toUpperCase();
  if (upper in row) return row[upper] as T;
  const lower = col.toLowerCase();
  return row[lower] as T;
}

export function mapFlag(val: unknown): boolean {
  if (val === true || val === 1 || val === '1') return true;
  if (val === false || val === 0 || val === '0') return false;
  throw new Error(`Invalid flag value read from database: ${String(val)}`);
}

export function mapNumber(val: unknown, colName: string, options: { isInteger?: boolean } = {}): number {
  if (val === null || val === undefined) {
    throw new Error(`Unexpected NULL for required numeric column "${colName}".`);
  }
  if (typeof val === 'bigint') {
    if (val > BigInt(Number.MAX_SAFE_INTEGER) || val < BigInt(Number.MIN_SAFE_INTEGER)) {
      throw new RangeError(`Numeric column "${colName}" exceeds Number.MAX_SAFE_INTEGER: ${val.toString()}`);
    }
    return Number(val);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^-?\d+$/.test(trimmed)) {
      const bi = BigInt(trimmed);
      if (bi > BigInt(Number.MAX_SAFE_INTEGER) || bi < BigInt(Number.MIN_SAFE_INTEGER)) {
        throw new RangeError(`Numeric column "${colName}" exceeds Number.MAX_SAFE_INTEGER: ${trimmed}`);
      }
      return Number(bi);
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      throw new Error(`Non-finite numeric value in "${colName}": ${trimmed}`);
    }
    if (options.isInteger && !Number.isSafeInteger(parsed)) {
      throw new RangeError(`Integer column "${colName}" exceeds safe integer bounds: ${trimmed}`);
    }
    return parsed;
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) {
      throw new Error(`Non-finite number in "${colName}".`);
    }
    if (options.isInteger && !Number.isSafeInteger(val)) {
      throw new RangeError(`Money/integer column "${colName}" exceeds Number.MAX_SAFE_INTEGER: ${val}`);
    }
    return val;
  }
  throw new Error(`Unsupported numeric value type for "${colName}": ${typeof val}`);
}

export function mapMoney(val: unknown, colName: string): number {
  return mapNumber(val, colName, { isInteger: true });
}

export function mapOptionalMoney(val: unknown, colName: string): number | null {
  return val === null || val === undefined ? null : mapMoney(val, colName);
}

export function mapOptionalNumber(val: unknown, colName: string, isInteger = false): number | null {
  return val === null || val === undefined ? null : mapNumber(val, colName, { isInteger });
}

export function mapString(val: unknown, colName: string): string {
  if (val === null || val === undefined) {
    throw new Error(`Unexpected NULL for required string column "${colName}".`);
  }
  return String(val);
}

export function mapOptionalString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val);
  return s === '' ? null : s;
}

export function parseDbTimestampToUtcIso(val: unknown): string {
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) throw new Error('Invalid Date object from database');
    return val.toISOString();
  }
  if (typeof val !== 'string') {
    throw new Error(`Invalid timestamp value from database: ${typeof val}`);
  }
  let s = val.trim();
  // Normalize PostgreSQL 'YYYY-MM-DD HH:mm:ss(.sss)+00' or unzoned 'YYYY-MM-DD HH:mm:ss(.sss)' as UTC
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) {
    s = s.replace(' ', 'T');
  }
  if (/[+-]\d{2}$/.test(s)) {
    s = `${s}:00`;
  } else if (!/(Z|[+-]\d{2}:\d{2})$/i.test(s)) {
    s = `${s}Z`;
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Unparseable timestamp from database: "${val}"`);
  }
  return d.toISOString();
}

export function mapOptionalUtcIso(val: unknown): string | null {
  return val === null || val === undefined ? null : parseDbTimestampToUtcIso(val);
}
