import 'dotenv/config';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from '@playwright/test';

process.env.NO_PROXY = [process.env.NO_PROXY, 'localhost', '127.0.0.1'].filter(Boolean).join(',');
process.env.no_proxy = [process.env.no_proxy, 'localhost', '127.0.0.1'].filter(Boolean).join(',');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Prepare isolated SQLite copy outside repo and server/ BEFORE webServer launches
if (!process.env.SQLITE_PATH) {
  const fixturePath = path.resolve(__dirname, 'tests/fixtures/wemart.test.sqlite');
  const tmpDbPath = path.join(os.tmpdir(), `ookmart-pw-${Date.now()}-${process.pid}.sqlite`);
  fs.copyFileSync(fixturePath, tmpDbPath);
  process.env.SQLITE_PATH = tmpDbPath;
}

export default defineConfig({
  testDir: './tests/smoke',
  globalSetup: './tests/smoke/globalSetup.ts',
  timeout: 45_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
      animations: 'disabled',
    },
  },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:28443',
    channel: 'chrome',
    headless: true,
    viewport: { width: 430, height: 900 },
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
    reducedMotion: 'reduce',
    geolocation: { latitude: 29.3885, longitude: 76.9652 },
    launchOptions: {
      // Physically disable DNS resolution for all hosts except localhost/127.0.0.1
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],
    },
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:28443',
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: '28443',
      API_PORT: '28444',
      VITE_API_PROXY_TARGET: 'http://127.0.0.1:28444',
      CORS_ALLOWED_ORIGINS: 'http://localhost:28443',
      DATABASE_URL: process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || '',
      ALLOW_DEV_SEED: 'true',
      ALLOW_DEV_AUTH: 'true',
      LEGACY_API_ENABLED: 'true',
      GLOBAL_RATE_LIMIT_MAX: '2000',
      SQLITE_PATH: process.env.SQLITE_PATH || '',
    },
  },
});
