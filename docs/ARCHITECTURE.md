# Ook Mart — Frontend & Server Modular Architecture (Post WP-8a)

> **Reference**: [PLAN.md](./PLAN.md) · [PROGRESS.md](./PROGRESS.md) · [DECISIONS.md](./DECISIONS.md) · [BASELINE.md](./BASELINE.md) · [DEAD_CODE.md](./DEAD_CODE.md) · [STOPGAPS.md](./STOPGAPS.md)

---

## 1. Directory Layout

```
src/
├── App.tsx                       # Root <HashRouter><I18nProvider><AppProvider><AppShell /></AppProvider></I18nProvider></HashRouter>
├── main.tsx                      # React 19 entry point + CSS imports (index.css, mobile.css)
├── index.css / mobile.css        # Preserve-theme design tokens & 480px mobile-first shell
├── app/
│   ├── AppContext.tsx            # Shared app/auth/i18n/SSE-synced state provider + router navigation
│   ├── AppShell.tsx              # Top-level shell layout (`DesktopSidebar`, `DesktopTopbar`, `<Routes>`, mobile chrome, modals)
│   ├── AuthGuard.tsx             # JWT + canonical RBAC role guard (`customer`, `shopkeeper`, `driver`, `wholesaler`, `admin`)
│   ├── authClient.ts             # In-memory JWT access token, `HttpOnly` refresh cookie + `ook_has_session` hint, OTP & dev-login clients
│   ├── sseClient.ts              # Fetch-based Authenticated SSE client (`/api/events/stream`) with 30s polling fallback
│   ├── MainRoleRoutes.tsx        # Declarative React Router routes across Customer, Shopkeeper, Driver, Wholesaler
│   ├── haptics.ts                # Capacitor haptic feedback wrapper (no-op on web)
│   ├── routes.ts                 # Canonical route mapping (`pageToPath`, `pathToPage`, `getRoleFromPath`, `LEGACY_HASH_REDIRECTS`)
│   ├── useAppEffects.ts          # Boot auth refresh, SSE subscription, API fetches, legacy hash redirects, Capacitor lifecycle
│   └── useGpsLocation.ts         # Browser/Capacitor Geolocation hook + `/api/public/config` service-area defaults
├── i18n/
│   ├── I18nContext.tsx           # Locale state (`en` | `hi`), DOM/HTML lang sync, English fallback lookup
│   ├── format.ts                 # Intl formatters for INR (paise -> ₹) and `Asia/Kolkata` dates/times
│   ├── en.json / hi.json         # 536 EN/HI translation keys across shared shell, auth, customer, shopkeeper, POS, cart, payments & receipts
│   └── types.ts                  # Typed translation keys & locale codes
├── config/
│   └── ads.ts                    # WP-11 AdMob allowlist (`home_banner`, `payment_success_1..N`), kill switches, `IAdProvider` + `NullAdProvider`
├── components/
│   └── ads/                      # WP-11 `<AdSlot />`, `adConsent.ts`, `<ConsentModal />` (native-only; renders `null` on web)
├── data/
│   ├── billingApi.ts             # Typed clients for `/api/bills/preview`, `/api/me/bills*`, `/api/me/addresses*`, `/api/shop/bills*`, `/api/shop/customer-lookup`
│   ├── intelligenceApi.ts        # Typed clients for `/api/smart-cart/*`, `/api/shop/restock-suggestions`, `/api/me/pantry-forecast`, `/api/me/lists*`, `/api/map/data`
│   ├── onboardingAdminApi.ts     # Typed clients for `/api/onboarding/*`, `/api/docs/:scope/:docId`, and `/api/admin/*`
│   ├── customerMockData.ts       # Guest/unmigrated datasets pending WP-8/WP-10 (planner/lists/quality fallback; orders/bills migrated)
│   ├── customerStore.ts          # Read-only 50-bill offline cache (`ook_offline_bills_cache_v1`, purged on logout) + loyalty/lists/guest QR
│   ├── customerTypes.ts          # Customer domain types
│   ├── panipatSeedData.ts        # Offline fallback seed coordinates/items when `/api/public/*` fails offline
│   └── shopDatabase.ts           # Live PG `/api/public/*`, `/api/shop/*`, `/api/me/tiers`, `/api/catalog/*` clients
├── roles/
│   ├── customer/
│   │   ├── components/           # AddressPickerSection, CheckoutSummaryCard, CustomerPaymentModal, CustomerQrModal, PaymentSuccessReceiptModal, ProductQualityModal, ShopCardsGrid, ShopCartGroupCard
│   │   └── pages/                # CustomerDiscoverPage, CustomerShopDetailPage, CustomerFavouritesPage, ExploreSearch, SmartAiBasket, MultiShopCart, CustomerLoyaltyView, HouseholdPlannerView, OrderHistoryView, CustomerProfileView, DigitalBillsView
│   ├── shopkeeper/
│   │   ├── components/           # AddProductModal, ShopkeeperCartQueue, ShopkeeperLiveControls, ShopkeeperPaymentModal, ShopkeeperPosPanel, ShopkeeperSalesLedger, ShopkeeperUpiSettings
│   │   └── pages/                # ShopkeeperDashboardPage, ShopkeeperProfilePage
│   ├── driver/
│   │   ├── components/           # DriverWalletAndDocs, EarningsDaywiseSection, EarningsMonthlySection, EarningsIcon, RouteBottomSheet, renderLeafletRoutes
│   │   ├── config/
│   └── ads.ts                    # WP-11 AdMob allowlist (`home_banner`, `payment_success_1..N`), kill switches, `IAdProvider` + `NullAdProvider`
├── components/
│   └── ads/                      # WP-11 `<AdSlot />`, `adConsent.ts`, `<ConsentModal />` (native-only; renders `null` on web)
├── data/                 # mockDeliveries, mockEarnings (pending WP-8b/8c)
│   │   └── pages/                # DriverDispatchPage, DriverRoutePage, DriverEarningsPage, DriverProfilePage
│   ├── wholesaler/
│   │   └── pages/                # WholesalerDashboardPage, WholesalerProfilePage
│   ├── onboarding/
│   │   ├── components/           # ApplicationStatusCard, DriverOnboardingForm, PrivateDocUploader, ShopOnboardingForm
│   │   └── pages/                # OnboardingPortalPage
│   └── admin/
│       ├── components/           # AdminApplicationDetailModal, AdminApplicationsPanel, AdminModerationAndAuditPanel
│       └── pages/                # AdminDashboardPage
└── shared/                       # AppModals, AuthPage, DeliveryLocationModal, DesktopSidebar, DesktopTopbar, DistanceCalculatorModal, Icon, LandingPage, LocalQrCode, MobileBottomNav, MobileHeader, ProductCardsGrid, QrScannerModal, SectionHeading, ShopMap, media

server/
├── index.ts                      # Express API + CORS allowlist + rate limits + envGuard + reservation sweeper + WP-3..WP-7d routers
├── config/
│   └── envGuard.ts               # Fail-closed prod startup check (secrets, CORS, ALLOW_DEV_AUTH, seed markers)
├── db.ts / db.js                 # Legacy SQLite bootstrap (disabled in prod; unused by frontend after WP-7d)
├── db/
│   ├── knex.ts                   # Dialect-selectable Knex factory (`pg` local, `oracledb` Thin ready), pool<=20, UTC parsers, `withTransaction`
│   ├── columnHelpers.ts          # Portable schema helpers (`CHAR(36)`, `BIGINT`, `SMALLINT` flags, `<=30` char identifiers)
│   ├── rowMapper.ts              # Cross-DB normalization
│   ├── oracleConfig.ts           # Thin-mode Oracle Always Free config from env vars only
│   ├── oracleReservedWords.ts    # Official Oracle 23ai reserved word lint list
│   └── migrations/               # 11 migrations (`001_users_and_roles` .. `011_onboarding_docs_and_admin`)
├── routes/
│   ├── addresses.ts              # `/api/me/addresses*` customer delivery addresses w/ coordinates
│   ├── admin.ts                  # `/api/admin/*` verification queue, directories, catalog moderation & audit log
│   ├── auth.ts                   # OTP request/verify, refresh cookie rotation, logout, dev-login, `/api/me/qr-token`
│   ├── bills.ts                  # `/api/bills/preview`, `/api/me/bills*`, `/api/shop/bills*`, `/api/shop/customer-lookup`
│   ├── driverStatus.ts           # `/api/driver/status` request-time doc expiry & KYC gating
│   ├── onboarding.ts             # `/api/onboarding/*`, magic-byte `/api/onboarding/docs/upload`, owner/admin `/api/docs/:scope/:docId`
│   ├── roleScopes.ts             # Route RBAC middleware (`requireAuth`, `requireRoles`, `requireShopOwner`)
│   ├── routeInspector.ts         # Startup/test route authorization & wholesale-leak inspection helper
│   ├── routes/                   # Express routers (`addresses`, `admin`, `auth`, `bills`, `catalog`, `customerTiers`, `delivery`, `driverStatus`, `events`, `onboarding`, `publicShops`, `shopOwner`, `wholesale`)
├── services/
│   ├── authService.ts / otpService.ts / otpProvider.ts / tokenService.ts / rateLimiter.ts  # Auth, OTP, JWT/refresh rotation, rate limiting
│   ├── shopService.ts / sseHub.ts / suggestionProvider.ts                                  # PG shop discovery, SSE hub, advisory tier suggestions
│   ├── billing/                  # `moneyEngine.ts`, `stateMachine.ts`, `paymentProvider.ts`, `stockReservation.ts`, `billPersistence.ts`, `billService.ts`, `billPaymentService.ts`, `addressService.ts`
│   ├── delivery/                 # `deliveryStateMachine.ts`, `deliveryPin.ts`, `etaEstimator.ts`, `deliveryJobCreator.ts`, `dispatchService.ts`, `deliveryLifecycleService.ts`, `deliveryQueryService.ts`, `dispatchSweeper.ts`, `locationTrackingService.ts`
│   ├── onboarding/               # `validators.ts`, `fileStorage.ts`, `onboardingStateMachine.ts`, `onboardingHelpers.ts`, `onboardingDocService.ts`, `onboardingService.ts`, `driverStatusService.ts`, `adminService.ts`, `adminActionService.ts`, `adminModerationService.ts`
│   ├── wholesale/                # `wholesaleMoneyEngine.ts`, `wholesaleStateMachine.ts`, `wholesaleSeq.ts`, `wholesaleOrderMapper.ts`, `wholesaleStockHelper.ts`, `wholesaleBuyerService.ts`, `wholesaleOwnerService.ts`
│   └── catalogNormalizer.ts / catalogMatcher.ts / enrichWorker.ts                          # Normalizer, barcode/normalized/token matcher, Mock/LiveGemini enrichment worker
└── repositories/                 # Domain interfaces + BaseRepo, UserRepo, ShopRepo

scripts/
├── admin-create.ts / migrate.ts / seed.ts / reset-db.ts / seed-verify.ts / seed-summary.ts / verify-oracle.ts
└── seed/                         # Deterministic UUIDv5 seed modules

tests/
├── api/                          # Auth/RBAC (`auth.test.ts`), Shops/Tiers/SSE (`shops.test.ts`), Catalog/Enricher (`catalog.test.ts`), Billing (`billing.test.ts`), Onboarding/Admin (`onboardingAdmin.test.ts`), Delivery/Dispatch (`deliveryDispatch.test.ts`), Live Tracking (`liveTracking.test.ts`), Wholesale (`wholesale.test.ts`)
├── billing/                      # Integer money/GST property tests (`moneyEngine.test.ts`), GST/local/WP-11 receipt tests (`receipt.test.ts`) & B2B wholesale GST (`wholesaleMoney.test.ts`)
├── catalog/                      # 40+ Indian FMCG normalization & variant distinction tests (`normalizer.test.ts`)
├── db/                           # Schema lint + 13 migrations + TZ/constraint checks (`db.test.ts`), WP-2 seed invariants (`seed.test.ts`)
├── i18n/                         # EN/HI parity, placeholder consistency, formatters (`i18n.test.ts`)
└── smoke/                        # Isolated Playwright E2E + deterministic visual baselines (18 tests, 25 zero-mask snapshots)
```

---

## 2. Database & Security Architecture (WP-1 .. WP-6)

1. **PostgreSQL + Knex & Oracle Portability**:
   - Local PostgreSQL 18.3 runs `ookmart_dev` and `ookmart_test` under non-superuser role `ookmart_app` with pool size `<= 20`.
   - Migrations `001` through `009` exclusively use `columnHelpers.ts` and are checked by `tests/db/db.test.ts` (Oracle 23ai reserved words, `<= 30`-char identifiers, UTC timestamps, numeric/flag bounds).
   - `node-oracledb` Thin-mode config (`server/db/oracleConfig.ts`) and `scripts/verify-oracle.ts` remain ready and marked pending owner credentials (`ORACLE_*`).
2. **Auth, RBAC & Multi-Role Tokens (WP-3)**:
   - Short-lived JWT access tokens stay strictly in JS memory (`authClient.ts`), backed by rotating opaque `HttpOnly` refresh cookies (`Path=/api/auth`) on web and explicit headers/refresh storage on native builds.
   - Canonical roles: `customer`, `shopkeeper`, `driver`, `wholesaler`, `admin`. Multi-role accounts switch active perspective cleanly.
3. **Shop Discovery, Inventory, Tiers & Real-Time SSE (WP-5)**:
   - `/api/public/*` queries `shop_store`, `shop_inventory`, and `cat_item` while strictly excluding `wholesaler` / unverified records from retail customer discovery.
   - `sseHub` pushes real-time store `open`/`delivering` toggles and stock adjustments to subscribers, with a 30s polling fallback.
   - Per-shop tiers support configurable thresholds, manual shopkeeper overrides, and strictly advisory AI suggestions (`HeuristicSuggestionProvider`).
4. **Global Catalog Normalization, Matching & Enrichment (WP-6)**:
   - `catalogNormalizer.ts` canonicalizes Unicode, hinglish spelling variants (`dahi`/`curd`, `haldi`/`turmeric`, `ghee`/`desighee`), brands, pack quantities/units (`500ml` = `0.5l`, `1kg` = `1000g`), and EAN barcodes into `norm_key`.
   - `DbCatalogMatcher` matches by exact barcode first, exact `norm_key` second, and weighted token/Jaccard fuzzy candidates third, surfaced in `"Is this the product?"` confirm UI (`AddProductModal`).
   - New catalog items enqueue `cat_enrich_job` resolved asynchronously via `MockEnricher` or server-only `LiveGeminiEnricher` (`GEMINI_MODEL=gemini-2.5-flash`, `verify_state='ai_generated'`, `ground_html=null`, secrets scrubbed on error) followed by mandatory shopkeeper HSN/GST confirmation before activation.

---

## 3. Routing Architecture (`HashRouter` & `AuthGuard`)

`HashRouter` in `src/App.tsx` supports static builds, Capacitor native asset loading (`https://localhost` on Android, `capacitor://localhost` on iOS), and legacy hash redirects (`useAppEffects.ts`). Protected role routes wrap `<MainRoleRoutes />` in `<AuthGuard>` enforcing authenticated roles and redirecting unauthenticated sessions to `#/auth`.

| Prefix / Route | Screen | Guard |
| :--- | :--- | :--- |
| `/`, `/landing` | Welcome & Landing Portal ([LandingPage.tsx](../src/shared/LandingPage.tsx)) | Public |
| `/auth` | 3-Step Mobile OTP + Dev Quick Login ([AuthPage.tsx](../src/shared/AuthPage.tsx)) | Public |
| `/customer/*` | Discovery, Nearby Shops, Shop Detail, Smart Cart, Cart, Rewards, Lists, Orders, Profile | `<AuthGuard allowedRole="customer">` |
| `/shopkeeper/*` | Business Dashboard, Live Controls, Live Inventory, Tiers, Store Profile | `<AuthGuard allowedRole="shopkeeper">` |
| `/driver/*` | Dispatch, Live Leaflet Route Map, Earnings, Profile | `<AuthGuard allowedRole="driver">` |
| `/wholesaler/*` | B2B Wholesaler Dashboard & Account | `<AuthGuard allowedRole="wholesaler">` |
| `/admin/*` | Dedicated Admin Web Console (`admin/index.html`, excluded from `build:native`) | Admin JWT (`requireAdmin`) |
| `/shopkeeper/orders`, `/shopkeeper/orders/:billId`, `/shopkeeper/orders/history`, `/shopkeeper/create-bill`, `/shopkeeper/catalogue` | Split Shopkeeper POS, 5-state Order Queue, Bill History CSV, 3-step Wizard & Products/Services Catalogue | `<AuthGuard allowedRole="shopkeeper">` |
| `/customer/services` | Neighbourhood Services directory (20 EN+HI categories) & booking requests | `<AuthGuard allowedRole="customer">` |

### Direct banners

The banner service stores metadata and daily counters in the database and media in a private filesystem directory. Admin uploads stream to disk. Public media responses support ranges and immutable UUID URLs. The customer carousel reads the live banner endpoint and refreshes on SSE events, focus and polling.
