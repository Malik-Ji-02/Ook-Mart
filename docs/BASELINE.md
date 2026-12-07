# Ook Mart — Pre-Refactor Baseline Report

> Recorded prior to `WP-0b` extraction on branch `audit-and-plan` (after `WP-0` lock-in commits `462f1e0` & `3f585f6` and workspace rules commit `d8e5a2e`).

---

## 1. WP-0 Runtime & API Verification Results

### 1.1 Standalone Server & Combined Dev Server
| Check | Command | Actual Outcome |
| :--- | :--- | :--- |
| TypeScript Client Check | `npx tsc --noEmit` | **PASS** (exit `0`, 0 errors) |
| TypeScript Server Check | `npx tsc -p tsconfig.server.json --noEmit` | **PASS** (exit `0`, 0 errors) |
| Production Build | `npm run build` (`vite build && npm run build:server`) | **PASS** (exit `0`; client `452ms` -> `dist/`, server -> `dist-server/`) |
| Prod Empty-CORS Refusal | `NODE_ENV=production CORS_ALLOWED_ORIGINS="" node dist-server/index.js` | **PASS** (refused startup, exit `1`, logged `FATAL: CORS_ALLOWED_ORIGINS must be configured when NODE_ENV=production.`) |
| Compiled Server Start | `npm start` (`node dist-server/index.js`) | **PASS** — `GET http://127.0.0.1:8444/api/health` returned `200 OK` (`{"ok":true,"status":"healthy","service":"ook-mart-api","env":"development","db":"sqlite"}`) |
| Combined Dev Server | `npm run dev` (`concurrently` running `tsx watch server/index.ts` + `vite`) | **PASS** — API listening on `127.0.0.1:8444`, Vite web listening on `localhost:8443` |

### 1.2 Baseline API Parity vs `docs/AUDIT.md`
Tested against both standalone API (`http://127.0.0.1:8444`) and Vite `/api` proxy (`http://localhost:8443`) using `--noproxy '*'`:

| Endpoint | Audit Baseline (`AUDIT.md`) | Direct API (`:8444`) | Vite Proxy (`:8443`) | Comparison |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/shops?lat=29.3885&lng=76.9652` | 5 seeded Panipat shops, distance-sorted | `200`, 5 shops starting with `Verma Kirana & General Store` | `200`, identical JSON | **No regression** |
| `GET /api/products` | Grouped product catalog (`GROUP BY name`) | `200`, starts with `Vita Pasteurized Full Cream Milk` | `200`, identical JSON | **No regression** |
| `GET /api/orders` | 2 seeded orders (`AM-6548`, `AM-4620`) | `200`, 2 orders starting with `AM-6548` | `200`, identical JSON | **No regression** |
| `GET /api/quality?name=Vita%20Full%20Cream%20Milk&brand=Vita%20Haryana` | Cached row (`fromGlobalCatalog: true`) | `200`, `fromGlobalCatalog: true` | `200`, identical JSON | **No regression** |

---

## 2. Playwright UI Smoke & Visual Baseline

- **Config**: [playwright.config.ts](../playwright.config.ts) (`channel: 'chrome'`, viewport `430x900`, `Asia/Kolkata`, `reducedMotion: 'reduce'`, `maxDiffPixelRatio: 0.01`, automatic `npm run dev` webServer).
- **Suite**: [tests/smoke/smoke.spec.ts](../tests/smoke/smoke.spec.ts).
- **Run Command**: `npm run test:smoke` (`playwright test`).
- **Actual Result**: **5/5 test specs passed (42.8s)** against generated snapshots with **0 `pageerror`s** and **0 `console.error`s**.

### 2.1 Covered Screens, Modals & Masked Elements
- **Landing & Auth**: `00-landing`, `01-auth-login` (+ Sign Up mode check).
- **Customer Role**: `10-customer-home`, `11-modal-customer-qr`, `12-modal-distance-calc`, `13-modal-product-quality`, `13b-customer-rewards`, `14-customer-explore`, `15-customer-smart-ai`, `16-customer-cart`, `17-customer-nearby-shops` (+ Shop Detail + Shop Information modal), `18-customer-profile-loyalty`, `19-customer-digital-bills`, `20-customer-orders`, `21-customer-planner` (+ Notifications, Delivery location, Ask Ook AI, Product Detail modals, Shopping Lists, Preferences, Help & Complaints).
- **Shopkeeper Role**: `30-shopkeeper-dashboard`, `31-modal-add-product`, `32-shopkeeper-profile`, `33-modal-switch-account`.
- **Delivery Driver Role**: `40-driver-dispatch`, `41-driver-route-map`, `42-driver-earnings`, `43-driver-profile`.
- **Wholesale Shopkeeper Role**: `50-wholesaler-dashboard`, `51-wholesaler-profile` (+ Add bulk SKU modal).
- **Masked Dynamic Regions**: External Unsplash product/shop images, external QR image & random monospace token (`ook_customer_qr_token`), OpenStreetMap/Leaflet map canvas (`iframe` / `.delivery-map-canvas`), and live GPS lock timestamps/coordinates.
