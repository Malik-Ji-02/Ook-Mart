# WP-0 / WP-0b Stopgaps

Temporary stopgap code and prototype shortcuts preserved during `WP-0` / `WP-0b` to keep compilation and existing baseline behavior intact without blocking extraction. Each item must be removed in its designated work package.

| Location | Symbol / Pattern | Description / Reason | Removed & Replaced In |
| :--- | :--- | :--- | :--- |
| [customerStore.ts](../src/data/customerStore.ts#L89) | `customerStore.createOrder(...)` | Minimal adapter added in `WP-0` delegating to `saveOrder` so `MultiShopCart.tsx` compiles cleanly. | **WP-7c** (Customer cart flow submits carts/bills directly to the server API instead of `localStorage`). |
| [panipatSeedData.ts](../src/data/panipatSeedData.ts#L3-L4) | `Product.shop_id?: number \| string` | Optional field added in `WP-0` (re-exported via [shopDatabase.ts](../src/data/shopDatabase.ts)) so `MultiShopCart.tsx` compiles cleanly. | **WP-5** (Separates per-shop `ShopInventory` from `GlobalCatalog`). |
| [useGpsLocation.ts](../src/app/useGpsLocation.ts#L15-L173) | Panipat fallback / clamp (`defaultPanipatLocation`, `'Model Town, Panipat'`, `'Panipat'` fallback) | Defaults coordinates and city label fallback to Panipat, Haryana. | **WP-5** (Replace with configurable service area / shop coverage lookup from server). |
| [CustomerQrModal.tsx](../src/roles/customer/components/CustomerQrModal.tsx#L91), [customerStore.ts](../src/data/customerStore.ts#L188) | External `api.qrserver.com` image URL + fallback guest token | Renders customer QR image via `https://api.qrserver.com/v1/create-qr-code/` (server `/api/me/qr-token` wired in `WP-3`). | **WP-7b** (in-app local SVG QR rendering + Shopkeeper POS scanner). |
| [AddProductModal.tsx](../src/roles/shopkeeper/components/AddProductModal.tsx#L37) | Hardcoded `shop_id: 1` | Submits new product against shop `1` regardless of authenticated shopkeeper. | **WP-5** (Scoped to authenticated shopkeeper's verified `shop_store.id`). |
| [server/db.ts](../server/db.ts), [server/index.ts](../server/index.ts) | Legacy SQLite `db.ts` & `/api/{shops,products,orders,quality,shopkeeper/add-product}` routes | Kept running additively during `WP-1`..`WP-3` (`LEGACY_API_ENABLED`) so existing baseline UI & API endpoints stay unbroken. | **WP-5** (shops/inventory), **WP-6** (global catalog/Gemini), **WP-7b/7c/7d** (orders/bills/payments). |
| [panipatSeedData.ts](../src/data/panipatSeedData.ts), [media.ts](../src/shared/media.ts), [index.html](../index.html), [DriverRoutePage.tsx](../src/roles/driver/pages/DriverRoutePage.tsx), [ShopMap.tsx](../src/shared/ShopMap.tsx) | Third-party runtime hosts (`images.unsplash.com`, `fonts.googleapis.com`, `a/b/c/d.basemaps.cartocdn.com`, `www.openstreetmap.org`) | Prototype loads external stock photos, fonts, CARTO Voyager tiles, and OSM embed iframes at runtime. | **WP-5 / WP-6** (self-hosted/catalog media) & **WP-8 / Pre-Launch** (verify commercial terms & attribution or switch to bundled fonts / contracted tile provider; see `LAUNCH_CHECKLIST.md` §9). |

## Resolved Stopgaps

| Pattern | Resolved In | Summary |
| :--- | :--- | :--- |
| Display role strings (`"Customer"`, `"Shopkeeper"`, `"Delivery Guy"`, `"Wholesale Shopkeeper"`) used as state/route keys | **WP-3** | Replaced across `AppContext`, `AuthGuard`, `routes.ts`, headers, nav, profiles, modals, and `AuthPage` with canonical RBAC role codes (`customer`, `shopkeeper`, `driver`, `wholesaler`, `admin`). |
| Unauthenticated client `localStorage` customer QR token | **WP-3** | Replaced for authenticated customers with `/api/me/qr-token` and `/api/me/qr-token/rotate` backed by `cust_qr_token` (lazy issuance & rotation). |
