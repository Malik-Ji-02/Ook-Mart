# Ook Mart — Pre-Refactor Baseline & Strict Equivalence Report

> Recorded on branch `audit-and-plan` starting from pre-extraction baseline `eb7f793` (`WP-0` lock-in commits `462f1e0` & `3f585f6` and workspace rules commit `d8e5a2e`) through post-`WP-1` deterministic zero-tolerance equivalence verification (`7958e3d` + post-scroll rAF stabilization).

---

## 1. WP-0 Runtime & API Verification Results

### 1.1 Standalone Server & Combined Dev Server
| Check | Command | Actual Outcome |
| :--- | :--- | :--- |
| TypeScript Client Check | `npx tsc --noEmit` | **PASS** (exit `0`, 0 errors) |
| TypeScript Server Check | `npx tsc -p tsconfig.server.json --noEmit` | **PASS** (exit `0`, 0 errors) |
| Production Build | `npm run build` (`vite build && npm run build:server`) | **PASS** (exit `0`; client -> `dist/`, server -> `dist-server/`) |
| Prod Empty-CORS Refusal | `NODE_ENV=production CORS_ALLOWED_ORIGINS="" node dist-server/index.js` | **PASS** (refused startup, exit `1`, logged `FATAL: CORS_ALLOWED_ORIGINS must be configured when NODE_ENV=production.`) |
| Compiled Server Start | `npm start` (`node dist-server/index.js`) | **PASS** — `GET http://127.0.0.1:8444/api/health` returned `200 OK` |
| Combined Dev Server | `npm run dev` (`concurrently` running `tsx watch server/index.ts` + `vite`) | **PASS** — API listening on `127.0.0.1:8444`, Vite web listening on `localhost:8443` |

### 1.2 Baseline API Parity vs `docs/AUDIT.md`
Tested against both standalone API (`http://127.0.0.1:8444`) and Vite `/api` proxy (`http://localhost:8443`) using `--noproxy '*'`:

| Endpoint | Audit Baseline (`AUDIT.md`) | Direct API (`:8444`) | Vite Proxy (`:8443`) | Comparison |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/shops?lat=29.3885&lng=76.9652` | 5 seeded Panipat shops, distance-sorted | `200`, 5 shops starting with `Verma Kirana & General Store` | `200`, identical JSON | **No regression** |
| `GET /api/products` | Grouped product catalog (`GROUP BY name`) | `200`, starts with `Vita Pasteurized Full Cream Milk` | `200`, identical JSON | **No regression** |
| `GET /api/orders` | Orders endpoint | `200` | `200`, identical JSON | **No regression** |
| `GET /api/quality?name=Vita%20Full%20Cream%20Milk&brand=Vita%20Haryana` | Cached row (`fromGlobalCatalog: true`) | `200`, `fromGlobalCatalog: true` | `200`, identical JSON | **No regression** |

---

## 2. Deterministic Test Harness & Database Isolation

- **Config**: [playwright.config.ts](../playwright.config.ts) (`channel: 'chrome'`, viewport `430x900`, `Asia/Kolkata`, `locale: 'en-IN'`, `reducedMotion: 'reduce'`, fixed geolocation `29.3885, 76.9652`, `reuseExistingServer: false`, dedicated ports **Web `28443` / API `28444`**).
- **Offline Enforcement**: Chromium `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1` + Playwright route interceptor in [tests/smoke/networkStubs.ts](../tests/smoke/networkStubs.ts) stubbing external requests (`images.unsplash.com`, `*.basemaps.cartocdn.com`, `www.openstreetmap.org/export/embed.html`, `api.qrserver.com`, `fonts.googleapis.com`) with local fixtures under `tests/smoke/fixtures/` and aborting remaining external requests.
- **UI Determinism (`0` Masks)**:
  - Fixed clock (`2026-12-07T03:30:00Z`) via `page.clock.install`.
  - Fixed customer QR token (`OOK-CUST-DEMO-2026`) in `localStorage`.
  - Test-only stylesheet `#pw-no-anim` disabling CSS transitions, animations, and smooth scrolling.
  - Pre-snapshot `waitForStableUi`: waits for `.toast` hidden, all `.leaflet-tile` images (`complete && naturalWidth > 0 && .leaflet-tile-loaded && opacity === 1`), and `document.fonts.ready`.
  - Non-modal `snap()` resets `window.scrollTo(0, 0)` and waits 2 `requestAnimationFrame`s before capture.
  - **Active masks**: **None (`0` masks)** — all masks (`hero-photo`, Unsplash, QR, maps, GPS banners) removed.
- **Fixture Database Isolation**:
  - [tests/fixtures/wemart.test.sqlite](../tests/fixtures/wemart.test.sqlite) extracted via `VACUUM INTO` from last committed `e74836a:server/wemart.sqlite` (`5` retail shops, `75` inventory rows = `15` distinct products, `1` synthetic order `'AM-4620'` for `'Test Ananya'` at `'Model Town, Panipat'`; `server/wemart.sqlite` was untracked in `462f1e0` prior to `eb7f793` and excluded because local dev DB contained an extra `'Patanjali Cow Ghee'` item and order `'AM-6548'`).
  - [tests/smoke/globalSetup.ts](../tests/smoke/globalSetup.ts) & [playwright.config.ts](../playwright.config.ts) copy the fixture to an OS temp file (`SQLITE_PATH`) outside the repo and `server/` before `webServer` starts and clean it up in teardown.
  - Legacy `server/db.js` supports optional `SQLITE_PATH` defaulting to `server/wemart.sqlite` (sole legacy edit).
  - Baseline `14-customer-explore-darwin.png` was regenerated under `7958e3d` because the clean `wemart.test.sqlite` fixture has `15` distinct products (`3` cards visible on Explore ending with `'Surf Excel Easy Wash Detergent Powder'`) rather than the local dev DB's `16` items (`'Patanjali Cow Ghee'`).
- **Mutation Audit**: All 7 Playwright smoke tests execute **0 `POST`/`PUT`/`PATCH`/`DELETE` requests** (read-only UI navigation + modal inspection only).

> **Correction to earlier un-isolated report (`712c6bf`)**: A prior summary stated "11 of 25 had 0 diff pixels" before DB isolation and harness stabilization; the actual count from that run was **13 of 25** (`00`, `01`, `13b`, `15`, `16`, `18`, `19`, `20`, `21`, `32`, `33`, `42`, `43`). All prior discrepancies were resolved once both sides were tested under equal conditions below.

---

## 3. Strict Zero-Tolerance Equivalence Re-Test (`eb7f793` vs Current `HEAD`)

### 3.1 Methodology
- Checked out pre-extraction `eb7f793` in a detached git worktree outside the repository on dedicated ports (`18443` web / `18444` API).
- Applied identical harness determinism (`networkStubs.ts`, local PNG/map/QR fixtures, `--host-resolver-rules`, fixed clock, fixed geolocation, fixed QR token, `#pw-no-anim`, `.toast` wait, Leaflet `.leaflet-tile-loaded` wait, `window.scrollTo(0, 0)` + 2 post-scroll rAFs, **0 masks**).
- Because `eb7f793` predates `SQLITE_PATH`, copied `tests/fixtures/wemart.test.sqlite` over the worktree's `server/wemart.sqlite` before each `eb7f793` run (removing WAL/SHM files first). Current repo used `SQLITE_PATH` isolation on ports `28443`/`28444`.
- Ran **2 consecutive passes on each side** (`wt3_r1`, `wt3_r2` for `eb7f793`; `cur3_r1`, `cur3_r2` for current `HEAD`) and compared raw decoded RGB pixels with **zero pixel tolerance (`0` channel threshold, `0` diff ratio)**.
- Removed the detached worktree after testing and verified `git worktree list` is clean.

### 3.2 Results Across All 25 Baseline Screenshots

| Screenshot | `eb7f793` R1 vs R2 | Current R1 vs R2 | `eb7f793` vs Current (`0` tolerance) | Classification |
| :--- | :--- | :--- | :--- | :--- |
| `00-landing-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `01-auth-login-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `10-customer-home-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `11-modal-customer-qr-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `12-modal-distance-calc-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `13-modal-product-quality-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `13b-customer-rewards-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `14-customer-explore-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `15-customer-smart-ai-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `16-customer-cart-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `17-customer-nearby-shops-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `18-customer-profile-loyalty-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `19-customer-digital-bills-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `20-customer-orders-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `21-customer-planner-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `30-shopkeeper-dashboard-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `31-modal-add-product-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `32-shopkeeper-profile-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `33-modal-switch-account-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `40-driver-dispatch-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `41-driver-route-map-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `42-driver-earnings-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `43-driver-profile-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `50-wholesaler-dashboard-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |
| `51-wholesaler-profile-darwin.png` | 0 diff px | 0 diff px | **0 diff px** | Identical |

### 3.3 Verdict
- **Self-consistency (`eb7f793` R1 vs R2)**: **25/25 identical (`0` diff px)**
- **Self-consistency (Current R1 vs R2)**: **25/25 identical (`0` diff px)**
- **Cross-version equivalence (`eb7f793` vs Current at 0 pixel tolerance)**: **25/25 identical (`0` diff px)**, **`0` `"other"` differences**.
- `WP-0b` modular extraction + React Router migration preserves **exact pixel equivalence** across all 25 baseline screens.

## 4. Phase B (`WP-7d`) & Phase C (`WP-10`) Baseline Transitions
- **`WP-7d` (`docs/screens/wp-7d/21-customer-planner.{before,after}.png`)**:
  - Top profile header changed `"Ananya Sharma"` -> `"Ananya Testuser"` (**data**: seeded synthetic customer name).
  - Bottom floating cart bar changed `"₹31"` -> `"₹103"` (**data**: live seeded PostgreSQL SKU price replacing static ₹31 fallback).
  - Classification: **`"data"` only (`0` `"other"` differences)**.
- **`WP-10` (`docs/screens/wp-10/{10-customer-home,15-customer-smart-ai,16-customer-cart,21-customer-planner,30-shopkeeper-dashboard}.{before,after}.png`)**:
  - `10-customer-home`, `15-customer-smart-ai`, `21-customer-planner`, `30-shopkeeper-dashboard`: **`"data"` / `"feature-ui"`** updates (`SmartAiBasket`, live pantry forecast, restock & role-map tabs); `16-customer-cart`: **`"scroll-offset"`** (`window.scrollTo(..., { behavior: 'instant' })` aligned scroll to true `y=0`); **`0` `"other"` differences**.
