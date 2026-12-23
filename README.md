# Ook Mart

Multi-role hyperlocal Indian grocery & wholesale commerce platform (**Customer**, **Shopkeeper**, **Delivery Partner**, **Wholesaler**, and **Admin**) built with React 19, TypeScript, Vite, Capacitor 8, Node/Express, Knex, and PostgreSQL (with Oracle Autonomous Database portability rules).

## Quick Start (Development)
1. **Configure `.env`**: Copy `.env.example` to `.env` and ensure PostgreSQL (`DATABASE_URL`, `TEST_DATABASE_URL`) and dev secrets (`JWT_SECRET`, `OTP_HMAC_SECRET`) are set.
2. **Migrate & Seed**:
   ```bash
   npm run db:migrate
   npm run db:seed
   npm run db:seed:verify
   ```
3. **Run Dev Servers** (Web on `http://localhost:8443`, API on `http://127.0.0.1:8444`):
   ```bash
   npm run dev
   ```

## Verification & Operations Scripts
- `npm run typecheck` — Frontend + Server TypeScript strict checks (`tsc --noEmit`)
- `npm run build` — Code-split Vite production bundle + compiled server (`dist/`, `dist-server/`)
- `npm run test:db` — Migration `up -> down -> up`, Oracle-portability schema lint, DB constraints, `TZ` parity
- `npm run test:seed` — Production startup guard & idempotent seeding invariants
- `npm run test:billing` — Retail & B2B wholesale GST/rounding vectors, receipt templates, WP-11 `<AdSlot />` guards
- `npm run test:catalog` — Indian FMCG product normalization & fuzzy/barcode matching tests
- `npm run test:i18n` — English/Hindi key parity, INR/IST formatters, zero raw-key assertion
- `npm run test:api` — Auth/RBAC, billing concurrency, catalog, dispatch, live tracking, onboarding/admin, wholesale, intelligence & security hardening tests
- `npm run test:smoke` — Playwright E2E + visual baseline + accessibility suite against isolated `ookmart_test` PostgreSQL
- `npm run test:load:billing` — 200-concurrent bill + payment throughput & gapless invoice verification
- `npm run db:explain` — `EXPLAIN (ANALYZE, BUFFERS)` on the 5 hottest queries
- `npm run db:backup` / `npm run db:restore` — PostgreSQL backup & restore drill tooling
- `npm run check:secrets` & `npm run check:sql` — Secret leak scanner & unsafe raw-SQL scanner

## Documentation Index
- [PLAN.md](./docs/PLAN.md) & [PROGRESS.md](./docs/PROGRESS.md) — Roadmap & per-package status
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) & [DECISIONS.md](./docs/DECISIONS.md) — System design & architecture decisions
- [PHASE_C_AUDIT.md](./docs/PHASE_C_AUDIT.md) & [TEST_TRACE.md](./docs/TEST_TRACE.md) — Requirement-to-test traceability
- [DEPLOYMENT.md](./docs/DEPLOYMENT.md), [RUNBOOK.md](./docs/RUNBOOK.md), [LAUNCH_CHECKLIST.md](./docs/LAUNCH_CHECKLIST.md), [OWNER_TODO.md](./docs/OWNER_TODO.md), [LICENSES.md](./docs/LICENSES.md)
- [MANUAL_TEST.md](./docs/MANUAL_TEST.md) & [TEST_ACCOUNTS.md](./docs/TEST_ACCOUNTS.md)
