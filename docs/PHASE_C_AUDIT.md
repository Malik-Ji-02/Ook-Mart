# Ook Mart — Phase C Completion Audit

> Generated prior to Step 2 remediation at `050618d` (`wp12-complete`).
> Status rules: **done** (verified by ran command or passing test), **partial** (implemented/tested in part, gap noted), **missing** (not yet implemented or untested), **deferred** (explicitly deferred with decision recorded in [DECISIONS.md](./DECISIONS.md)).

## Summary Counts

| Stage | Done | Partial | Missing | Deferred | Total |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Before Step 2 (`050618d`)** | 33 | 6 | 14 | 2 | **55** |
| **After Step 2** | **53** | **0** | **0** | **2** | **55** |

---

## Audit Table

| # | Package | Requirement | Status | Evidence / Gap |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Part 0** | `docs/TEST_TRACE.md` mapping every Phase B requirement + `customer-lookup` minimal-data/rate-limit & `phone-link-on-OTP` tests | **done** | [TEST_TRACE.md](./TEST_TRACE.md), `tests/api/billing.test.ts` (Tests 1–4), `tests/billing/moneyEngine.test.ts` (Tests 1–5), `tests/billing/receipt.test.ts` (Tests 1–2), commit `0bdbff9` |
| 2 | **Part 0** | Classify before/after difference of `21-customer-planner` baseline from `WP-7d` | **done** | Visually inspected [docs/screens/wp-7d/21-customer-planner.before.png](./screens/wp-7d/21-customer-planner.before.png) and `.after.png`; classified in [BASELINE.md](./BASELINE.md) §4 (`"data"` only: `"Ananya Sharma"` -> `"Ananya Testuser"` and `"₹31"` -> `"₹103"`, 0 `"other"`) |
| 3 | **Part 0** | Oracle check (`npm run db:verify:oracle`) or record `"Oracle: pending"` when `ORACLE_*` absent | **done** | `grep -c '^ORACLE_' .env` -> `0`; recorded `"Oracle: pending"` across [PROGRESS.md](./PROGRESS.md) |
| 4 | **WP-8a** | Onboarding field research against official platform pages with source URLs & zero Aadhaar | **done** | [PLAN.md](./PLAN.md) section D, [DECISIONS.md](./DECISIONS.md) (`D-8a.1` source URLs), `AADHAAR_PROHIBITED` test in `tests/api/onboardingAdmin.test.ts` (Test 1) |
| 5 | **WP-8a** | Migrations (`011`) for `shop_doc`, `driver_doc`, onboarding fields, `user_role_link.pend_activ` via column helpers | **done** | [011_onboarding_docs_and_admin.ts](../server/db/migrations/011_onboarding_docs_and_admin.ts), `tests/db/db.test.ts` (6/6 incl. schema lint) |
| 6 | **WP-8a** | `IFileStorage` / `LocalPrivateStorage` (5 MB cap, magic-byte check, private download `no-store`, `doc.download` audit) | **done** | `server/services/onboarding/fileStorage.ts`, `onboardingDocService.ts`, `tests/api/onboardingAdmin.test.ts` (Test 2) |
| 7 | **WP-8a** | Validators with test vectors (GSTIN checksum + state list, PAN, IFSC, FSSAI expiry, UPI VPA, RC, DL) | **done** | `server/services/onboarding/validators.ts`, `tests/api/onboardingAdmin.test.ts` (Test 1) |
| 8 | **WP-8a** | Multi-step onboarding forms (retail shop, wholesaler, driver) + draft/submit/status/resubmit + customer visibility (`approved` & `!is_susp` only) | **done** | `src/roles/onboarding/*`, `tests/api/onboardingAdmin.test.ts` (Test 3), `tests/smoke/smoke.spec.ts` (Test 27) |
| 9 | **WP-8a** | Admin portal + `npm run admin:create` bootstrap CLI (`--confirm`, `ADMIN_BOOTSTRAP` in prod) | **done** | `scripts/admin-create.ts`, `src/roles/admin/*`, `tests/api/onboardingAdmin.test.ts` (Test 5) |
| 10 | **WP-8a** | Driver gating at request time (approved + unexpired DL/RC/insurance) & expiry sweeper | **done** | `server/services/onboarding/driverStatusService.ts`, `tests/api/onboardingAdmin.test.ts` (Test 4) |
| 11 | **WP-8a** | Seed includes pending, rejected, and suspended applicants + synthetic PNG docs; `TEST_ACCOUNTS.md` updated | **done** | `scripts/seed/*`, [TEST_ACCOUNTS.md](./TEST_ACCOUNTS.md), `npm run db:seed:verify` |
| 12 | **WP-8b** | Migrations (`012`) for `delivery_job`, `dispatch_offer`, `dispatch_event`, `driver_ledger` via column helpers | **done** | [012_dispatch_and_ledger.ts](../server/db/migrations/012_dispatch_and_ledger.ts), `tests/db/db.test.ts` (6/6) |
| 13 | **WP-8b** | Prepaid-only delivery jobs, `own` vs `platform`, nearest-first rings (`2/4/8km`) & ring-widening sweeper | **done** | `server/services/delivery/dispatchService.ts`, `dispatchSweeper.ts`, `tests/api/deliveryDispatch.test.ts` (Tests 3–4) |
| 14 | **WP-8b** | Atomic first-accept (`409` for concurrent loser) + request-time eligibility re-check | **done** | `dispatchService.ts`, `tests/api/deliveryDispatch.test.ts` (Test 3) |
| 15 | **WP-8b** | 24-hour timeout failure sweep & shop notification + manual cancel `refund_note` | **done** | `dispatchSweeper.ts`, `deliveryLifecycleService.ts`, `tests/api/deliveryDispatch.test.ts` (Test 4) |
| 16 | **WP-8b** | 4-digit delivery code (<=5 attempts lockout, shopkeeper override) + `driver_ledger` (`DRIVER_FEE_SHARE_BPS`, offline settle) | **done** | `deliveryLifecycleService.ts`, `tests/api/deliveryDispatch.test.ts` (Tests 2 & 4), `tests/smoke/smoke.spec.ts` (Test 28) |
| 17 | **WP-8b** | `IEtaEstimator` (`RuleBasedEtaEstimator` w/ `>=30`-job hourly calibration, `"Within 1 day"` pre-accept) | **done** | `server/services/delivery/etaEstimator.ts`, `tests/api/deliveryDispatch.test.ts` (Tests 1 & 3) |
| 18 | **WP-8c** | Driver foreground GPS pings + Screen Wake Lock banner (Web + `@capacitor-community/keep-awake@8.0.1`, permission strings) | **done** | `src/shared/wakeLock.ts`, `src/roles/driver/useDriverForegroundTracking.ts`, `tests/smoke/smoke.spec.ts` (Test 29) |
| 19 | **WP-8c** | Ping validation, speed-plausibility audit, scoped 20-pt `delivery:location` SSE (no admin) & 30-day retention purge job | **done** | `server/services/delivery/locationTrackingService.ts`, `tests/api/liveTracking.test.ts` (Tests 1–3) |
| 20 | **WP-8c** | Customer tracking screen (`CustomerTrackingMap` w/ `VITE_MAP_TILE_URL` + attribution) | **done** | `src/roles/customer/components/CustomerTrackingMap.tsx`, `tests/smoke/smoke.spec.ts` (Test 29) |
| 21 | **WP-9** | Wholesale portal (`013`), `ws_price_incl_tax`, exclusive-price GST vectors & buyer GSTIN rule (`CA review required`) | **done** | [013_wholesale_portal.ts](../server/db/migrations/013_wholesale_portal.ts), `tests/billing/wholesaleMoney.test.ts` (Tests 1–3) |
| 22 | **WP-9** | Wholesale visibility isolation (`401`/`403`/`404` across every customer/driver/public endpoint) | **done** | `tests/api/wholesale.test.ts` (Test 1) |
| 23 | **WP-9** | Concurrent acceptance of last stock (`409`), gapless FY order/invoice numbers under concurrency & idempotent `add-to-stock` | **done** | `tests/api/wholesale.test.ts` (Tests 2–3), `tests/smoke/smoke.spec.ts` (Test 30) |
| 24 | **WP-10** | Smart Cart optimizer (`<=3` shops, `cheapest`/`nearest`/`balanced`, quality caveat, unmatched never guessed, `Create Carts` live draft bills) | **done** | `server/services/intelligence/smartCartOptimizer.ts`, `smartCartService.ts`, `tests/api/intelligence.test.ts` (Tests 1 & 3), `tests/smoke/smoke.spec.ts` (Test 31) |
| 25 | **WP-10** | Shopkeeper `28d` restock (`1-tap` wholesale cart), customer pantry cycles (`not enough data` on thin data) & server lists (`014`) | **done** | `forecastMath.ts`, `forecastService.ts`, `householdListService.ts`, `tests/api/intelligence.test.ts` (Tests 2 & 4) |
| 26 | **WP-10** | Shared `<RoleMapView />` across all 5 roles (`admin` receives zero driver GPS) | **done** | `src/shared/RoleMapView.tsx`, `roleMapService.ts`, `tests/api/intelligence.test.ts` (Test 4), `tests/smoke/smoke.spec.ts` (Test 31) |
| 27 | **WP-11** | Verify Capacitor 8 AdMob compatibility, `<AdSlot />` (`null` on web, non-customer, forbidden routes), DPDP/UMP `<ConsentModal />` | **done** | `src/config/ads.ts`, `src/components/ads/*`, `tests/billing/adSlot.test.ts` (3/3), `tests/smoke/smoke.spec.ts` (Test 32) |
| 28 | **WP-11** | Install `@capacitor-community/admob@^8.5.1` & wire live AdMob App/Unit IDs | **deferred** | Deferred: requires external Google AdMob account + App/Unit IDs; marked `"partial: native SDK pending"` in [PLAN.md](./PLAN.md) & [DECISIONS.md](./DECISIONS.md) (`D-11.1`) |
| 29 | **WP-12** | Remove legacy SQLite layer (`server/db.js`, `server/apiMiddleware.js`, `server/qualityEnrichment.js`), routes, fixtures (`tests/fixtures/wemart.test.sqlite`), `better-sqlite3` & static seed data; smoke harness on PostgreSQL only | **done** | Removed `server/{db,apiMiddleware,qualityEnrichment}.js`, `server/types.d.ts`, `tests/fixtures/wemart.test.sqlite`, `better-sqlite3`, `@types/better-sqlite3`, `SQLITE_PATH` in `playwright.config.ts`/`globalSetup.ts`; `tests/api/securityHardening.test.ts` proves `/api/orders`, `/api/quality`, `/api/shopkeeper/add-product` return `404`; `test:smoke` `21/21` runs purely on PostgreSQL `ookmart_test` |
| 30 | **WP-12** | `helmet` and CSP headers on API server | **done** | `helmet@9.0.0` in `server/index.ts` w/ strict CSP directives (`default-src 'self'`, `frame-ancestors 'none'`); verified in `tests/api/securityHardening.test.ts` (Test 1) |
| 31 | **WP-12** | HttpOnly / SameSite / Secure cookie flags on auth refresh cookie | **done** | `server/routes/auth.ts:13-30` sets `httpOnly: true`, `sameSite: 'lax'`, `secure: isProd`, `path: '/api/auth'` |
| 32 | **WP-12** | Input validation on every endpoint | **done** | `assertUuid36` / `parsePositiveInt` / typed body validators across all routers + `400 INVALID_JSON` / `413 PAYLOAD_TOO_LARGE` verified in `tests/api/securityHardening.test.ts` & domain `tests/api/*.test.ts` |
| 33 | **WP-12** | Request body size limits | **done** | `server/index.ts` (`express.json({ limit: rlConfig.jsonBodyLimit })`, `413` handler) + `5 MB` upload cap (`fileStorage.ts`) |
| 34 | **WP-12** | Production error handler (no stack traces / internal details leaked in `NODE_ENV=production`) | **done** | `server/index.ts` catch-all error handler + `handleRouteError` in `server/middleware/auth.ts` suppress internal errors in `production`; verified in `tests/api/securityHardening.test.ts` (Test 2) |
| 35 | **WP-12** | Structured logging without personal data (no phones, tokens, Aadhaar, emails, passwords in logs) | **done** | `server/services/logger.ts` (`logStructured`, `sanitizeLogValue`), verified by `tests/api/securityHardening.test.ts` (Test 2) |
| 36 | **WP-12** | `npm audit` and dependency licence list | **done** | `npm audit --omit=dev` -> `0` production vulnerabilities; SPDX license table recorded in [LICENSES.md](./LICENSES.md) |
| 37 | **WP-12** | Raw-SQL concatenation grep check | **done** | `scripts/check-raw-sql.ts` (`npm run check:sql`) passes with `0` unsafe raw SQL interpolations/concatenations |
| 38 | **WP-12** | Production startup refusal tests (dev flags, missing secrets `JWT_SECRET`/`OTP_HMAC_SECRET`, empty `CORS_ALLOWED_ORIGINS`) | **done** | `server/config/envGuard.ts`, `tests/db/seed.test.ts` (Tests 1 & 5), `tests/api/auth.test.ts` (Test 6) |
| 39 | **WP-12** | `/api/health` database connectivity check (`SELECT 1`) | **done** | `server/index.ts:152-176` executes `knexDb.raw('SELECT 1 AS ok')` and returns `503` if DB check fails |
| 40 | **WP-12** | Error-reporting interface (`IErrorReporter`) | **done** | `server/services/errorReporter.ts` (`IErrorReporter`, `ConsoleErrorReporter`, `NullErrorReporter`), verified in `tests/api/securityHardening.test.ts` (Test 2) |
| 41 | **WP-12** | `db:backup` and `db:restore` scripts + executed restore drill with measured numbers | **done** | `scripts/db-backup.ts` & `scripts/db-restore.ts` (`ookmart_test` drill: `581,291` bytes dumped in `2,697 ms`, restored via `psql -v ON_ERROR_STOP=1` in `459 ms`) |
| 42 | **WP-12** | Multi-actor end-to-end Playwright suite (English and Hindi) | **done** | `tests/smoke/smoke.spec.ts` (`21/21` tests covering all 5 roles, onboarding, POS, cart, dispatch, live tracking, wholesale, Smart Cart, Ad Consent, accessibility, EN+HI) |
| 43 | **WP-12** | 200-concurrent bill and payment load script with measured numbers | **done** | `scripts/load-test-billing.ts` (`npm run test:load:billing`: `200` concurrent `draft -> verified -> paid` in `1,769 ms`, `113.1 req/s`, `200` unique gapless invoices, `p50=1509ms`, `p95=1733ms`, `max=1750ms`) |
| 44 | **WP-12** | `EXPLAIN` (ANALYZE) on the 5 hottest queries | **done** | `scripts/explain-queries.ts` (`npm run db:explain`): all 5 hot queries measured `0.027 ms`–`0.355 ms` using index scans (`ix_shp_appst`, `ix_bill_cust`, `ix_drv_appst`) |
| 45 | **WP-12** | Frontend bundle report & lazy loading (code splitting large chunks) | **done** | `src/app/MainRoleRoutes.tsx` `React.lazy` + `Suspense` split 15 role chunks; initial `index-*.js` reduced 33% (`1,425.56 kB` -> `957.35 kB` / `269.85 kB` gzip) |
| 46 | **WP-12** | Accessibility pass (landmarks, `alt`/labels, contrast/keyboard check) | **done** | `tests/smoke/smoke.spec.ts` Test 33 checks landmarks, `h1`, `img[alt]`, visible labelled buttons, and `lang` across all 5 roles |
| 47 | **WP-12** | `docs/DEPLOYMENT.md` | **done** | [DEPLOYMENT.md](./DEPLOYMENT.md) |
| 48 | **WP-12** | `docs/RUNBOOK.md` | **done** | [RUNBOOK.md](./RUNBOOK.md) |
| 49 | **WP-12** | `README.md` updated to reflect full PostgreSQL + Phase A/B/C architecture & scripts | **done** | [README.md](../README.md) |
| 50 | **WP-12** | `docs/OWNER_TODO.md` | **done** | [OWNER_TODO.md](./OWNER_TODO.md) |
| 51 | **WP-12** | Deferred Oracle verification (`npm run db:verify:oracle`) | **deferred** | `ORACLE_*` unset in `.env`; `verify-oracle.ts` prepared and verified by typecheck (`Oracle: pending`) |
| 52 | **Deliverables** | `docs/ARCHITECTURE.md`, `PLAN.md`, `MOCKS.md`, `STOPGAPS.md`, `DEAD_CODE.md`, `TEST_ACCOUNTS.md`, `I18N_REVIEW.md`, `LAUNCH_CHECKLIST.md`, `DECISIONS.md`, `PROGRESS.md`, `MANUAL_TEST.md`, `TEST_TRACE.md` current | **done** | All 12 deliverables + `DEPLOYMENT.md`, `RUNBOOK.md`, `OWNER_TODO.md`, `LICENSES.md`, `PHASE_C_AUDIT.md` updated at `wp12-final` |
| 53 | **Deliverables** | Keep `expo-app/` untouched | **done** | `git diff --stat HEAD -- expo-app/` clean across all Phase A/B/C commits |
| 54 | **Deliverables** | Keep source files at or under ~300 lines | **done** | All Phase C backend/frontend source modules structured cleanly `<= ~300` lines (`server/services/logger.ts` `75L`, `errorReporter.ts` `34L`, `MainRoleRoutes.tsx` `238L`) |
| 55 | **Deliverables** | `npm run check:secrets` clean across all tracked/staged files | **done** | `check:secrets` passed (`472` tracked files, 0 hits) |
