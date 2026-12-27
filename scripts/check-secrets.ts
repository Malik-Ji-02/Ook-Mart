import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

interface SecretPattern {
  label: string;
  regex: RegExp;
}

const KNOWN_PATTERNS: SecretPattern[] = [
  { label: 'VERCEL_OR_CUSTOM_KEY', regex: new RegExp(`\\b${'vck'}_[A-Za-z0-9]{10,}`) },
  { label: 'GOOGLE_API_KEY', regex: new RegExp(`${'AI' + 'za'}[0-9A-Za-z\\-_]{20,}`) },
  { label: 'SK_TOKEN', regex: new RegExp(`\\b${'sk'}-[A-Za-z0-9\\-_]{16,}`) },
  { label: 'PRIVATE_KEY_BLOCK', regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
];

const SENSITIVE_ENV_KEYS = new Set([
  'JWT_SECRET',
  'OTP_HMAC_SECRET',
  'GEMINI_API_KEY',
  'AI_GATEWAY_API_KEY',
  'ORACLE_PASSWORD',
  'ORACLE_WALLET_PASSWORD',
]);

function extractEnvSecretValues(): string[] {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return [];
  const raw = fs.readFileSync(envPath, 'utf8');
  const secrets: string[] = [];

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!val || val.length < 8) continue;

    if (SENSITIVE_ENV_KEYS.has(key)) {
      secrets.push(val);
    }
    if ((key === 'DATABASE_URL' || key === 'TEST_DATABASE_URL') && val.includes('@')) {
      const m = val.match(/:\/\/[^:]+:([^@]+)@/);
      if (m && m[1] && m[1].length >= 6 && m[1] !== 'CHANGE_ME_PASSWORD') {
        secrets.push(m[1]);
      }
    }
  }
  return Array.from(new Set(secrets));
}

function scanText(fileLabel: string, content: string, envSecrets: string[]): string[] {
  const hits: string[] = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const pat of KNOWN_PATTERNS) {
      if (pat.regex.test(line)) {
        hits.push(`${fileLabel}:${i + 1} matched ${pat.label}`);
      }
    }
    for (const secretVal of envSecrets) {
      if (line.includes(secretVal)) {
        hits.push(`${fileLabel}:${i + 1} contains a sensitive value configured in .env`);
      }
    }
    if (fileLabel.startsWith('src/') && /(?:\+91)?9000000\d{3}\b/.test(line)) {
      hits.push(`${fileLabel}:${i + 1} contains hardcoded seeded phone number`);
    }
  }
  return hits;
}

function listFiles(args: string[]): string[] {
  const out = execFileSync('git', args, { encoding: 'utf8' });
  return out
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function isBinaryBuffer(buf: Buffer): boolean {
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  return sample.includes(0);
}

function main() {
  const envSecrets = extractEnvSecretValues();
  const tracked = listFiles(['ls-files']);
  const staged = listFiles(['diff', '--cached', '--name-only']);
  const violations: string[] = [];

  for (const rel of new Set(tracked)) {
    const full = path.resolve(process.cwd(), rel);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
    const buf = fs.readFileSync(full);
    if (isBinaryBuffer(buf)) continue;
    violations.push(...scanText(rel, buf.toString('utf8'), envSecrets));
  }

  for (const rel of staged) {
    try {
      const buf = execFileSync('git', ['show', `:${rel}`], { maxBuffer: 20 * 1024 * 1024 });
      if (isBinaryBuffer(buf)) continue;
      violations.push(...scanText(`staged:${rel}`, buf.toString('utf8'), envSecrets));
    } catch {
      // Staged deletion — ignore cleanly
    }
  }

  if (violations.length > 0) {
    console.error(`[check:secrets] FAILED — found ${violations.length} secret hit(s):`);
    for (const v of Array.from(new Set(violations))) {
      console.error(`  - ${v}`);
    }
    process.exit(1);
  }

  console.log(`[check:secrets] PASSED — scanned ${tracked.length} tracked and ${staged.length} staged files.`);
}

main();
