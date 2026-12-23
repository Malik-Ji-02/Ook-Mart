# WP-0 .. WP-6 Stopgaps

Temporary stopgap code and prototype shortcuts preserved during incremental extraction. Each remaining item must be removed in its designated work package.

| Location | Symbol / Pattern | Description / Reason | Removed & Replaced In |
| :--- | :--- | :--- | :--- |
| [server/db.ts](../server/db.ts), [server/index.ts](../server/index.ts) | Legacy SQLite `/api/orders` routes | Kept isolated behind dev-only `LEGACY_API_ENABLED` flag (returns `404` in production); unused by any frontend route after `WP-7c`/`WP-7d`. Scheduled for optional removal once baseline parity archive is retired. | **Post-v1 / Optional cleanup** |
| [panipatSeedData.ts](../src/data/panipatSeedData.ts), [media.ts](../src/shared/media.ts), [index.html](../index.html), [DriverRoutePage.tsx](../src/roles/driver/pages/DriverRoutePage.tsx), [ShopMap.tsx](../src/shared/ShopMap.tsx) | Third-party runtime hosts (`images.unsplash.com`, `fonts.googleapis.com`, `a/b/c/d.basemaps.cartocdn.com`, `www.openstreetmap.org`) | Prototype loads external stock photos, fonts, CARTO Voyager tiles, and OSM embed iframes at runtime. | **WP-7..WP-8 / Pre-Launch** (self-hosted media/fonts + verified/contracted map tiles; see `LAUNCH_CHECKLIST.md` §9). |

## Resolved Stopgaps

| Pattern | Resolved In | Summary |
| :--- | :--- | :--- |
| Display role strings (`"Customer"`, `"Shopkeeper"`, `"Delivery Guy"`, `"Wholesale Shopkeeper"`) used as state/route keys | **WP-3** | Replaced across `AppContext`, `AuthGuard`, `routes.ts`, headers, nav, profiles, modals, and `AuthPage` with canonical RBAC role codes (`customer`, `shopkeeper`, `driver`, `wholesaler`, `admin`). |
| Unauthenticated client `localStorage` customer QR token | **WP-3** | Replaced for authenticated customers with `/api/me/qr-token` and `/api/me/qr-token/rotate` backed by `cust_qr_token` (lazy issuance & rotation). |
| `Product.shop_id?: number \| string` stopgap (`panipatSeedData.ts`, `MultiShopCart.tsx`) | **WP-5** | Replaced with typed `shopId?: string` mapped to PostgreSQL `shop_store.id`. |
| Panipat hardcoded GPS clamp & `shop_id: 1` in `AddProductModal.tsx` | **WP-5** | Replaced with `/api/public/config` service area & authenticated `requireShopOwner` shop resolution. |
| Legacy SQLite `/api/shops` and `/api/products` reads | **WP-5** | Replaced cleanly with PostgreSQL `publicShops` (`/api/public/shops`, `/api/public/shops/:id`, `/api/public/search`). |
| Legacy SQLite `/api/quality` & `/api/shopkeeper/add-product` (`server/qualityEnrichment.js`) | **WP-6** | Replaced with PostgreSQL `cat_item` + `cat_enrich_job` + `/api/catalog/*` (normalized matcher, `Mock`/`LiveGemini` enricher, HSN/GST confirm, provenance + report inaccuracy). |
| External `api.qrserver.com` QR generation (`CustomerQrModal.tsx`) | **WP-7b** | Replaced completely with local offline `<LocalQrCode />` SVG generator (`qrcode` npm package) and added `<QrScannerModal />` (`@capacitor-mlkit/barcode-scanning@^8` + web `getUserMedia`/`jsqr` + manual fallback). |
| `customerStore.createOrder`, `DEFAULT_ORDERS` & `AppModals.tsx` `saveOrderToDatabase` (`MultiShopCart`, `OrderHistoryView`, `AppModals`) | **WP-7c** | Replaced localStorage/SQLite order adapters cleanly with server-backed `/api/bills/preview`, `/api/me/bills`, `/api/me/addresses`, and live SSE updates. |
| `DEFAULT_BILLS` & mock `customerStore.getBills` / `saveBill` (`DigitalBillsView`) | **WP-7d** | Replaced mock bills with server-synced `paid`/`closed` bills, read-only 50-bill offline cache (`ook_offline_bills_cache_v1` cleared on logout), immutable `local`/`gst` `PaymentSuccessReceiptModal`, and `ShopkeeperSalesLedger`. |
