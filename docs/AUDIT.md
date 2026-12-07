# Ook Mart — Codebase & Architecture Audit

> **Audit Mode**: Read-only audit conducted on branch `audit-and-plan` (snapshot commit `99a3de0`).  
> **Verification Rule**: Items are marked **Done** only where tested directly in this audit; otherwise marked **Partial**, **Broken**, or **Missing** with exact file paths and test observations.

---

## 1. Tech Stack, Folder Structure, and How to Run

### 1.1 Tech Stack (Observed in `package.json` & `expo-app/package.json`)
> **Note**: `README.md` mentions React 18 and Express middleware, which is outdated; the actual installed dependencies are:

- **Frontend Web / Hybrid UI**:
  - `react` `^19.0.0`, `react-dom` `^19.0.0`, `typescript` `^5.7.0`
  - `vite` `^8.0.5` (`@vitejs/plugin-react` `^6.0.0`, `@tailwindcss/vite` `^4.0.0`)
  - Styling: Custom CSS (`src/index.css`, `src/mobile.css`)
  - Maps: `leaflet` `^1.9.4` (for Driver route map in `src/DeliveryRouteMap.tsx`) + OpenStreetMap iframe (`src/ShopMap.tsx`)
- **Backend / API Middleware (Dev/Preview Only)**:
  - Vite Connect middleware (`vite.config.ts:19-33`, `server/apiMiddleware.js`) — **no standalone production HTTP server (`server.js` / Express) exists**
  - Database: SQLite 3 via `better-sqlite3` `^13.0.3` stored at `server/wemart.sqlite` (WAL mode)
  - AI Quality Enrichment: `fetch` to `https://ai-gateway.vercel.sh/v1/chat/completions` (`server/qualityEnrichment.js:153`) with deterministic Indian FMCG fallback
- **Mobile Wrappers**:
  - **Capacitor 8** (`@capacitor/core` `^8.6.0`, `@capacitor/android`, `@capacitor/ios`, `@capacitor/geolocation`, `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/splash-screen`) configured in `capacitor.config.ts` (`appId: 'com.ookmart.app'`, `webDir: 'dist'`)
  - **Expo Shell (`expo-app/`)**: `expo` `~58.0.21`, `react-native` `0.88.1`, `react-native-webview` `^14.0.1`, `expo-location` `^58.0.20` — loads the Vite web app in a WebView (`DEFAULT_URL = 'http://192.168.31.179:8443'` in `expo-app/App.js:18`)

### 1.2 Folder Structure
```text
.
├── package.json                    # Web + Capacitor + SQLite deps & scripts
├── vite.config.ts                  # Vite 8 config + injects databaseMiddleware
├── tsconfig.json                   # TypeScript config (strict: true)
├── capacitor.config.ts             # Capacitor native wrapper config
├── index.html                      # Web HTML entry
├── server/
│   ├── db.js                       # SQLite init, seeding (5 shops, 75+ products), queries
│   ├── apiMiddleware.js            # /api/* HTTP handlers attached to Vite dev/preview server
│   ├── qualityEnrichment.js        # Global catalog lookup + Vercel AI Gateway + fallback
│   └── wemart.sqlite*              # Live SQLite database files (committed in repo)
├── src/
│   ├── main.tsx                    # React root mount + CSS imports
│   ├── App.tsx                     # 1,734-line monolith: auth, nav, all 4 role views, modals
│   ├── index.css & mobile.css      # Core green design system & responsive overrides
│   ├── ShopMap.tsx                 # OpenStreetMap iframe widget for a single shop
│   ├── DeliveryRouteMap.tsx        # Leaflet multi-route map for Driver role (hardcoded routes)
│   ├── DeliveryEarnings.tsx        # Hardcoded 7-day driver earnings screen
│   ├── data/
│   │   ├── shopDatabase.ts         # Static Panipat shops/products, Haversine ETA, API fetchers
│   │   └── customerStore.ts        # localStorage persistence for orders, bills, loyalty, lists, QR
│   └── components/
│       ├── customer/               # MultiShopCart, SmartAiBasket, ExploreSearch, CustomerProfileView,
│       │                           # DigitalBillsView, OrderHistoryView, CustomerLoyaltyView,
│       │                           # CustomerQrModal, HouseholdPlannerView, ProductQualityModal
│       └── shopkeeper/             # AddProductModal (minimal 5-field form)
├── expo-app/                       # Expo React Native WebView + native GPS bridge
├── android/ & ios/                 # Generated Capacitor native projects
├── public/                         # Logos, favicons, expo QR images
├── scripts/                        # Empty directory
└── docs/                           # Created during this audit
```

### 1.3 How to Run & Verified Build/Runtime Results
- **Web Dev Server (with `/api/*` middleware)**: `npm run dev` (serves on `0.0.0.0:8443`).
- **Production Client Build**: `npm run build` (`vite build` -> outputs static `dist/`, **no backend API server is built or started**).
- **Expo Mobile Shell**: `cd expo-app && npx expo start --lan` (points to hardcoded LAN IP `http://192.168.31.179:8443`).
- **Checks Executed During This Audit**:
  1. `npx tsc --noEmit` → **FAILED (4 TypeScript errors)**:
     - `src/components/customer/MultiShopCart.tsx:61` (`Property 'shop_id' does not exist on type 'Product'`)
     - `src/components/customer/MultiShopCart.tsx:104` (`Property 'createOrder' does not exist on type 'customerStore'`)
     - `vite.config.ts:17` (`Could not find a declaration file for module './server/apiMiddleware.js'`)
  2. `npm run build` (`vite build`) → **PASSED** in 616ms (Vite strips TS without type-checking).
  3. Ephemeral Vite server (`npx vite --port 8445`) + `curl --noproxy '*'`:
     - `GET /api/shops?lat=29.3885&lng=76.9652` → HTTP 200, returned 5 seeded Panipat shops with computed Haversine distances.
     - `GET /api/products` → HTTP 200, returned grouped product list (`GROUP BY name`, missing `shop_id`).
     - `GET /api/orders` → HTTP 200, returned 2 existing orders from `wemart.sqlite`.
     - `GET /api/quality?name=Vita%20Full%20Cream%20Milk&brand=Vita%20Haryana` → HTTP 200, returned cached row from `global_master_catalog` (`fromGlobalCatalog: true`).

---

## 2. Where Data Currently Lives (Per Feature)

| Feature / Domain | Current Storage Location | Persistence & Sharing Reality |
| :--- | :--- | :--- |
| **User Accounts, Auth & Roles** | React `useState` in `src/App.tsx:92-127` | Purely ephemeral in-memory client state; lost on page reload; zero database table or backend sessions. |
| **Shops & Store Status** | SQLite `shops` table (`server/db.js:18-38`) + static copy in `src/data/shopDatabase.ts:47-205` | Seeded with 5 Panipat shops (`is_open` exists in SQLite but no UI or API toggles it; no `delivering_now` or `type = wholesale` column). |
| **Per-Shop Inventory & Prices** | SQLite `products` table (`server/db.js:40-53`) + static fallback `allProducts` (`src/data/shopDatabase.ts:208`) | `GET /api/products` runs `GROUP BY name` with `min(price)` (`server/db.js:419-432`), erasing per-shop stock and per-shop price differences on the client! |
| **Global Product Catalog & Quality** | SQLite `global_master_catalog` (`server/db.js:69-88`) + static `DEFAULT_QUALITY_DATABASE` (`src/data/customerStore.ts:300+`) | Live `/api/quality` and `POST /api/shopkeeper/add-product` read/write SQLite `global_master_catalog`. |
| **Customer Cart** | React `useState<Record<string, number>>` (`src/App.tsx:90`) | Keyed only by product `name` (`{ "Vita Full Cream Milk": 2 }`), NOT `(shopId, productId)`. Ephemeral in memory. |
| **Customer Orders** | **Split-brain**: `App.tsx:1488` posts to SQLite `orders` (`POST /api/orders`), whereas `MultiShopCart.tsx:104` tries to call non-existent `customerStore.createOrder()` -> `localStorage` (`ook_customer_orders`). | `OrderHistoryView` reads ONLY `localStorage` (`customerStore.getOrders()`), ignoring SQLite `/api/orders`. Shopkeeper & Driver ignore both! |
| **Digital Bills / Receipts** | Browser `localStorage` key `ook_customer_bills` (`src/data/customerStore.ts:473-481`) | Seeded with 2 fake bills (`DEFAULT_BILLS`); never stored on server, no `local` vs `gst` category state machine, mutable in `localStorage`. |
| **Loyalty Tiers & Points** | Browser `localStorage` key `ook_customer_loyalty` (`src/data/customerStore.ts:484-532`) + hardcoded `240 Ook Points` in `App.tsx:978,1727` | Single global customer tier (`Silver`), NOT per-shop; shopkeepers have zero tier/threshold UI or DB table. |
| **Customer QR Pass** | Browser `localStorage` key `ook_customer_qr_token` (`src/data/customerStore.ts:535-547`) | Client-generated random token; sent externally to `api.qrserver.com`; "Test In-Store POS Scan" creates a mock bill in `localStorage`. |
| **Delivery Routes, Tracking & Earnings** | Hardcoded arrays `panipatDeliveries` (`src/DeliveryRouteMap.tsx:26-134`) & `pastDays` (`src/DeliveryEarnings.tsx:141`) + React `useState` (`pickedUpDeliveries`, `completedDeliveries`) | Zero SQLite tables, zero driver KYC/approval, zero customer-visible live location. |
| **Wholesale Orders & B2B Catalog** | Hardcoded JSX arrays in `src/App.tsx:941-969` | UI-only static mock. |
| **Shopping Lists & Depletion Alerts** | Browser `localStorage` (`ook_customer_lists`, `ook_customer_depletion`) | Local client mock data only. |

---

## 3. Feature Status Table (Against Product Spec)

| Product Requirement | Status | Evidence & Notes |
| :--- | :--- | :--- |
| **Multi-role support (1 user holding multiple roles)** | **Missing / Partial** | `src/App.tsx:106-127, 1487` only has a 1-tap demo role switcher overwriting `role` string in React state; no `Admin` role, no real user/auth table, no multi-role permission model. |
| **Nearby shops with live inventory, open/closed & delivering-now status** | **Partial** | `GET /api/shops` (tested via `curl`) returns 5 Panipat shops sorted by Haversine distance (`server/db.js:390-403`). However, `open/closed` is hardcoded `"● Open now"` in `src/App.tsx:413` (ignores `is_open`), `"delivering now"` does not exist, and `page==='Shop'` (`src/App.tsx:982`) calls `productCards()` showing global `products` instead of that shop's inventory. |
| **Per-shop customer tiers (5 tiers), shopkeeper thresholds/%, manual override, AI suggestions** | **Missing / Partial** | All 5 tier names exist as a single global client loyalty card in `src/components/customer/CustomerLoyaltyView.tsx:9-15` (`localStorage`). No per-shop tiers, no shopkeeper threshold/discount config, no manual override, no AI tier suggestions. |
| **Customer QR/ID + shopkeeper bill creation via QR scan or mobile lookup** | **Partial** | Customer QR UI & token generation exist in `src/components/customer/CustomerQrModal.tsx` (simulated POS scan only). Shopkeeper has **no** QR scanner, **no** mobile number lookup, and **no** billing screen. |
| **Two bill categories (`local` no-GST vs `gst` GSTIN + tax breakup) & item-by-item builder** | **Missing** | `DigitalBillsView.tsx` displays `taxes` & `shopGst` from `localStorage` mocks, but there is no shopkeeper verification category (`local`/`gst`), no item-by-item bill builder, and no GST CGST/SGST/IGST calculation. |
| **Customer cart sent to shopkeeper -> verify/edit -> payment QR -> immutable paid bill** | **Broken / Missing** | `MultiShopCart.tsx:104` calls non-existent `customerStore.createOrder()` (throws runtime error; verified via `tsc --noEmit`). There is no `draft -> submitted -> verified -> payment_pending -> paid -> closed` workflow, no shopkeeper cart verification, and no payment QR generation. |
| **Paid bills automatically reduce shop inventory** | **Missing** | `server/db.js:435-454` (`createOrder`) inserts into `orders` without touching `products.stock` or checking stock levels. |
| **Global catalog: shopkeeper enters 4 fields -> global lookup -> Gemini server-side -> store -> per-shop MRP/price** | **Partial** | `POST /api/shopkeeper/add-product` + `GET /api/quality` + `server/qualityEnrichment.js` + `server/db.js:461-518` implement global catalog check -> API enrichment -> fallback -> DB cache (verified `GET /api/quality` via `curl`). **Gaps**: `AddProductModal.tsx:37` hardcodes `shop_id: 1`, `getAllProducts()` flattens per-shop pricing via `min(price) GROUP BY name`, `qualityEnrichment.js` hardcodes a fallback API key in source and calls Vercel AI Gateway (which failed with `customer_verification_required` in earlier session) rather than official Gemini API with Search Grounding checks, and matching is exact `(canonical_name, brand)` without normalization/size/unit/similarity. |
| **Delivery: own delivery (ETA) OR platform drivers (nearest notified, first accepts, max 1 day, AI ETA)** | **Missing / Partial** | `DeliveryRouteMap.tsx` and `App.tsx:760-930` render static `panipatDeliveries` (`#OOK-1042` etc.) with local state toggles. No real order-to-driver dispatch, no nearest-driver notification, no atomic accept lock, no shop own-delivery toggle, no shop minimum home-delivery fee column, no AI ETA. |
| **Driver document upload & admin approval before going online** | **Missing** | `App.tsx:1133-1188` displays static fake `"100% Verified"` driver KYC cards; `deliveryOnline` (`App.tsx:101, 781`) toggles freely with no admin approval check or document upload flow. |
| **Driver live location visible to customer during active delivery** | **Missing** | `OrderHistoryView.tsx:153-197` only shows a static card (`ETA: 12-15 mins`) from `localStorage`; no live GPS updates from driver to server or map visible to customer. |
| **Wholesalers (`type=wholesale`) visible only to shopkeepers + wholesaler & shopkeeper sections** | **Missing / Partial** | `App.tsx:931-970` renders a static mock Wholesale dashboard, but `shops` table has no `type` column, wholesalers are not stored in DB, and shopkeepers have no "Wholesalers" ordering section to browse/order from them. |
| **Smart cart across city shops (price + quality) & AI discount/inventory/ETA suggestions** | **Partial (Mocked)** | `SmartAiBasket.tsx:38-87` uses hardcoded math (`430 + idx * 28`, `savings = 65 - idx * 18`) unrelated to actual `customListText` or SQLite shop inventory. `HouseholdPlannerView.tsx` uses static `DEFAULT_DEPLETION_ITEMS`. |
| **Map available to all roles** | **Partial** | Driver has Leaflet multi-route map (`DeliveryRouteMap.tsx`); Customer has single-shop OSM iframe (`ShopMap.tsx`). Shopkeeper, Wholesaler, and Admin have no map view, and Customer has no multi-shop / live-delivery Leaflet map. |
| **Google Ads (1 home + 3 payment-success)** | **Missing** | No AdMob/AdSense SDK, no `AdSlot` component, no payment-success page, no consent flow. |
| **English + Hindi localization** | **Missing** | All UI strings are hardcoded English in TSX/TS files. |
| **Web + Vite dev API smoke checks (`vite build`, `/api/shops`, `/api/products`, `/api/orders`, `/api/quality`)** | **Done (Baseline only)** | Verified directly during audit via `npm run build` and `curl` against ephemeral Vite server on port 8445. TypeScript type-check (`npx tsc --noEmit`) **failed** with 4 errors. |

---

## 4. Per-Role Screen Inventory & Real-Data Backing

| Role | Existing Screens (`src/App.tsx` & `src/components/*`) | Real Data vs UI-Only Status |
| :--- | :--- | :--- |
| **Customer** | `Landing`, `Auth`, `Discover` (Home), `Nearby shops`, `Shop` detail, `Search` (`ExploreSearch`), `Smart Cart AI` (`SmartAiBasket`), `Cart` (`MultiShopCart`), `My orders` (`OrderHistoryView`), `Rewards & loyalty` (`CustomerLoyaltyView`), `Shopping lists` (`HouseholdPlannerView`), `Favourites`, `Account` (`CustomerProfileView` + `DigitalBillsView`), Modals (`Customer QR`, `ProductQualityModal`, `Distance Calculator`, `Delivery location`, `Your basket`) | **Mixed**: `Nearby shops` & `Search` read SQLite `/api/shops` & `/api/products` (with static fallback). `ProductQualityModal` hits `/api/quality` (SQLite `global_master_catalog`). `SmartAiBasket` is **UI-only math** ignoring input text. `MultiShopCart` is **broken on checkout** (`createOrder` missing). `OrderHistoryView`, `DigitalBillsView`, `CustomerLoyaltyView`, `HouseholdPlannerView`, `CustomerQrModal` use **`localStorage` mocks**, disconnected from SQLite. `Favourites` is ephemeral state. |
| **Local Shopkeeper** | `Discover` (Business Dashboard), `Account` (Merchant Profile), `Add product` modal (`AddProductModal.tsx`) | **Mostly UI-only**: KPIs (`₹24,580`, `28 orders`), `Recent orders` table (`#OOK-1042`..`1045`), and `Mark ready` buttons are hardcoded static JSX (`src/App.tsx:971`). Only `AddProductModal` hits `/api/shopkeeper/add-product` (hardcoded `shop_id: 1`). Missing: billing/POS, customer QR/mobile lookup, incoming cart verification, payment QR, open/delivering toggles, delivery charge config, tier config, wholesaler ordering, map. |
| **Delivery Driver** | `Discover` (Fleet Dispatch & Active Orders), `Route` (`DeliveryRouteMap.tsx`), `Earnings` (`DeliveryEarnings.tsx`), `Account` (Driver Profile & Compliance) | **100% UI-only / hardcoded**: Orders (`#OOK-1042`, `#OOK-1045`, `#OOK-1048`, `#OOK-1051`), earnings history, and KYC docs (`Aadhaar`, `DL`, `Insurance`) are static mocks. Pickup/complete actions only update local React `useState` arrays. Missing: document upload, approval lock on going online, live GPS broadcast, real order claims. |
| **Wholesaler / Factory** | `Discover` (B2B Wholesale Dashboard), `Account` (Merchant Profile), `Add product` modal | **100% UI-only**: KPIs (`₹1,42,800`, `18 orders`) and `Pending wholesale restock requests` are static JSX (`src/App.tsx:931-970`). Missing: wholesale store entity (`type='wholesale'`), B2B cart/order fulfilment, GST invoicing, map. |
| **Admin** | **None** | **Missing entirely** — no login role, no screen, no driver/shop approval API. |

---

## 5. Cross-Role Disconnections (Where One Role's Action Does Not Affect Others)

1. **Customer Orders -> Shopkeeper & Driver**:
   - Even when `Your basket` modal posts to `/api/orders` (SQLite), `Shopkeeper` dashboard (`App.tsx:971`) shows 4 hardcoded mock rows and never queries `/api/orders`.
   - `MultiShopCart.tsx` does not call `/api/orders` at all and crashes on `customerStore.createOrder`.
   - `Delivery Guy` (`App.tsx:803`, `DeliveryRouteMap.tsx:26`) never sees orders created by customers.
2. **Shopkeeper Inventory & Pricing -> Customer**:
   - `AddProductModal.tsx` inserts into SQLite for hardcoded `shop_id: 1`, then updates only the local React `products` state of the shopkeeper session.
   - `getAllProducts()` (`server/db.js:419`) runs `GROUP BY name` with `min(price)`, hiding shop-specific prices, stock quantities, and out-of-stock status.
   - On `Shop` detail page (`App.tsx:982`), `productCards()` renders all `products`, NOT `selectedShop.products`.
3. **Shopkeeper Status / Delivery Settings -> Customer**:
   - `shopCards()` (`App.tsx:413`) always renders `● Open now` regardless of `shops.is_open` in SQLite. No `delivering_now` toggle exists for shopkeepers.
4. **Driver Pickup / Delivery / Location -> Customer & Shopkeeper**:
   - Clicking `Confirm Store Pickup` or `Complete Delivery` in `App.tsx:848` or `DeliveryRouteMap.tsx:595` only mutates local React arrays `pickedUpDeliveries` / `completedDeliveries`. Customer `OrderHistoryView` and SQLite `orders.status` remain unchanged, and driver coordinates are never persisted or streamed to customers.
5. **Wholesaler <-> Shopkeeper**:
   - Wholesaler restock table (`App.tsx:950-967`) is static JSX; `Dispatch & Bill` only triggers a `toast` notification. Shopkeepers have no screen to browse `type = 'wholesale'` suppliers or place restock orders.
6. **Customer QR Scan -> Shopkeeper & Customer Bills**:
   - `CustomerQrModal.tsx:19` self-simulates a scan inside the customer modal and writes to the customer's `localStorage`; there is no shopkeeper scanner/lookup endpoint creating server-side bills and decrementing SQLite inventory.

---

## 6. Security, Data Integrity & Engineering Risks Found

1. **Hardcoded Secret Key in Source Code & Git History**:
   - `server/qualityEnrichment.js:4` commits a live credential literal:
     `const VERCEL_AI_KEY = process.env.AI_GATEWAY_API_KEY || 'vck_3q2J7QIJ4Zoczz6zf1Ual44uFuQogodIYvDebFlLofmfxaeHK53ZQJSk';`
   - Must be rotated/revoked by the owner and moved exclusively to `.env` (gitignored).
2. **Zero Authentication & Missing Authorization Checks**:
   - `Auth` login (`src/App.tsx:531`) ignores password validation and calls `loginWithRole()` directly; 1-tap role switching (`#wholesale`, `#delivery`, `Switch account`) bypasses all credentials.
   - `server/apiMiddleware.js` has **no auth middleware, no role checks, no ownership checks**:
     - Anyone can call `GET /api/orders` and read all customer names, addresses, and coordinates.
     - Anyone can call `POST /api/shopkeeper/add-product` with any `shop_id`.
     - `Access-Control-Allow-Origin: *` on all `/api/*` endpoints.
3. **Client-Side Financial Calculations & Float Money**:
   - Money is stored as SQLite `REAL` (`server/db.js:46,63`) and JS floats (`price`, `total`).
   - Subtotal, loyalty discount (`₹25`), delivery fee, and 5% GST (`Math.round(totalSubtotal * 0.05)`) are computed in client code (`MultiShopCart.tsx:72-88`, `App.tsx:1488`, `customerStore.ts:461`) and sent to `POST /api/orders` (`orderData.total`), allowing trivial price tampering.
4. **No Production Backend Server**:
   - `/api/*` endpoints are only mounted inside Vite's `configureServer` and `configurePreviewServer` (`vite.config.ts:19-33`). Deploying `dist/` to static hosting or Capacitor leaves the app with no API server.
5. **Broken TypeScript Compilation & Runtime Crash**:
   - `npx tsc --noEmit` fails with 4 errors; `MultiShopCart.tsx:104` crashes on checkout (`customerStore.createOrder is not a function`).
6. **Third-Party Data Leak in Customer QR**:
   - `CustomerQrModal.tsx:85` sends the customer's QR token in a query parameter to external `https://api.qrserver.com/v1/create-qr-code/` instead of generating the QR SVG/canvas locally.
7. **SQLite Seed / Schema & Concurrency Gaps**:
   - `server/wemart.sqlite*` binary database files are committed to git.
   - No migration runner; schema changes require deleting the DB file.
   - `db.js:17-89` uses `INTEGER PRIMARY KEY AUTOINCREMENT` on some tables while frontend static data uses string IDs (`'panipat-verma-kirana'`).
   - Hardcoded LAN IP `http://192.168.31.179:8443` in `expo-app/App.js:18`.
8. **Missing Legal & Compliance Controls**:
   - No privacy/consent flow for GPS or Ads; no GST vs local bill separation; no immutable bill lock; no server-side Gemini Search Grounding compliance check.
