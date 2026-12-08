# Ook Mart — Frontend & Server Modular Architecture (Post WP-0b)

> **Reference**: [PLAN.md](./PLAN.md) · [BASELINE.md](./BASELINE.md) · [DEAD_CODE.md](./DEAD_CODE.md) · [STOPGAPS.md](./STOPGAPS.md)

---

## 1. Directory Layout

```
src/
├── App.tsx                       # Root <HashRouter><AppProvider><AppShell /></AppProvider></HashRouter>
├── main.tsx                      # React 19 entry point + CSS imports (index.css, mobile.css)
├── index.css / mobile.css        # Preserve-theme design tokens & 480px mobile-first shell
├── app/
│   ├── AppContext.tsx            # Shared application state provider + router-backed navigation (`go`, `setPage`)
│   ├── AppShell.tsx              # Top-level shell layout (`DesktopSidebar`, `DesktopTopbar`, `<Routes>`, mobile chrome, modals)
│   ├── AuthGuard.tsx             # TODO(WP-3) passthrough role-route guard placeholder
│   ├── MainRoleRoutes.tsx        # Declarative React Router routes across Customer, Shopkeeper, Driver, Wholesaler
│   ├── haptics.ts                # Capacitor haptic feedback wrapper (no-op on web)
│   ├── routes.ts                 # Canonical route mapping (`pageToPath`, `pathToPage`, `getRoleFromPath`, `LEGACY_HASH_REDIRECTS`)
│   ├── useAppEffects.ts          # API boot fetches, legacy hash redirects, role-from-path sync, Capacitor native lifecycle/backButton
│   └── useGpsLocation.ts         # Browser + Capacitor Geolocation hook & Panipat bounds clamping
├── data/
│   ├── customerMockData.ts       # Mock customer profiles/loyalty/bills/orders/planner (`// MOCK:` markers)
│   ├── customerStore.ts          # Temporary localStorage store (`// TODO(WP-7c)` on `createOrder`)
│   ├── customerTypes.ts          # Customer domain types
│   ├── panipatSeedData.ts        # Static Panipat shops, products, presets (`// TODO(WP-5)` + `// MOCK:` markers)
│   └── shopDatabase.ts           # Haversine route estimation + `/api/*` fetchers with offline seed fallback
├── roles/
│   ├── customer/
│   │   ├── components/           # CustomerQrModal, ProductQualityModal, ShopCardsGrid, ShopCartGroupCard, CheckoutSummaryCard
│   │   └── pages/                # CustomerDiscoverPage, CustomerShopDetailPage, CustomerFavouritesPage, ExploreSearch, SmartAiBasket, MultiShopCart, CustomerLoyaltyView, HouseholdPlannerView, OrderHistoryView, CustomerProfileView, DigitalBillsView
│   ├── shopkeeper/
│   │   ├── components/           # AddProductModal
│   │   └── pages/                # ShopkeeperDashboardPage, ShopkeeperProfilePage
│   ├── driver/
│   │   ├── components/           # DriverWalletAndDocs, EarningsDaywiseSection, EarningsMonthlySection, EarningsIcon, RouteBottomSheet, renderLeafletRoutes
│   │   ├── data/                 # mockDeliveries, mockEarnings (`// MOCK:` markers)
│   │   └── pages/                # DriverDispatchPage, DriverRoutePage, DriverEarningsPage, DriverProfilePage
│   └── wholesaler/
│       └── pages/                # WholesalerDashboardPage, WholesalerProfilePage
└── shared/                       # AppModals, AuthPage, DeliveryLocationModal, DesktopSidebar, DesktopTopbar, DistanceCalculatorModal, Icon, LandingPage, MobileBottomNav, MobileHeader, ProductCardsGrid, SectionHeading, ShopMap, media

server/
├── index.ts                      # Express API + static/health/CORS + envGuard prod startup check (legacy SQLite routes kept additive during WP-1..WP-4)
├── config/
│   └── envGuard.ts               # Fail-closed startup guard rejecting prod dev-flags / DB seed markers; assertSeedAllowed for seed scripts
├── db.ts / db.js                 # Legacy SQLite bootstrap (supports SQLITE_PATH for test isolation; kept serving existing routes until WP-5..WP-9)
├── qualityEnrichment.js          # Server-side Gemini product enrichment (key stays server-side only)
├── db/
│   ├── knex.ts                   # Dialect-selectable Knex factory (`pg` now, `oracledb` Thin later), pool<=20, UTC parsers, `withTransaction`
│   ├── columnHelpers.ts          # Portable schema helpers (`id` CHAR(36), `money`, `bps`, `flag`, `utcTimestamp`, `latLng`, `bigText`, `str`, `fixedChar`)
│   ├── rowMapper.ts              # Cross-DB normalization (money/BIGINT bounds check, flags->boolean, UTC ISO dates, `''`->NULL, case-insensitive columns)
│   ├── oracleConfig.ts           # Thin-mode Oracle Always Free config from env vars only (wallet external)
│   ├── oracleReservedWords.ts    # Official Oracle 23ai SQL Reserved Words (`docs.oracle.com`)
│   └── migrations/               # 6 domain migrations (`001_users_and_roles` .. `006_wholesale_and_audit`) tracked via `knex_migrations`
└── repositories/
    ├── interfaces.ts             # Domain interfaces for all repositories (`IUserRepo`, `IShopRepo`, `IInventoryRepo`, `ICatalogRepo`, `IBillRepo`, `IDeliveryRepo`, `IWholesaleRepo`, `ITierRepo`, `IAuditRepo`)
    ├── BaseRepo.ts               # Shared connection/transaction/UUID/mapping base class
    ├── UserRepo.ts               # Implemented for WP-2/WP-3 (`app_user`, `user_role_link`)
    └── ShopRepo.ts               # Implemented for WP-2/WP-3 (`shop_store` CRUD, retail bounding box, wholesale filter, status toggles)

scripts/
├── migrate.ts                    # Knex CLI (`up`, `down`, `status`) against `DATABASE_URL` / `--test`
├── verify-oracle.ts              # Pending-owner-setup Oracle Thin-mode migration & repository smoke check
├── seed.ts                       # Idempotent transactional dev seed CLI (`npm run db:seed`)
├── reset-db.ts                   # Dev-only rollback + re-migrate + seed CLI (`npm run db:reset`)
├── seed-verify.ts                # Automated seed data & GST/reservation invariant verifier (`npm run db:seed:verify`)
├── seed-summary.ts               # Database table counts & role/bill breakdown (`npm run db:summary`)
└── seed/                         # Deterministic UUIDv5 modules (`prng`, `validators`, `gstCalculator`, `catalogData`, `seedShops`, `seedDriversAndCatalog`, `seedBillsAndDeliveries`, `seedWholesale`)

tests/
├── db/                           # Schema lint, DB constraint/TZ parity (`db.test.ts`), and WP-2 envGuard/SeedCalculator/seed idempotency (`seed.test.ts`)
└── smoke/                        # Isolated SQLite fixture + deterministic offline Playwright UI smoke & visual baseline (`25` zero-mask snapshots + router tests)
```

Every TypeScript / TSX file under `src/` is kept under ~300 lines (current maximum is 297 lines in [ExploreSearch.tsx](../src/roles/customer/pages/ExploreSearch.tsx)).

---

## 2. Database Layer Architecture (WP-1)

1. **Additive Transition**: The legacy SQLite layer (`server/db.js`) remains intact and serves existing `/api/*` endpoints unchanged until domain routes migrate in `WP-5` through `WP-9`.
2. **PostgreSQL Locally & Oracle Portability**:
   - Local PostgreSQL 18.3 runs `ookmart_dev` and `ookmart_test` under non-superuser role `ookmart_app`, capped at `DB_POOL_MAX <= 20`.
   - `server/db/knex.ts` forces `SET TIME ZONE 'UTC'` on every pooled connection and registers `node-postgres` parsers (`OID 1114` / `OID 1184`) so timestamps read and write identically under `TZ=UTC` and `TZ=Asia/Kolkata`.
   - All migrations call [columnHelpers.ts](../server/db/columnHelpers.ts) exclusively (enforcing `CHAR(36)` UUID `id`s + exact-length `CHECK`, `BIGINT` paise, `SMALLINT` `0/1` flag `CHECK`s, `<= 30`-char Oracle-safe names, no nullable composite uniques, indexed FKs, and no indexed `TEXT`/`CLOB` columns).
   - `node-oracledb` Thin-mode configuration ([oracleConfig.ts](../server/db/oracleConfig.ts)) and [verify-oracle.ts](../scripts/verify-oracle.ts) are prepared cleanly (`pending owner setup`).

---

## 3. Routing Architecture (`HashRouter` vs `BrowserRouter`)

### Decision: `HashRouter` (from `react-router-dom`)
`HashRouter` is used in [App.tsx](../src/App.tsx) (`#/landing`, `#/auth`, `#/customer/*`, `#/shopkeeper/*`, `#/driver/*`, `#/wholesaler/*`).

### Why `HashRouter` over `BrowserRouter` right now
1. **Static builds & `npm start` without editing `server/`**: WP-0b explicitly forbids modifying `server/`. Without a server catch-all fallback serving `dist/index.html` on arbitrary client subpaths, `BrowserRouter` would return HTTP `404` when deep-linking directly to `/customer/cart` or `/driver/route` against `dist-server/index.js` or static object storage. `HashRouter` resolves `index.html` at `/` and lets the client router read the hash fragment (`#/customer/cart`).
2. **Capacitor iOS (`capacitor://localhost`) & Android (`https://localhost`) compatibility**: Capacitor WebViews load local bundled assets (`dist/index.html`) from `capacitor://localhost` and `https://localhost`. Hash routes work reliably on cold-start reloads and arbitrary deep links without native asset-handler rewrites.
3. **Preserves legacy hash compatibility**: The pre-WP-0b app used raw `window.location.hash` shortcuts (`#auth`, `#route`, `#earnings`, etc.). `useAppEffects.ts` translates those legacy bare hashes via `LEGACY_HASH_REDIRECTS` cleanly into canonical routes (`#/auth`, `#/driver/route`, `#/driver/earnings`).
4. **Reversible migration path**: Switching to `BrowserRouter` in `App.tsx` is a single-component swap once `server/index.ts` adds an HTML5 SPA fallback middleware (for non-`/api/*` `GET` routes) and Android App Links / iOS Universal Links are configured.

---

## 4. Canonical URL Map & Auth Guard Placeholder

| Prefix / Route | Screen | Guard |
| :--- | :--- | :--- |
| `/`, `/landing` | Welcome & 1-tap Demo Portal ([LandingPage.tsx](../src/shared/LandingPage.tsx)) | Public |
| `/auth` | Login / Sign Up ([AuthPage.tsx](../src/shared/AuthPage.tsx)) | Public |
| `/customer/discover`, `/customer/nearby` | Customer Home & Nearby Shops | `<AuthGuard allowedRole="customer">` (`TODO(WP-3)`) |
| `/customer/search` | Product & Store Explore Search | `<AuthGuard allowedRole="customer">` (`TODO(WP-3)`) |
| `/customer/smart-cart` | Smart Cart AI Optimizer | `<AuthGuard allowedRole="customer">` (`TODO(WP-3)`) |
| `/customer/cart` | Multi-Shop Cart & Checkout | `<AuthGuard allowedRole="customer">` (`TODO(WP-3)`) |
| `/customer/shop`, `/customer/shop/:shopId` | Shop Detail & Catalogue | `<AuthGuard allowedRole="customer">` (`TODO(WP-3)`) |
| `/customer/rewards`, `/customer/favourites`, `/customer/lists`, `/customer/orders`, `/customer/account` | Loyalty, Favourites, Lists, Orders, Customer Profile | `<AuthGuard allowedRole="customer">` (`TODO(WP-3)`) |
| `/shopkeeper/dashboard`, `/shopkeeper/orders`, `/shopkeeper/catalogue`, `/shopkeeper/search`, `/shopkeeper/account` | Shopkeeper Business Dashboard & Store Profile | `<AuthGuard allowedRole="shopkeeper">` (`TODO(WP-3)`) |
| `/driver/dispatch`, `/driver/search`, `/driver/route`, `/driver/earnings`, `/driver/account` | Driver Dispatch, Live Leaflet Route Map, Earnings, Profile | `<AuthGuard allowedRole="driver">` (`TODO(WP-3)`) |
| `/wholesaler/dashboard`, `/wholesaler/orders`, `/wholesaler/catalogue`, `/wholesaler/search`, `/wholesaler/account` | B2B Wholesaler Dashboard & Account | `<AuthGuard allowedRole="wholesaler">` (`TODO(WP-3)`) |

- **Browser Back / Forward & Deep Links**: `AppContext` derives `page` from `useLocation().pathname` via [routes.ts](../src/app/routes.ts) and keeps `role` synchronized via `getRoleFromPath(pathname)` when navigating directly to any role URL or using browser Back/Forward across roles.
- **Stopgaps & Dead Code**: Client-side temporary stopgaps are tracked in [STOPGAPS.md](./STOPGAPS.md); preserved dead/hidden code from the extraction is documented in [DEAD_CODE.md](./DEAD_CODE.md).
