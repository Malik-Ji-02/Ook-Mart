export type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEYS = new Set([
  'password',
  'pass',
  'token',
  'accesstoken',
  'refreshtoken',
  'jwt',
  'secret',
  'authorization',
  'cookie',
  'otp',
  'code',
  'phone',
  'phone_e164',
  'email',
  'aadhaar',
  'pan',
  'gstin',
  'upi',
  'utr',
  'address',
  'addr_line',
]);

function redactString(val: string): string {
  return val
    .replace(/\+91[\s-]?\d{5}[\s-]?\d{5}/g, '[REDACTED_PHONE]')
    .replace(/\b[6-9]\d{9}\b/g, '[REDACTED_PHONE]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]');
}

export function sanitizeLogValue(value: unknown, keyHint = '', depth = 0): unknown {
  if (depth > 5) return '[MAX_DEPTH]';
  const normalizedKey = keyHint.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (normalizedKey && SENSITIVE_KEYS.has(normalizedKey)) {
    return '[REDACTED]';
  }
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogValue(item, '', depth + 1));
  }
  if (value instanceof Error) {
    return { name: value.name, message: redactString(value.message) };
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeLogValue(v, k, depth + 1);
    }
    return out;
  }
  return String(value);
}

export function logStructured(level: LogLevel, event: string, meta?: Record<string, unknown>): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? (sanitizeLogValue(meta) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}
