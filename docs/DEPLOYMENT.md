# Ook Mart — Production Deployment Guide

> Reference: [LAUNCH_CHECKLIST.md](./LAUNCH_CHECKLIST.md) · [RUNBOOK.md](./RUNBOOK.md) · [ORACLE_SETUP.md](./ORACLE_SETUP.md)

## 1. Mandatory Production Environment Variables
- `NODE_ENV=production`
- `API_PORT=8444` (behind TLS reverse proxy / load balancer)
- `DB_CLIENT=pg` (or `oracledb` once verified) and `DATABASE_URL=<production-connection-string>` (`DB_POOL_MAX <= 20`)
- `CORS_ALLOWED_ORIGINS=https://app.ookmart.in,https://localhost,capacitor://localhost` (API refuses startup if unset in production)
- `JWT_SECRET` and `OTP_HMAC_SECRET` (high-entropy 64+ char secrets; startup refuses missing/default values)
- `ALLOW_DEV_AUTH=false`, `ALLOW_DEV_SEED=false`, `MOCK_PAYMENT_PROVIDER=false` (startup exits `1` if `true` or if seeded `@ookmart.example.test` / `+9190000000NN` rows exist)
- `PRIVATE_UPLOAD_DIR=/var/lib/ookmart/private_docs` (outside static web roots)
- `VITE_MAP_TILE_URL` and `VITE_MAP_TILE_ATTRIBUTION` (contracted tile provider)

## 2. Build & Migrate
```bash
npm ci --omit=dev
npm run build
npm run db:migrate
```
Bootstrap the initial production admin CLI once (requires `ADMIN_BOOTSTRAP=true`):
```bash
ADMIN_BOOTSTRAP=true npm run admin:create -- --confirm --phone=+91XXXXXXXXXX --name="Platform Admin"
```

## 3. Start & Verify
```bash
npm start
curl -fsS http://127.0.0.1:8444/api/health
```
Expect HTTP `200` with `{"ok":true,"status":"healthy","db":"knex"}`. Verify `helmet` headers (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`) and confirm `POST /api/dev/login` returns `404`.
