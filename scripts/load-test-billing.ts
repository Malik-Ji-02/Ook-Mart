import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { seedAll } from './seed/index.js';
import { createKnex } from '../server/db/knex.js';
import { createApp } from '../server/index.js';
import { DevOtpProvider } from '../server/services/otpProvider.js';
import { InMemoryRateLimiter } from '../server/services/rateLimiter.js';

const TEST_URL = process.env.TEST_DATABASE_URL;
assert.ok(TEST_URL, 'TEST_DATABASE_URL must be configured');

const testEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'development',
  ALLOW_DEV_AUTH: 'true',
  ALLOW_DEV_SEED: 'true',
  JWT_SECRET: 'load-test-jwt-secret-key-at-least-32-chars-01',
  OTP_HMAC_SECRET: 'load-test-otp-secret-key-at-least-32-chars-02',
  GLOBAL_RATE_LIMIT_MAX: '50000',
};

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function main() {
  const db = createKnex({ connectionString: TEST_URL });
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
  await seedAll(db, { ...testEnv, SEED_CENTER_LAT: '29.3885', SEED_CENTER_LNG: '76.9652', SEED_CITY_CODE: 'panipat_in' });

  const app = createApp({
    db,
    otpProvider: new DevOtpProvider(testEnv),
    rateLimiter: new InMemoryRateLimiter(),
    enableEnrichPolling: false,
    enableReservationSweeper: false,
    enableDriverExpirySweeper: false,
    env: testEnv,
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  try {
    const shops = ['+919000000031', '+919000000032', '+919000000033'];
    const shopSessions = await Promise.all(
      shops.map(async (phone) => {
        const loginRes = await fetch(`${baseUrl}/api/dev/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'shopkeeper', phone }),
        });
        const loginJson = (await loginRes.json()) as { data: { accessToken: string } };
        const token = loginJson.data.accessToken;
        const invRes = await fetch(`${baseUrl}/api/shop/inventory`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const invJson = (await invRes.json()) as { data: { items: Array<{ id: string; hsnConf?: boolean }> } };
        const picked = invJson.data.items.find((it) => it.hsnConf) || invJson.data.items[0];
        return { phone, token, invItemId: picked.id };
      }),
    );

    const N = 200;
    const latencies: number[] = [];
    const t0 = Date.now();

    const results = await Promise.all(
      Array.from({ length: N }, async (_, idx) => {
        const s = shopSessions[idx % shopSessions.length];
        const reqStart = Date.now();
        const createRes = await fetch(`${baseUrl}/api/shop/bills`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.token}` },
          body: JSON.stringify({
            fulfillMode: 'pickup',
            custPhone: `+91980000${String(idx).padStart(4, '0')}`,
            items: [{ invItemId: s.invItemId, qty: 1 }],
          }),
        });
        const created = (await createRes.json()) as {
          data: { id?: string; totalPaise?: number; bill?: { id: string; totalPaise: number } };
        };
        assert.equal(createRes.status, 201);
        const billObj = created.data.bill ?? (created.data as { id: string; totalPaise: number });

        const verifyRes = await fetch(`${baseUrl}/api/shop/bills/${billObj.id}/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.token}` },
          body: JSON.stringify({}),
        });
        assert.equal(verifyRes.status, 200);

        const payRes = await fetch(`${baseUrl}/api/shop/bills/${billObj.id}/confirm-payment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.token}` },
          body: JSON.stringify({ method: 'cash', amountPaise: billObj.totalPaise }),
        });
        const paid = (await payRes.json()) as { data: { billNo?: string; bill?: { billNo: string } } };
        assert.equal(payRes.status, 200);
        latencies.push(Date.now() - reqStart);
        return paid.data.bill?.billNo ?? paid.data.billNo ?? '';
      }),
    );

    const totalMs = Date.now() - t0;
    latencies.sort((a, b) => a - b);
    const uniqueBills = new Set(results);
    assert.equal(uniqueBills.size, N, 'Every concurrent payment must produce a unique invoice number');

    console.log(
      JSON.stringify({
        ok: true,
        concurrentBillsAndPayments: N,
        uniqueInvoiceNumbers: uniqueBills.size,
        totalMs,
        throughputPerSec: Math.round((N / (totalMs / 1000)) * 10) / 10,
        p50Ms: percentile(latencies, 50),
        p95Ms: percentile(latencies, 95),
        maxMs: latencies[latencies.length - 1],
      }),
    );
  } finally {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
