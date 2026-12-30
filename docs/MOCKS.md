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

## Completed in Phase B (`WP-7a` .. `WP-7d`)

### WP-7a / WP-7b / WP-7c / WP-7d (Billing Engine, Shopkeeper POS, Customer Cart, Payments & Immutable Bills)
- `server/services/billing/moneyEngine.ts` + `billService.ts` + `billPaymentService.ts` replaced client delivery/tax math and `gstCalculator` runtime assumptions cleanly.
- [ShopkeeperDashboardPage.tsx](../src/roles/shopkeeper/pages/ShopkeeperDashboardPage.tsx) — Live PostgreSQL KPIs (`todayPaidSales`, pending carts, low-stock count), POS Walk-In Builder (`ShopkeeperPosPanel`), Incoming Queue (`ShopkeeperCartQueue`), UPI VPA Settings (`ShopkeeperUpiSettings`), `ShopkeeperPaymentModal`, and read-only `ShopkeeperSalesLedger`.
- [CustomerQrModal.tsx](../src/roles/customer/components/CustomerQrModal.tsx) — Uses offline `<LocalQrCode />` SVG rendering of server `/api/me/qr-token` (`customerStore.getQrToken()` kept strictly as non-logged guest fallback).
- `customerStore.createOrder` & `DEFAULT_ORDERS` removed completely in **WP-7c**; `MultiShopCart.tsx` + `AddressPickerSection.tsx` + `OrderHistoryView.tsx` now run end-to-end against PostgreSQL (`/api/bills/preview`, `/api/me/addresses`, `/api/me/bills`) and live SSE events.
- `DEFAULT_BILLS` / mock `saveBill` removed cleanly in **WP-7d**; `DigitalBillsView.tsx` syncs `paid`/`closed` server bills into `customerStore` read-only 50-bill offline cache (`ook_offline_bills_cache_v1`, purged on logout), and `PaymentSuccessReceiptModal.tsx` renders immutable `local` vs `gst` receipts.

---

## Remaining Work Packages (`WP-10`)

### WP-8a / WP-8b (Driver Onboarding, Dispatch & Delivery Ledger — Completed in WP-8a/WP-8b)
- Replaced driver profile/docs & Aadhaar mock strings in [DriverWalletAndDocs.tsx](../src/roles/driver/components/DriverWalletAndDocs.tsx), [DriverProfilePage.tsx](../src/roles/driver/pages/DriverProfilePage.tsx), [DriverDispatchPage.tsx](../src/roles/driver/pages/DriverDispatchPage.tsx), and [DriverEarningsPage.tsx](../src/roles/driver/pages/DriverEarningsPage.tsx) with live `/api/driver/dispatch`, `/api/driver/status`, and `driver_ledger` endpoints (`mockEarnings.ts` is no longer imported by `DriverEarningsPage`).

### WP-8c (Driver Foreground GPS & Customer Live Tracking Map)
- [mockDeliveries.ts:22](../src/roles/driver/data/mockDeliveries.ts#L22) — retained only for `DriverRoutePage` Leaflet sample path until **WP-8c** / **WP-10** live map integration.

### WP-9 (Wholesalers & B2B Restocking — Completed in WP-9)
- Replaced mock metrics, B2B restock tables, and static profiles in [WholesalerDashboardPage.tsx](../src/roles/wholesaler/pages/WholesalerDashboardPage.tsx) and [WholesalerProfilePage.tsx](../src/roles/wholesaler/pages/WholesalerProfilePage.tsx) with live `/api/wholesale/me/*`, `ws_order`, and `shop_inventory` queries, and wired `ShopkeeperWholesalePanel.tsx` for approved retail shops.

### WP-10 (Smart Cart AI, Demand Forecasting & Multi-Role Maps — Completed in WP-10)
- Replaced [CustomerDiscoverPage.tsx](../src/roles/customer/pages/CustomerDiscoverPage.tsx), [SmartAiBasket.tsx](../src/roles/customer/pages/SmartAiBasket.tsx), and [HouseholdPlannerView.tsx](../src/roles/customer/pages/HouseholdPlannerView.tsx) with live `/api/smart-cart/*`, `/api/me/pantry-forecast`, `/api/me/lists*`, and `<RoleMapView />`.
- Added [ShopkeeperRestockPanel.tsx](../src/roles/shopkeeper/components/ShopkeeperRestockPanel.tsx) (`28d` velocity + `1-tap` wholesale prefill) and `<RoleMapView />` across all 5 roles.
- [customerMockData.ts:205,234,282](../src/data/customerMockData.ts) — `// MOCK: replaced in WP-10` static arrays remain unreferenced by Smart Cart / Household Planner (pending final dead-code cleanup in **WP-12**).

### Banners

No advertising banners are seeded. The carousel reads the live API; the existing welcome hero is the fallback when no banners are live or the request fails.
