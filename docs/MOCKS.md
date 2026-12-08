# Mock Data & Work-Package `TODO` Inventory

Tracked across `src/`, `server/`, `scripts/`, and `docs/`, grouped by target work package.

## Completed in Phase A (`WP-2` .. `WP-6`)

### WP-2 / WP-5 (Shops, Coordinates, Status Toggles, Per-Shop Inventory & Tiers)
- [panipatSeedData.ts:61,70,236](../src/data/panipatSeedData.ts) — `// MOCK:` offline fallback coordinates, locality presets, and static items now apply **only** when PostgreSQL `/api/public/*` fails offline.
- [ShopCardsGrid.tsx], [CustomerShopDetailPage.tsx], [CustomerLoyaltyView.tsx], [ShopkeeperDashboardPage.tsx] — Live shop cards, open/delivering status, per-shop inventory stock, live SSE updates, and per-shop customer tiers + shopkeeper overrides are wired to PostgreSQL (`/api/public/*`, `/api/shop/*`, `/api/me/tiers`, `/api/events/stream`). Sample top KPI cards on [ShopkeeperDashboardPage.tsx:14,22](../src/roles/shopkeeper/pages/ShopkeeperDashboardPage.tsx) and [ShopkeeperProfilePage.tsx:10](../src/roles/shopkeeper/pages/ShopkeeperProfilePage.tsx#L10) remain until **WP-7b** invoice aggregates.
- [media.ts:4](../src/shared/media.ts#L4) — `// MOCK: replaced in WP-5` (still uses curated Unsplash category fallback thumbnails until merchant photo upload lands).

### WP-3 (Auth, Multi-Role RBAC, Role Codes & QR Token Endpoint)
- Replaced across `AppContext`, `AuthGuard`, `AuthPage`, and `authClient.ts` (`POST /api/auth/otp/request`, `otp/verify`, `refresh`, `logout`, `POST /api/dev/login`, `GET /api/me`, `GET/POST /api/me/qr-token`).

### WP-6 (Global Catalog, Barcode/Match-Confirm & Server Gemini)
- Replaced in `ProductQualityModal.tsx` (now queries `GET /api/public/catalog/:catItemId` + `/api/public/catalog/lookup` and surfaces `AI-Generated (Unverified)` / `Shopkeeper-Confirmed HSN / Tax` / `Admin Verified Official Data` provenance + `Report inaccuracy`) and `AddProductModal.tsx` (match-then-confirm -> async `MockEnricher`/`LiveGeminiEnricher` -> HSN/GST confirm).
- [customerMockData.ts:137](../src/data/customerMockData.ts#L137) — `// MOCK: replaced in WP-6 (GlobalCatalog server database)` retained strictly as offline fallback when API is unreachable.

---

## Remaining Work Packages (`WP-7` .. `WP-10`)

### WP-7a / WP-7b / WP-7c / WP-7d (Billing Engine, Shopkeeper POS, Customer Cart, Payments & Immutable Bills)
- [gstCalculator.ts:1](../scripts/seed/gstCalculator.ts#L1) — `// TODO(WP-7a): Replace SeedCalculator with production server/services/gstCalculator.ts once WP-7a lands.`
- [MultiShopCart.tsx:70](../src/roles/customer/pages/MultiShopCart.tsx#L70) — `// MOCK: replaced in WP-7a (server-side delivery fee, loyalty discount, and back-calculated GST)`
- [ShopkeeperDashboardPage.tsx:14,22](../src/roles/shopkeeper/pages/ShopkeeperDashboardPage.tsx) — `// MOCK: replaced in WP-7b` (top invoice KPI figures / order counters)
- [CustomerQrModal.tsx:44](../src/roles/customer/components/CustomerQrModal.tsx#L44) — `// MOCK: replaced in WP-7b (shopkeeper POS scanner creates server bill)`
- [customerStore.ts:188](../src/data/customerStore.ts#L188) — `// MOCK: replaced in WP-7b (server-signed CustomerQRToken)` (guest fallback only; signed-in users fetch `/api/me/qr-token`)
- [customerStore.ts:89](../src/data/customerStore.ts#L89) — `// TODO(WP-7c): Stopgap adapter for MultiShopCart until WP-7c replaces localStorage checkout with server cart/bill API.`
- [MultiShopCart.tsx:35](../src/roles/customer/pages/MultiShopCart.tsx#L35) — `// MOCK: replaced in WP-7c (real multi-shop grouping & server cart validation)`
- [customerMockData.ts:78](../src/data/customerMockData.ts#L78) — `// MOCK: replaced in WP-7c (server-side customer orders)`
- [OrderHistoryView.tsx:10](../src/roles/customer/pages/OrderHistoryView.tsx#L10) — `// MOCK: replaced in WP-7c/WP-8c (server bill & delivery states)`
- [customerMockData.ts:26](../src/data/customerMockData.ts#L26) — `// MOCK: replaced in WP-7d (server-issued immutable paid bills synced to offline cache)`

### WP-8a / WP-8b / WP-8c (Driver Onboarding, Dispatch & Live Tracking)
- [AppContext.tsx:61](../src/app/AppContext.tsx#L61) — `// MOCK: replaced in WP-8a/8b (driver runtime state)`
- [DriverWalletAndDocs.tsx:18](../src/roles/driver/components/DriverWalletAndDocs.tsx#L18) — `// MOCK: replaced in WP-8a / WP-8c (verified KYC docs, wallet & shift prefs from server)`
- [DriverProfilePage.tsx:16](../src/roles/driver/pages/DriverProfilePage.tsx#L16) — `// MOCK: replaced in WP-8 (driver vehicle profile loaded from server)`
- [mockDeliveries.ts:22](../src/roles/driver/data/mockDeliveries.ts#L22) — `// MOCK: replaced in WP-8b (live delivery jobs assigned via dispatch API)`
- [DriverDispatchPage.tsx:21](../src/roles/driver/pages/DriverDispatchPage.tsx#L21) — `// MOCK: replaced in WP-8b (live dispatch drops, earnings & assigned orders from server)`
- [mockEarnings.ts:25](../src/roles/driver/data/mockEarnings.ts#L25) — `// MOCK: replaced in WP-8c (daywise earnings ledger from server)`
- [DriverEarningsPage.tsx:31](../src/roles/driver/pages/DriverEarningsPage.tsx#L31) — `// MOCK: replaced in WP-8c (today & monthly payout totals from server)`

### WP-9 (Wholesalers & B2B Restocking)
- [WholesalerDashboardPage.tsx:9,17](../src/roles/wholesaler/pages/WholesalerDashboardPage.tsx) — `// MOCK: replaced in WP-9 (B2B wholesale metrics and restock requests from backend)`
- [WholesalerProfilePage.tsx:7](../src/roles/wholesaler/pages/WholesalerProfilePage.tsx#L7) — `// MOCK: replaced in WP-9 (wholesale merchant profile stats & GSTIN loaded from server)`

### WP-10 (Smart Cart AI & Demand Forecasting)
- [CustomerDiscoverPage.tsx:54](../src/roles/customer/pages/CustomerDiscoverPage.tsx#L54) — `{/* MOCK: replaced in WP-10 (real pantry depletion alert from forecasting API) */}`
- [SmartAiBasket.tsx:38](../src/roles/customer/pages/SmartAiBasket.tsx#L38) — `// MOCK: replaced in WP-10 (server-side city Smart Cart optimizer)`
- [HouseholdPlannerView.tsx:14](../src/roles/customer/pages/HouseholdPlannerView.tsx#L14) — `// MOCK: replaced in WP-10 (server-side monthly budget & forecasts)`
- [customerMockData.ts:205,234,282](../src/data/customerMockData.ts) — `// MOCK: replaced in WP-10` (household lists, pantry depletion forecasting, customer preferences)
