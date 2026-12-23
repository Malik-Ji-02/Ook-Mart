# Ook Mart — Operations Runbook

## 1. Health & Diagnostics
- **Health endpoint**: `GET /api/health` runs `SELECT 1 AS ok` against PostgreSQL/Oracle (`200 healthy` / `503 unhealthy`).
- **Structured logs**: JSON lines emitted by `server/services/logger.ts` with recursive PII/token redaction (`+91...`, emails, OTPs, JWTs, Aadhaar, passwords).
- **Error reporting**: Controlled by `IErrorReporter` (`ConsoleErrorReporter` default; stack traces suppressed in `NODE_ENV=production`).

## 2. Database Backup & Restore Drill
- **Backup** (never write into git-tracked paths; `backups/` is gitignored):
  ```bash
  npm run db:backup -- --out=/var/backups/ookmart-$(date +%F).sql
  ```
- **Restore to test/staging (`TEST_DATABASE_URL`)**:
  ```bash
  npm run db:restore -- --file=/var/backups/ookmart-YYYY-MM-DD.sql
  ```
- **Restore to primary (`DATABASE_URL`, requires explicit `--confirm-dev` safety flag)**:
  ```bash
  npm run db:restore -- --confirm-dev --file=/var/backups/ookmart-YYYY-MM-DD.sql
  ```
- **Verified drill (`ookmart_test`)**: `pg_dump` exported `581,291` bytes in `2,697 ms`; `psql -v ON_ERROR_STOP=1` restored cleanly in `459 ms`.

## 3. Background Sweepers & Incident Handling
- **Stock reservation expiry (`RESV_SWEEP_MS=30000`)**: Automatically releases expired `payment_pending` stock holds back to `verified`.
- **Driver document expiry (`DRIVER_SWEEP_MS=60000`)**: Forces drivers with expired DL/RC/insurance offline (`is_online = 0`) and audits.
- **Dispatch ring widening & 24h timeout (`DISPATCH_SWEEP_MS=30000`)**: Widens `2km -> 4km -> 8km` and fails >24h unclaimed delivery jobs.
- **Location ping retention (`DRIVER_PING_RETENTION_DAYS=30`)**: Purges stale `driver_loc_ping` rows automatically.
- **Emergency AdMob kill switch**: Set `VITE_ADMOB_ENABLED=false` (or `VITE_ADMOB_KILL_HOME_BANNER=true` / `VITE_ADMOB_KILL_PAYMENT_SUCCESS=true`) and redeploy client bundle.
