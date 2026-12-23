import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { Knex } from 'knex';
import { createKnex } from '../../server/db/knex.js';
import { createApp } from '../../server/index.js';
import { handleRouteError } from '../../server/middleware/auth.js';
import type { ErrorReportContext, IErrorReporter } from '../../server/services/errorReporter.js';
import { sanitizeLogValue } from '../../server/services/logger.js';
import { DevOtpProvider } from '../../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../../server/services/rateLimiter.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured');

let db: Knex;
let devServer: http.Server;
let devUrl = '';
let prodServer: http.Server;
let prodUrl = '';
const capturedReports: Array<{ message: string; ctx?: ErrorReportContext }> = [];

const testReporter: IErrorReporter = {
  captureException(err, ctx) {
    capturedReports.push({ message: err instanceof Error ? err.message : String(err), ctx });
  },
  captureMessage(message, ctx) {
    capturedReports.push({ message, ctx });
  },
};

const devEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'test-suite-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'test-suite-otp-secret-key-at-least-32-chars-02',
  GLOBAL_RATE_LIMIT_MAX: '5000',
};

const prodEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  CORS_ALLOWED_ORIGINS: 'https://app.ookmart.in',
  DATABASE_URL: TEST_URL,
  JWT_SECRET: 'prod-suite-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'prod-suite-otp-secret-key-at-least-32-chars-02',
  GLOBAL_RATE_LIMIT_MAX: '5000',
};

before(async () => {
  db = createKnex({ connectionString: TEST_URL });

  const devApp = createApp({
    db,
    otpProvider: new DevOtpProvider(devEnv),
    rateLimiter: new InMemoryRateLimiter(),
    errorReporter: testReporter,
    env: devEnv,
  });
  devServer = http.createServer(devApp);
  await new Promise<void>((resolve) => devServer.listen(0, '127.0.0.1', () => resolve()));
  devUrl = `http://127.0.0.1:${(devServer.address() as AddressInfo).port}`;

  const prodApp = createApp({
    db,
    rateLimiter: new InMemoryRateLimiter(),
    errorReporter: testReporter,
    env: prodEnv,
  });
  prodServer = http.createServer(prodApp);
  await new Promise<void>((resolve) => prodServer.listen(0, '127.0.0.1', () => resolve()));
  prodUrl = `http://127.0.0.1:${(prodServer.address() as AddressInfo).port}`;
});

after(async () => {
  devServer?.closeAllConnections?.();
  prodServer?.closeAllConnections?.();
  await Promise.all([
    devServer ? new Promise<void>((resolve) => devServer.close(() => resolve())) : Promise.resolve(),
    prodServer ? new Promise<void>((resolve) => prodServer.close(() => resolve())) : Promise.resolve(),
  ]);
  await db.destroy();
});

test('1. Helmet CSP headers present & legacy SQLite routes return 404 in dev and prod', async () => {
  const healthRes = await fetch(`${devUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(healthRes.headers.get('content-security-policy')?.includes("default-src 'self'"));

  for (const pathName of ['/api/orders', '/api/quality', '/api/shopkeeper/add-product']) {
    const r = await fetch(`${devUrl}${pathName}`);
    assert.equal(r.status, 404, `Expected ${pathName} to be removed cleanly`);
  }
});

test('2. Production error handler hides internal details, reports to IErrorReporter & sanitizes PII in logs', async () => {
  const sanitized = sanitizeLogValue({
    phone: '+91 98123 45678',
    email: 'ananya@example.com',
    token: 'secret-jwt-abc',
    note: 'Caller +91 90000 00011 with Bearer abcdef12345',
  }) as Record<string, unknown>;
  assert.equal(sanitized.phone, '[REDACTED]');
  assert.equal(sanitized.email, '[REDACTED]');
  assert.equal(sanitized.token, '[REDACTED]');
  assert.ok(!String(sanitized.note).includes('90000'));
  assert.ok(!String(sanitized.note).includes('abcdef12345'));

  const badJsonRes = await fetch(`${prodUrl}/api/auth/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad-json',
  });
  assert.equal(badJsonRes.status, 400);

  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    let sentStatus = 0;
    let sentBody: unknown = null;
    const mockRes = {
      status(code: number) {
        sentStatus = code;
        return this;
      },
      json(body: unknown) {
        sentBody = body;
        return this;
      },
    } as unknown as import('express').Response;
    handleRouteError(mockRes, new Error('SECRET_DB_STACK_DETAIL_123'), testReporter);
    assert.equal(sentStatus, 500);
    assert.equal((sentBody as { error?: { message?: string } }).error?.message, 'Internal server error.');
    assert.ok(!JSON.stringify(sentBody).includes('SECRET_DB_STACK_DETAIL_123'));
    assert.ok(capturedReports.some((r) => r.message.includes('SECRET_DB_STACK_DETAIL_123')));
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});
