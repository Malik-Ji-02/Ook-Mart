# Ook Mart — Architecture & Product Decisions Log

> Records design, security, localization, API, and schema decisions made across Phase A (`WP-3`–`WP-6`) and beyond: what was decided, alternatives considered, and why.

---

## WP-3: Auth, Roles & RBAC

### D-3.1 Customer Onboarding Re-Check (`docs/PLAN.md` §D.1)
- **Decision**: Keep customer sign-up minimal: 10-digit Indian mobile number (`+91`) + 6-digit OTP (`POST /api/auth/otp/request` → `POST /api/auth/otp/verify`), followed by prompting for **Full Name** only when a brand-new customer completes OTP verification (or inline in sign-up once OTP succeeds). Email and delivery address remain progressive/optional post-login.
- **Alternatives considered**: Requiring Full Name + Email + Pincode upfront before OTP; password-based registration.
- **Why**: Comparable Indian hyperlocal/food platforms (Blinkit, Swiggy, Zomato, Dukaan) all optimize first-session customer signup around `+91` mobile + OTP verification and defer optional email/delivery address until first order or profile edit. Passwordless phone OTP matches §D.1 and reduces drop-off.
- **Sources**: Comparable platform patterns verified via web search across [Blinkit](https://blinkit.com/), [Swiggy](https://partner.swiggy.com/), [Zomato](https://www.zomato.com/), and [Dukaan](https://mydukaan.io/).

### D-3.2 Access & Refresh Token Storage on Web vs Capacitor Native
- **Decision**:
  - **Access token (JWT, short TTL 15 min)**: Held **only in React memory** on both web and Capacitor native apps (never stored in `localStorage`, never passed in query strings or logged).
  - **Refresh token (opaque 256-bit random token, 30-day TTL, rotating w/ reuse-family revocation)**:
    - **Web**: Delivered and read exclusively via an **`HttpOnly`, `SameSite=Lax`, `Path=/api/auth` (`Secure` in HTTPS/prod)** cookie (`ook_refresh`), never readable by client JavaScript.
    - **Capacitor Native (`https://localhost` / `capacitor://localhost`)**: Returned in `/api/auth/otp/verify` and `/api/auth/refresh` response JSON for native clients identifying via `X-Ook-Client: native` (or stored client-side ONLY on `Capacitor.isNativePlatform()`) using Capacitor's native Preferences/Keychain bridge while sending `Authorization: Bearer` / body token on refresh; web browsers never persist the refresh token in `localStorage` or `sessionStorage`.
- **Alternatives considered**:
  1. Storing both access + refresh JWTs in `localStorage` on web (rejected: vulnerable to token exfiltration via any XSS vector).
  2. Relying solely on `HttpOnly` cookies on Capacitor native iOS/Android WebViews (rejected: `capacitor://localhost` and Android custom-scheme `https://localhost` WebViews frequently drop or mis-scope cross-origin `SameSite` cookies against remote HTTPS API hosts).
- **Why**: Keeps web immune to XSS refresh-token theft via `HttpOnly` cookies while ensuring Capacitor 8 Android/iOS native builds work reliably across `https://localhost` and `capacitor://localhost`. Pre-release action: verify `HttpOnly` cookie refresh inside Capacitor iOS/Android WebViews, with native secure device storage sending the refresh token in the request body on native only (deferred implementation tracked in `docs/LAUNCH_CHECKLIST.md`).

### D-3.3 Canonical Role Codes Across UI & Server
- **Decision**: Replace all legacy display-string role keys (`"Customer"`, `"Shopkeeper"`, `"Delivery Guy"`, `"Wholesale Shopkeeper"`, `"delivery guy"`, `"wholesale shopkeeper"`) in client state, routes, modals, and persistence with canonical DB codes (`customer`, `shopkeeper`, `driver`, `wholesaler`, `admin`), mapping URLs cleanly (`/customer/*`, `/shopkeeper/*`, `/driver/*`, `/wholesaler/*`, `/admin/*`) and mapping display labels via `WP-4` i18n keys.
- **Why**: Eliminates brittle string translation bugs and ensures 1-to-1 parity with `user_role_link.role_code` and server RBAC middleware (`requireRole`).

### D-3.4 In-Memory `IRateLimiter` & Configurable Env Limits
- **Decision**: Define an async `IRateLimiter` interface in `server/services/rateLimiter.ts` backed by a sliding/fixed window in-memory store for single-instance v1, with limits configurable via env (`OTP_COOLDOWN_SEC`, `OTP_DAILY_MAX`, `OTP_IP_DAILY_MAX`, `OTP_VERIFY_MAX_ATTEMPTS`, `GLOBAL_RATE_LIMIT_MAX`, `JSON_BODY_LIMIT`).
- **Alternatives considered**: Introducing Redis right now (rejected: adds unprovisioned infra blocker locally) or hardcoding magic numbers (rejected: prevents fast automated tests).
- **Why**: Clean seam for future Redis/PostgreSQL store in multi-instance production while keeping zero external runtime dependencies now.

### D-3.5 Legacy SQLite Routes Gate (`LEGACY_API_ENABLED`)
- **Decision**: Keep legacy `/api/{shops,products,orders,quality,shopkeeper/add-product}` SQLite routes disabled (`404`) whenever `NODE_ENV === 'production'` unless `LEGACY_API_ENABLED === 'true'` is explicitly set; default enabled (`true`) in `development`/`test` while `WP-5`–`WP-7` migrate screens sequentially.
- **Why**: Prevents legacy unauthenticated SQLite routes from ever being exposed accidentally in production.


## WP-4: Localization (`en` & `hi`) Decisions

### D-4.1: Custom Lightweight Typed `I18nProvider` vs `i18next`
- **Decision**: Implement a lightweight typed React `I18nProvider` (`src/i18n/I18nContext.tsx`, `en.json`, `hi.json`, `format.ts`) instead of adding `i18next`.
- **Alternatives considered**: `react-i18next` + `i18next-browser-languagedetector`.
- **Why**: Zero external dependency overhead in mobile bundle, TypeScript compile-time safety on `TranslationKey = keyof typeof en`, explicit English fallback for any missing key, persisted `localStorage` override (`ook_locale`) with `navigator.language` Hindi detection (`hi` / `hi-*`), and `Intl` INR + `Asia/Kolkata` formatters.

### D-4.2: Language Switcher Placement Without Breaking Baseline Layouts
- **Decision**: Expose the EN/हिन्दी toggle in `LandingPage` top nav, `AuthPage` top bar, `CustomerProfileView` Preferences tab, and `ShopkeeperProfilePage` menu (`App Language / ऐप की भाषा`). Save any baseline diffs in `docs/screens/wp-4/`.
- **Alternatives considered**: Putting a switch button in every role header (`MobileHeader`), which crowds the `430px` top icon row across all 20+ screenshots.
- **Why**: Keeps the `MobileHeader` action row clean while giving both unauthenticated (Landing/Auth) and authenticated Customer/Shopkeeper users immediate access.


## WP-5: Shops, Status, Inventory & Tiers Decisions

### D-5.1: Scoped SSE Delivery Without JWT in URL Query Params
- **Decision**: Stream `GET /api/events/stream` over `fetch` (`ReadableStream`) using the standard `Authorization: Bearer <token>` header (`src/app/sseClient.ts`), with an automatic 30s polling fallback when disconnected or browsing as guest.
- **Alternatives considered**: Browser `EventSource` with `?token=<jwt>`.
- **Why**: Avoids leaking short-lived JWTs in browser history, proxy logs, and server access logs while retaining real `requireAuth` enforcement and exact `tier.updated` / `shop.status` / `inventory.updated` scoping.

### D-5.2: Deterministic `HeuristicSuggestionProvider` Behind `ISuggestionProvider`
- **Decision**: Implement `HeuristicSuggestionProvider` (near-threshold customer spend detection + Gold discount bps check) behind `ISuggestionProvider`, returning `advisoryOnly: true` suggestions without modifying DB state.
- **Alternatives considered**: Sending customer PII/spend tables to an external LLM.
- **Why**: Keeps customer spend private inside the server, runs deterministically with zero API cost, and enforces the human-in-the-loop confirm rule (`PUT /api/shop/customers/:id/tier`).

### D-5.3: Client Basket Deduplication of Multi-Shop Catalog Search Until WP-7c
- **Decision**: Keep `/api/public/search` returning distinct `(shopId, invItemId)` rows for shop-level discovery while `fetchProductsFromApi()` deduplicates by `catItemId` (lowest price) for the shared Home product strip until WP-7c migrates `cart` to `(shopId, invItemId)`.
- **Why**: Prevents duplicate React keys or double-counting name-keyed `cart[p.name]` items during WP-5/WP-6 while keeping API contracts per-shop ready.


## WP-6: Global Catalog, Matching & Gemini Enrichment Decisions

### D-6.1: `GEMINI_MODEL=gemini-2.5-flash` & Structured Outputs With `ENRICH_GROUNDING=false`
- **Decision**: Default `GEMINI_MODEL=gemini-2.5-flash` (`ai.google.dev` Structured Outputs docs, Dec 2026 verified) with `responseMimeType: 'application/json'` and strict `responseSchema`, `ENRICH_GROUNDING=false` by default, and `global_catalog.ground_html` always `NULL`. Pass `GEMINI_API_KEY` solely via `x-goog-api-key` header (never URL query params) and run all errors through `redactSecret(...)`.
- **Alternatives considered**: Passing API key via `?key=` URL query parameter or enabling unreviewed web grounding HTML snippets.
- **Why**: Sending the key in `x-goog-api-key` prevents accidental leakage in network error messages/URLs, and keeping `ENRICH_GROUNDING=false` + `ground_html=NULL` avoids caching or rendering unverified external web HTML.

### D-6.2: Never Auto-Link Fuzzy Catalog Candidates
- **Decision**: Barcode (`barcode_ean`) and normalized exact signatures (`norm_brand`, `norm_name`, `norm_qty`, `norm_unit`) return `autoLink: true`, whereas fuzzy matches return `autoLink: false` and top-5 similarity candidates for explicit shopkeeper confirmation ("Is this the product?").
- **Why**: Automatically linking a wrong variant (e.g. `500 ml` vs `1 L` or toned vs full-cream milk) would corrupt HSN codes, GST slabs, and pricing across stores.


## WP-7a: Billing Engine, Money Rounding, Invoices & Payments Decisions

### D-7a.1: Rounding, Largest-Remainder Discount Allocation & Deterministic Odd-Paisa CGST/SGST Split
- **Decision**:
  1. **Rounding policy**: Tax back-calculation uses integer **half-up rounding** (`tax = floor((netIncl * gstBps + floor((10000 + gstBps) / 2)) / (10000 + gstBps))`).
  2. **Discount precedence**: First compute customer tier discount (`roundHalfUp(subtotalPaise * tierDiscBps / 10000)`), then apply optional shopkeeper manual discount (fixed rupee amount or percentage of post-tier subtotal `subtotalPaise - tierDiscPaise`), capped so total discount `<= subtotalPaise` (bill never negative).
  3. **Per-line pre-tax allocation**: Allocate total discount across lines proportionally to line gross (`unitSellPaise * qty`) using **largest-remainder** (Hamilton method, deterministic line-index tie-breaker) so `sum(lineDiscPaise) === discPaise + tierDiscPaise` to the exact paisa.
  4. **CGST / SGST odd-paisa split**: For intra-state `gst` lines (`posStateCode === shopStateCode`), `cgstPaise = Math.floor(taxPaise / 2)` and `sgstPaise = taxPaise - cgstPaise` (any odd 1 paisa deterministically allocates to SGST so `cgstPaise + sgstPaise === taxPaise` strictly).
- **Alternatives considered**: Banker's half-to-even rounding; assigning odd paisa to CGST; rounding discounts per line independently without remainder allocation.
- **Why**: Keeps exact integer algebra across `bill_line` sums and `bill_doc` totals (`taxable + cgst + sgst + igst === subtotal - discTotal`) and matches `SeedCalculator` (`WP-2`).

### D-7a.2: NPCI UPI Linking & QR Payload Specification
- **Decision**: Construct UPI QR/deep-link payloads strictly using NPCI Unified Payments Interface (UPI) Deep Linking and QR Code Specifications:
  `upi://pay?pa=<url-encoded VPA>&pn=<url-encoded merchant name>&am=<INR with exact 2 decimals>&cu=INR&tn=<alphanumeric note <=50 chars>&tr=<alphanumeric txn ref>`
- **Sources**: Official NPCI UPI Linking & QR Spec (`npci.org.in`, verified Dec 2026 via web search).
- **Why**: Ensures every Indian PSP app (GPay, PhonePe, Paytm, BHIM) parses exact locked INR amount, payee VPA, and unique tracking reference cleanly.

### D-7a.3: Delivery Taxability & V1 Same-State Delivery Restriction (`CA review required`)
- **Decision**: Restrict v1 customer delivery orders to the shop's own `state_code` (cross-state B2C retail delivery blocked in v1), add configurable per-shop `deliv_gst_bps` defaulting to `0` (`0%`), and mark both **delivery-fee GST rate/sac rules** and **inter-state B2C delivery rules** `CA review required` in `docs/PLAN.md`.
- **Why**: Delivery fee taxability in hyperlocal commerce depends on composite-supply vs standalone SAC rules under GST law; defaulting to `0` while keeping the column configurable prevents false tax claims without blocking future CA-approved updates.


## WP-7b: Shopkeeper POS, Local QR & Barcode Scanner Decisions

### D-7b.1: Capacitor 8 Scanner Plugin & Offline Local QR Libraries
- **Decision**:
  1. **QR Code Generation**: Use local `qrcode` npm package (`LocalQrCode.tsx` SVG renderer) for all customer QR passes (`CustomerQrModal`) and shop payment QRs, completely eliminating `https://api.qrserver.com`.
  2. **Camera Scanning**: Pair `@capacitor-mlkit/barcode-scanning@^8` (Capawesome ML Kit plugin compatible with installed `@capacitor/core ^8.6.0`) on Capacitor native builds with Web `getUserMedia` + `BarcodeDetector` / `jsqr` canvas decoder on web, plus an always-available manual input fallback (QR token, 10-digit mobile, or barcode EAN).
- **Alternatives considered**:
  - `@capacitor/barcode-scanner` (`3.x` supports Capacitor 8, while `4.x+` requires Capacitor 9 -> `@capacitor-mlkit/barcode-scanning@8` provides cleaner maintained Cap 8 bindings).
  - Keeping external `api.qrserver.com` (rejected: leaks tokens to third-party host and fails offline).
- **Sources**: `@capacitor-mlkit/barcode-scanning` npmjs & `@capacitor/barcode-scanner` Capacitor 8 compatibility docs (`capacitorjs.com`, verified Dec 2026 via web search).
- **Untested Notice**: Web camera/mocked scanner and manual fallback are covered by automated UI tests; **native Android/iOS camera scanning is untested on physical device hardware**.


## WP-7c & WP-7d: Customer Cart, Payments, Receipts & Offline Cache Decisions

### D-7c.1: Proactive Client Cart Blockers Mirroring `moneyEngine` Without Failing `400` Calls
- **Decision**: Expose `hsnConf` on public retail catalog DTOs (`server/services/shopService.ts`), block closed shops (`CustomerShopDetailPage`), and validate closed-shop, paused-delivery, minimum-delivery threshold, stock limits, and unverified GST-HSN status client-side in `MultiShopCart` *before* dispatching `POST /api/bills/preview` or `/api/me/bills`, while enforcing all checks authoritatively inside `moneyEngine.ts` and `BillService`.
- **Why**: Keeps zero client-calculated totals/taxes while preventing doomed HTTP `400`/`409` console noise during normal basket edits.

### D-7d.1: Read-Only 50-Bill Offline Cache Purged on Logout & Reserved Empty WP-11 Ad Slot
- **Decision**: Cache only the latest 50 immutable `paid`/`closed` server `BillDocDto` records in `localStorage` (`ook_offline_bills_cache_v1`) strictly for offline read-only invoice display (`DigitalBillsView`), clear that cache (alongside legacy bill/order storage keys) inside `AppContext.logout()`, and place an empty `<section data-ad-slot-placeholder="wp-11">` `>=24px` below the customer receipt actions (zero ads rendered before WP-11).
- **Why**: Ensures offline invoice access without ever letting cached local data mutate billing calculations or leak across user sessions, and reserves clean WP-11 spacing on Payment-Success receipts without premature ad SDK integration.


## WP-8a: Onboarding, Document Storage & Admin Decisions

### D-8a.1: Re-Verified Onboarding Field Lists & Official Portal URLs (No Aadhaar in v1)
- **Decision**: Audited `docs/PLAN.md` Section D against current official Indian platform portals (`https://seller.blinkit.com/`, `https://partner.swiggy.com/`, `https://www.zomato.com/partner-with-us`, `https://porter.in/driver-partner`, `https://www.rapido.bike/`, `https://www.uber.com/in/en/drive/`, `https://udaan.com/`, `https://seller.indiamart.com/`, `https://foscos.fssai.gov.in/`, `https://www.gst.gov.in/`). Tightened data minimization:
  - **Drivers**: Driving Licence (`dl`), Vehicle RC (`rc`), Vehicle Insurance (`insurance`), live selfie (`selfie`), optional PUC (`puc`), and masked PAN + Bank IFSC/Account or UPI VPA. **Zero Aadhaar numbers or Aadhaar card images are collected or stored in v1.**
  - **Retail Shops**: Owner Name, Store Name & Category, Address + GPS coordinates, `bill_cat` (set at admin verification: `'gst'` only with valid GSTIN + derived `state_code`), optional/verified 14-digit FSSAI w/ expiry, masked PAN, Bank IFSC + masked account / cancelled cheque proof.
  - **Wholesalers**: Business Entity Name, Warehouse Address + GPS, mandatory GSTIN (B2B ITC invoices), Business PAN (masked), FSSAI (food/FMCG), Bank IFSC + masked account proof.
- **Why**: Follows official Indian aggregator checklists while minimizing legally sensitive identity data and completely eliminating Aadhaar storage risk in v1.

### D-8a.2: `IFileStorage` (`LocalPrivateStorage`), Magic-Byte Validation & EXIF Gap
- **Decision**: Implemented `IFileStorage` backed by `LocalPrivateStorage` storing under gitignored `.private_uploads/` (outside `public/` and `dist/`). Files are capped at 5 MB, verified strictly by magic bytes (`JPEG`, `PNG`, `WEBP`, `%PDF-`) ignoring filename extension/declared MIME, written under random UUID filenames with SHA-256 digests, and streamed only through authenticated owner/admin endpoints with `Cache-Control: no-store, private` and `audit_event` logging.
- **Alternatives considered**: Adding native C++ `sharp` image re-encoding during WP-8a vs pure TypeScript magic-byte verification.
- **Why / Logged Gap**: Keeping zero native C++ build dependencies avoids cross-platform npm install failures right now; image metadata/EXIF re-encoding and anti-virus malware scanning (`ClamAV`) are explicitly recorded as pre-launch production hardening items in `docs/LAUNCH_CHECKLIST.md`.

### D-8a.3: Embedded Indian GSTIN State Codes Table
- **Decision**: Embedded the official 2-digit Indian GST State/UT code registry (`01`..`38` + `97` Other Territory, sourced from `https://www.gst.gov.in/`) inside `server/services/onboarding/validators.ts` so GSTIN validation verifies format, valid state code, and mod-36 check digit offline without external government API calls.
- **Why**: Prevents typoed or synthetic out-of-range prefixes like `99` from passing `gst` store approval while keeping server validation fast and zero-dependency.

### D-8a.4: Route-Scoped 8 MB JSON Upload Limit & Request-Time Driver Gating
- **Decision**: Kept the global Express JSON body cap at `256kb` for all endpoints, bypassing global `express.json()` solely on `POST /api/onboarding/docs/upload` where a route-local `8mb` JSON parser decodes base64 payloads and enforces the strict `5 MB` binary limit (`MAX_UPLOAD_BYTES`) plus magic-byte verification. Driver online gating (`DriverStatusService`) computes document expiry dynamically against `NOW_UTC` on every request, backed by `sweepExpiredDrivers` on interval.
- **Why**: Preserves tight DoS bounds on normal endpoints without introducing `multer` temporary disk buffers, and avoids stale cached document-status flags when a driver's DL/RC/insurance expires mid-day.

### D-8b.1: 4-Digit Customer Delivery PIN Storage (`HMAC` + `AES-256-GCM`)
- **Decision**: For platform driver deliveries, a random 4-digit delivery confirmation PIN is stored on `delivery_job` as both an HMAC-SHA256 hash (`deliv_code_hash`, checked constant-time on driver `POST /api/driver/jobs/:jobId/deliver` with a 5-attempt lockout requiring shop intervention) AND an AES-256-GCM ciphertext (`deliv_code_enc` keyed from `OTP_HMAC_SECRET`), decrypted exclusively for the owning customer on `GET /api/me/deliveries/:billId`.
- **Why**: Raw 4-digit PINs never sit in plaintext in database dumps or logs, while customers can still view their handoff code without extra SMS round-trips.

### D-8b.2: Ring Dispatch & Rule-Based `IEtaEstimator` (`dispatch_event` Telemetry)
- **Decision**: Implemented `RuleBasedEtaEstimator` using vehicle-type speeds (`two_wheeler`: 22 km/h, `three_wheeler`: 18 km/h, `mini_van`: 20 km/h), preparation + buffer minutes, and automatic IST hourly calibration once `>= 30` completed platform jobs exist in `dispatch_event` / `delivery_job`. Every offer, response, ring widening, and actual completion duration is recorded in `dispatch_event` for future ML delivery prediction models; pre-assignment estimates show `"Within 1 day"` until a driver accepts.
- **Why**: Avoids speculative AI claims when historical delivery telemetry is thin, while cleanly instrumenting training data from day one.

## WP-8c: Live Tracking, Screen Wake Lock & Retention Purge Decisions

### D-8c.1: Foreground-Only Screen Wake Lock (`@capacitor-community/keep-awake@8.0.1`) & Permission Strings
- **Decision**: Checked `@capacitor-community/keep-awake@8.0.1` (`npm view` verified `peerDependencies: { "@capacitor/core": ">=8.0.0" }`, matching installed `@capacitor/core@^8.6.0`). Implemented unified `src/shared/wakeLock.ts` combining `KeepAwake.keepAwake()` / `allowSleep()` on Capacitor native with Web `navigator.wakeLock.request('screen')` on browsers, activated by `useDriverForegroundTracking` (7s default ping interval, configurable 5–10s) strictly while the driver holds an `assigned` or `picked_up` delivery job. Removed unused `NSLocationAlwaysAndWhenInUseUsageDescription` from `Info.plist`, keeping foreground-only `NSLocationWhenInUseUsageDescription` plus `ACCESS_FINE_LOCATION` + `WAKE_LOCK` in `AndroidManifest.xml`.
- **Untested Notice**: Web foreground GPS loop, wake-lock lifecycle, and headless E2E simulation are verified; **physical Android/iOS wake-lock & GPS drain behavior is untested on device hardware**.

### D-8c.2: Scoped `delivery:location` SSE, Speed Anomaly Audit & 30-Day Ping Purge
- **Decision**: `POST /api/driver/location/ping` allows ONLY the assigned driver during `assigned` or `picked_up` states, enforces per-driver rate limiting (`DRIVER_PING_RATE_MAX`, default 30/min), validates coordinates and timestamps, logs `tracking.speed_anomaly` in `audit_event` whenever implied consecutive speed exceeds `140 km/h`, and broadcasts only the latest coordinates + last 20 trail points to the shop owner and bill customer via `delivery:location` (never exposed to `admin` routes or streams). `purgeOldDriverLocationPings` purges `driver_loc_ping` older than `DRIVER_PING_RETENTION_DAYS` (default 30) periodically in `DispatchSweeper`.
- **Why**: Protects rider privacy off-shift and keeps database table size bounded without background native location daemons in v1.

## WP-9: B2B Wholesale Portal & Restocking Decisions

### D-9.1: B2B Exclusive vs Inclusive Pricing, Mandatory Buyer GSTIN & Row-Locked Order/Invoice Sequences
- **Decision**: Wholesale stores default to tax-exclusive pricing (`shop_store.ws_price_incl_tax = 0`) with an owner setting toggle to mark catalogue prices GST-inclusive (`price_incl_tax = 1`). `computeWholesaleOrder()` calculates half-up GST added on top when `priceInclTax=false` (or back-calculated when `true`), splits `CGST+SGST` (odd 1 paisa to SGST) vs `IGST` from `ws_state` vs `pos_state_code`, and requires a valid 15-character `buyerGstin` whenever B2B GST applies (all B2B GST/invoice rules remain marked `"CA review required"` in `docs/PLAN.md`). `ws_seq_ctr` uses `SELECT ... FOR UPDATE` inside transactions for gapless FY `order_no` and `inv_no` assignment (no `ON CONFLICT`), while stock decrement on `accept` uses a single atomic conditional `UPDATE ... WHERE (stock_qty - resv_qty) >= qty`. Delivery & offline B2B payment settlement occur outside the app in v1.
- **Why**: Prevents race overselling on shared bulk SKUs, keeps sequences gapless across concurrent B2B orders, and enforces retail-to-wholesale RBAC isolation (`403` for customers/drivers and `404` on `/api/public/shops/:wsId`).

---

## WP-10: Smart Cart Optimizer, Forecasting & 5-Role Maps Decisions

### D-10.1: Conservative Smart Cart Line Matching & GST `hsn_conf` Filtering
- **Decision**:
  1. **Conservative threshold (`0.65`) + Stocked Tie-Breaker**: Parse raw shopping lines with `parseRawShoppingToken` and match via `computeCatalogSimilarity` (`>= 0.65`) across `global_catalog`, adding a `+0.01` tie-breaker only when `cat_item_id` is stocked in an open retail store; unmatched lines stay in `unmatchedQueries` and are never guessed.
  2. **`gst` shop `hsn_conf=1` pre-filter**: When loading `shop_inventory` for Smart Cart optimization, exclude items at `bill_cat='gst'` stores where `hsn_conf=0` so `"Create Carts"` (`BillService.createCustomerDraft`) never produces an unbillable GST draft.
- **Why**: Prevents silent wrong-product substitutions and keeps `"Create Carts"` strictly consistent with `moneyEngine` GST rules.

### D-10.2: Rule-Based Forecasts & Non-GPS Admin Map Overview
- **Decision**: Extend `HeuristicSuggestionProvider` (`ISuggestionProvider`) for `28d` moving-average shop restock (`>=3` paid bills required, `+3d`/`low_thresh` safety stock, `1-tap` B2B prefill) and customer pantry cycles (`>=2` separate purchase dates), and expose `<RoleMapView />` across all 5 roles while stripping `lat`/`lng` (`null`) from `driver_summary` markers on `admin`.
- **Why**: Provides honest `"not enough data"` states instead of fabricated predictions and enforces driver live-location privacy on `admin`.

---

## WP-11: Google AdMob Native-Only Architecture & Consent Decisions

### D-11.1: `@capacitor-community/admob@8.5.1` Compatibility & `NullAdProvider` Until AdMob Credentials Exist
- **Decision**: Verified via `npm view @capacitor-community/admob@8.5.1 dependencies` that `8.5.1` supports `@capacitor/core: "^8.0.0"` (matching our installed `@capacitor/core@^8.6.0`), whereas `9.x` (`9.1.2`) requires `@capacitor/core >= 9.0.0`. Because live AdMob rendering requires external AdMob App IDs and Ad Unit IDs (secret/external signup), built the complete `IAdProvider` + `NullAdProvider`, strict placement allowlist (`home_banner` and `payment_success_1..N` default `3`), env kill switches (`VITE_ADMOB_ENABLED`, `VITE_ADMOB_KILL_*`), DPDP/UMP `<ConsentModal />`, and `<AdSlot />` wrapper now, and marked **WP-11** `"partial: native SDK pending"` in `docs/PLAN.md`.
- **Why**: Keeps web builds 100% ad-free (`null`), prevents ads on non-customer roles or QR/POS/checkout routes, and lets native AdMob drop in without refactoring components once App/Unit IDs are configured.

---

## WP-12: Security Hardening, Legacy SQLite Removal & Route Code Splitting Decisions

### D-12.1: Complete Legacy SQLite Removal, `helmet` CSP & Production Error Sanitization
- **Decision**: Uninstalled `better-sqlite3` and deleted `server/{db,apiMiddleware,qualityEnrichment}.js`, `server/types.d.ts`, `tests/fixtures/wemart.test.sqlite`, and `SQLITE_PATH` test scaffolding; added `helmet` with strict CSP, `server/services/logger.ts` (structured JSON w/ PII redaction), `server/services/errorReporter.ts` (`IErrorReporter`), production `500` sanitization in `handleRouteError`, and `scripts/check-raw-sql.ts`.
- **Why**: Eliminates unmaintained SQLite surface completely, guarantees zero PII or stack leaks in production logs/responses, and runs 100% of Playwright smoke tests against PostgreSQL `ookmart_test`.

### D-12.2: Route-Level `React.lazy` Code Splitting
- **Decision**: Lazy-loaded 15 secondary/role-specific pages in `src/app/MainRoleRoutes.tsx` behind `<Suspense>`.
- **Why**: Reduced initial `index` JS chunk by 33% (`1,425.56 kB` -> `957.35 kB` / `269.85 kB` gzip) while preserving full route parity.

---

## CR1-P1: Password Login, Seeded Credentials & Demo Removal Decisions

### D-CR1-P1.1: `crypto.scrypt` Password Hashing & SecLists Common Password List
- **Decision**: Used Node's built-in `crypto.scrypt` (`N=16384, r=8, p=1`, `64`-byte derived key, `16`-byte per-user random salt, optional `PASSWORD_PEPPER` from env, parameters encoded in hash string for automatic transparent rehash on login) instead of adding native `argon2` bindings. Bundled `9,916` unique lowercase passwords from SecLists `Passwords/Common-Credentials/xato-net-10-million-passwords-10000.txt` (MIT Licence, Daniel Miessler / SecLists) in `server/data/commonPasswordsData.ts`.
- **Why**: Zero native C++ build toolchain risk on macOS/Linux/Docker while preserving memory-hard key derivation and constant-time comparison (`crypto.timingSafeEqual`).

### D-CR1-P1.2: Single-Use Purpose-Bound OTP Proofs & Zero-Enumeration Password Auth
- **Decision**: Separated `otp_challenge.purpose` (`'signup' | 'reset'`) with a single-use `proof_token` (`15`-minute TTL) so OTP verification never creates a session directly and a `reset` proof cannot `signup` (or vice versa). `POST /api/auth/login` runs dummy `scrypt` verification when a phone is missing and always returns `401 "Incorrect phone number or password."` with `5`-failure exponential lockout (`15m -> 30m -> 60m`) + per-IP limit; `POST /api/auth/otp/request` for `purpose='reset'` skips `sendOtp()` on unknown phones while returning the same `200` shape.
- **Why**: Eliminates user enumeration across login, signup, and password reset while keeping legacy non-seed accounts recoverable via Forgot Password.

---

## CR1-P2: Dedicated Admin Web Dashboard Decisions

### D-CR1-P2.1: Multi-Page Vite Entry (`/admin/`) & Native Build Exclusion (`build:native`)
- **Decision**: Built the Admin Console as a separate Vite entry (`admin/index.html` -> `src/admin/main.tsx`) with `VITE_EXCLUDE_ADMIN=true` (`npm run build:native`) omitting `/admin/` from `dist/` for Capacitor Android/iOS builds, while `server/index.ts` serves `dist/admin/index.html` at `/admin/*` in production.
- **Why**: Keeps admin UI, tables, and management bundles completely out of native customer/shopkeeper/driver mobile binaries while serving `/admin/` on the same API origin in web production.

### D-CR1-P2.2: Admin Session Hardening, Reauth Gate & Portable Analytics
- **Decision**: Admin login locks after `3` consecutive failed password attempts (vs `5` for non-admin), caps admin refresh lifetime at `8h` with `30m` idle timeout (`ADMIN_IDLE_TIMEOUT`), requires recent `POST /api/auth/reauth` (`5m` window) plus a `3–240` char reason for destructive actions (user suspend/force-reset/deactivate, non-paid bill cancel, delivery fail/cancel, platform settings), and computes 14-day analytics/charts in portable TypeScript over UTC rows instead of Postgres `generate_series` / `date_trunc`.
- **Why**: Preserves 100% Oracle/PostgreSQL portability and enforces defence-in-depth for privileged operator actions.

---

## CR1-P3: Customer Home, Profile Rework, Assistant Removal & HSN Fix Decisions

### D-CR1-P3.1: Integer-Metre `deliv_rad_m` Column & Delivery-First Public Shop Sorting
- **Decision**: Added `shop_store.deliv_rad_m` (`intCol`, default `5000` metres, check `500..50000`) via migration `017_p3_delivery_radius.ts`, exposed `delivRadKm` & `isDeliverable` (`isOpen && isDelivNow && roadKm <= delivRadKm`) on `/api/public/shops`, and sorted deliverable shops ahead of out-of-range/closed shops.
- **Why**: Avoids adding ad-hoc decimal column types outside `columnHelpers.ts` and lets customers clearly see `"Out of delivery range — visit store only"` in Delivery mode.

### D-CR1-P3.2: Provisional Customer Tax vs Shopkeeper Verify-Time HSN Lock
- **Decision**: Removed the customer-facing `cart.hsnUnconfirmedBlock` warning and allowed `allowUnconfirmedHsn: true` on `previewBill`, `createCustomerDraft`, and customer `updateBillLines` so customers compute provisional GST without friction, while enforcing `hsn_conf = 1` + non-empty `hsn_code` when the shopkeeper transitions a GST bill to `verified` (as well as on walk-in/payment).
- **Why**: Never blocks customers on merchant catalog housekeeping while still guaranteeing no unconfirmed-HSN GST invoice can be verified or paid.

---

## CR1-P4: Shopkeeper Analytics Dashboard, Orders, Order Detail, Bill History & 3-Step Create Bill Wizard Decisions

### D-CR1-P4.1: Dedicated 5-Tab Shopkeeper Navigation & Portable Server Analytics
- **Decision**: Split the monolithic `ShopkeeperDashboardPage` into 6 focused routes (`ShopkeeperAnalyticsDashboard`, `ShopkeeperOrdersPage`, `ShopkeeperOrderDetailPage`, `ShopkeeperBillHistoryPage`, `ShopkeeperCreateBillWizard`, `ShopkeeperCataloguePage`) behind the 5-tab shopkeeper bottom nav (`Dashboard | Orders | Create bill | Catalogue | Store`), backed by `GET /api/shop/analytics?range=today|7d|30d` (computed in portable TypeScript over UTC rows) and audited `GET /api/shop/bills/export` CSV download.
- **Why**: Keeps every page under 300 lines, gives shopkeepers dedicated order-state queues, immutable post-payment detail views, and a guided 3-step Cash/UPI POS wizard without mixing analytics with order triage.

---

## CR1-P5: Catalogue Products/Services, 20 Service Categories & Service Requests Decisions

### D-CR1-P5.1: Normalized Service Categories, Shop Professions & Booking Request State Machine
- **Decision**: Added migration `018_p5_services.ts` (`shop_store.sells_products`, `shop_store.offers_services`, `service_category`, `shop_profession`, `shop_service`, `service_request`), seeded 20 bilingual (`EN`+`HI`) neighbourhood service categories, and enforced a single `transitionRequest` state machine (`requested -> accepted | cancelled`, `accepted -> completed | cancelled`) with strict customer/shopkeeper ownership checks.
- **Why**: Allows hybrid shops to offer both retail products and local services without polluting `global_catalog`, while preserving Oracle-portable schema rules and bilingual UI.

---

## CR1-P6: Role Profiles, Single-Source-of-Truth Fields & Map Pin Picker Decisions

### D-CR1-P6.1: Audited 3/Day Store Location Limit with Admin Override
- **Decision**: Added `ProfileService` + `/api/{me,shop,driver}/profile` and `/api/shop/location` (plus `PATCH /api/admin/shops/:shopId/location` gated by `requireAdmin` + `assertRecentReauth`), enforcing a max of 3 UTC-day store location updates per shop via `audit_event` (`shop.location_updated`), and built reusable `<MapPinPicker />` (Leaflet + OpenStreetMap/CARTO attribution) + `<StoreProfileEditor />` shared across `ShopkeeperProfilePage` and `WholesalerProfilePage`.
- **Why**: Prevents abuse/spoofing of shop geolocation while giving store owners and admins a single source of truth for store profile fields and compliance badges (`billCat`, `gstinCode`, `fssaiCode`, `verifyState` remain read-only for store owners).

---

## CR2-P1: Auth Prefill Fix, Single-Field Admin Identity Modal, Force Reset & Shop Inventory Cards Decisions

### D-CR2-P1.1: `sessions_valid_after` + `minIatSec` Token Invalidation & Preserved Hash on Force Reset
- **Decision**: Added `app_user.sessions_valid_after` and `user_credential.force_reset_utc` / `force_reset_by` via migration `019_cr2_p1_auth_sessions.ts`, enforced `is_active` + `sessions_valid_after` + active `user_role_link` inside `requireAuth` on every request, kept `pw_hash` intact on `forcePasswordReset` (blocking login via `must_set_pw` / `force_reset_utc`), closed user SSE streams via `SseHub.closeUserConnections(userId)`, and added `POST /api/admin/users/:userId/cancel-force-reset` + `minIatSec` on `signAccessJwt` so new tokens issued after a reset/login in the same second are immediately valid.
- **Why**: Ensures existing JWTs and SSE connections are invalidated immediately on force reset/suspension/role removal while allowing admins to cancel an accidental forced reset without destroying the user's previous credential hash.

### D-CR2-P1.2: Two-Step Single-Password `"Confirm it's you"` Admin Modal
- **Decision**: Separated the audit reason step from the `"Confirm it's you"` modal (`AdminConfirmModal.tsx`), which renders strictly one `type="password"` input (`autoComplete="off"`, `name="adm_reauth_pw_verify"`, no phone/username field), throttled to 5 wrong attempts / 15-minute lock (`429 REAUTH_LOCKED`), while keeping non-destructive toggles (`Toggle Open`, `Approve`) free of password prompts.
- **Why**: Eliminates browser password-manager autofill of saved non-admin credentials into admin re-auth dialogs.

---

## CR2-P2: Shared Shop Eligibility, `no-store` API Caching & Live Cross-Profile SSE Propagation Decisions

### D-CR2-P2.1: Single `computeShopEligibility` + `useLiveResource` + `Cache-Control: no-store`
- **Decision**: Extracted `computeShopEligibility` in `server/services/shopEligibility.ts` as the single source of truth for `isOpen`, `isDelivNow`, `isDeliverable`, `isSusp`, `isApproved`, and `isWholesale`; added `Cache-Control: no-store` on all `/api` GETs (excluding `/events/stream` and `/media/`); created `useLiveResource` + `window` focus/visibility listeners + `emitPublicRetail` in `SseHub`; and enforced `is_susp` guards (`409 SHOP_SUSPENDED`) on `BillService.transitionState` and `BillPaymentService.createPaymentQr` plus a suspended banner on `ShopkeeperAnalyticsDashboard`.
- **Why**: Eliminates drift between server eligibility, customer `Delivery` vs `Visit store` filtering (`ShopCardsGrid`), and browser/proxy caches so shopkeeper/admin changes propagate live within 3 seconds and across reloads.

---

## CR2-P3: Hardened Product Photos (`sharp` EXIF Strip + WebP + Admin Moderation) & Shopkeeper Catalogue Edit Decisions

### D-CR2-P3.1: `sharp` WebP Pipeline (`1000px` main + `300px` thumb), Immutable Media Endpoint, & Shopkeeper Inventory Edit Modal
- **Decision**: Added migration `020_cr2_p3_product_photos.ts` (`img_key`, `img_thumb`, `img_status`, `img_reject_rsn`, `img_by_shop` on `global_catalog`/`shop_inventory`), re-encoded all uploads with `sharp` (auto-orient `.rotate()`, strip EXIF/metadata, `1000px` inside main + `300px` cover thumb in WebP), served via `GET /api/media/products/:file` with `Content-Type: image/webp`, `X-Content-Type-Options: nosniff`, and `Cache-Control: public, max-age=31536000, immutable`, enforced precedence (`approved shop photo -> approved catalog photo -> placeholder`), added Admin Photo Moderation queue with `Approve + Promote to Catalog`, and replaced `<ProductCardsGrid />` `Add` buttons on `ShopkeeperCataloguePage` with per-item `Edit` buttons opening `ShopkeeperInventoryEditModal`.
- **Why**: Prevents XSS/EXIF leaks in user-uploaded product photos while keeping catalog names/brands/packs normalized and editable only at inventory-level (price, MRP, stock, tax, photo) by shopkeepers.

---

## CR2-P4: Wholesaler Analytics Dashboard, 5-Tab Bottom Bar, Orders, Detail & CSV History Decisions

### D-CR2-P4.1: Split Wholesaler Pages + Pickup/Counter-Only Order Edit Guard (`409`)
- **Decision**: Added migration `021_cr2_p4_ws_orders.ts` (`fulfill_mode` and `order_kind` on `ws_order`), created `WholesaleAnalyticsService` (`GET /api/wholesale/analytics?range=today|7d|30d|90d` and `GET /api/wholesale/orders/export`), added `getOrderDetail` (with `buyerHistory`) and `adjustOrderLines` in `WholesaleOwnerService` (returning `409 WS_DELIVERY_EDIT_FORBIDDEN` for `online`/`delivery` orders), and split `WholesalerDashboardPage` (analytics-only), `WholesalerOrdersPage` (5 state tabs + live counts), `WholesalerOrderDetailPage`, `WholesalerBillHistoryPage`, and the 5-tab wholesaler bottom bar (`MobileBottomNav.tsx`).
- **Why**: Aligns wholesaler UX with shopkeeper order management while enforcing server-side immutability for delivery orders and preserving GST recomputation on pickup/counter adjustments.

---

## CR2-P5: Wholesaler Create Bill, Shopkeeper Business QR & Raw Bill Isolation Decisions

### D-CR2-P5.1: Business QR (`OOKBIZ:<token>`), Counter Tax Invoices & Isolated Raw Memos
- **Decision**: Added migration `022_cr2_p5_ws_counter.ts` (`setNullable('buyer_shop_id')`, `raw_buyer_name`, `raw_buyer_phone` on `ws_order`), added `POST /api/wholesale/buyer-lookup` resolving `OOKBIZ:<cust_qr_token>` or phone to approved retail shops, added `POST /api/wholesale/me/counter-bills` (`counter` GST invoice vs `raw` memo), excluded `order_kind = 'raw'` from `WholesaleBuyerService.listBuyerOrders`, built `WholesalerCreateBillPage` (`/wholesaler/create-bill`), and rendered `"My Business QR"` on `ShopkeeperProfilePage` using local `qrcode.toDataURL`.
- **Why**: Lets wholesalers issue instant GST counter bills or raw memos using cash/UPI/pay-later while guaranteeing raw walk-in memos never leak into a retail shopkeeper's shared purchase history or retail restock queue.

---

## CR2-P6: Wholesaler Catalogue (`selling_unit`, `retail_units_per_unit`, `min_order_qty`) & Store Profile Decisions

### D-CR2-P6.1: Pack Conversion Fields, Enrichment Status & View/Edit Store Profile
- **Decision**: Added migration `023_cr2_p6_ws_pack_units.ts` (`selling_unit`, `retail_units_per_unit`, `min_order_qty` on `shop_inventory` with `>= 1` CHECK constraints), added `GET /api/catalog/enrichment-status` and `PATCH /api/wholesale/me/catalogue/:invItemId`, enforced `min_order_qty` in `WholesaleBuyerService.createWholesaleOrder`, built `WholesalerCataloguePage` (cards/rows view, Edit modal, enrichment banner), and upgraded `WholesalerProfilePage` with read-only compliance + `"Request Compliance Change"` ticket action and View/Edit toggle for `StoreProfileEditor`.
- **Why**: Gives wholesalers explicit bulk-to-retail pack conversion ratios and minimum order quantities needed for automated retail restocking in P7, while protecting verified compliance fields behind admin review.

---

## CR2-P7: Shopkeeper Buy Goods & Automatic Retail Stocking Decisions

### D-CR2-P7.1: Transactional Auto-Stocking (`qty * retail_units_per_unit`, Inactive `needs_price` New SKUs)
- **Decision**: Extracted `applyWholesaleStockCreditInTrx` in `wholesaleStockHelper.ts` and invoked it automatically inside the same transaction as `deliver` (`WholesaleOwnerService.transitionOrder`) and `counter` bill creation (`WholesaleOwnerService.createCounterOrRawBill`, strictly excluding `raw` orders), multiplying `qty * retail_units_per_unit`, preserving existing retail prices on existing SKUs, creating new SKUs with `is_active = 0` (`needs_price`) until the shopkeeper prices & activates them, and replacing manual `Add to My Stock` buttons in `ShopkeeperWholesalePanel` and `ShopkeeperBuyGoodsPage` (`/shopkeeper/buy-goods`) with `"Auto-stocked"` status.
- **Why**: Eliminates double-entry restocking errors and guarantees new bulk SKUs never go live to customers at unreviewed default prices.

---

## CR2-P8: Final Audit & Documentation Sign-off

### D-CR2-P8.1: Cross-Profile Connection Closure & Oracle Status
- **Decision**: Verified every row in `docs/CONNECTIONS.md` as `connected` across multi-context Playwright (`test:propagation` `8/8`) and API tests (`test:api` `62/62`), documented migrations `019`–`023` in `docs/PLAN.md` and `docs/MANUAL_TEST.md`, and recorded `Oracle: pending` because `ORACLE_*` variables are not set in `.env`.
- **Why**: Closes Change Request 2 with a complete trace from requirements to automated gates and manual test scenarios.

---

## UI Refresh Part 0: Tooling & Baseline Decisions

### D-UI-P0.1: CSS Class Audit, Raw UI Audit & Multi-Role Playwright UI Audit (`R1`–`R10` + `axe-core`)
- **Decision**: Added `scripts/check-css-classes.ts`, `scripts/check-ui.ts` (with empty allowlist targets), and `tests/ui-audit/ui-audit.spec.ts` using `@axe-core/playwright` split into per-role tests so all 5 roles across 360/390/430/1024/1280 viewports and EN/HI locales complete well within 5 minutes.
- **Why**: Gives deterministic, repeatable measurement of every reported visual, contrast, touch-target, overflow, and jargon defect before starting `src/ui/` (U1).

---

## UI Refresh U1: Design Tokens & Component Library (`src/ui/`) Decisions

### D-UI-U1.1: Tokenized CSS Architecture (`src/ui/tokens.css` + `src/ui/components.css`) & Accessible Primitives
- **Decision**: Extracted brand colors (adjusted `--text-muted` to `#4f6255` and `--text-secondary` to `#3c4f42` for WCAG AA >= 4.5:1 contrast), spacing (`4`–`32`), radii (`12/16/20/999`), typography (`12`–`28`), `--touch-min: 44px`, and `--nav-h: 68px` into `src/ui/tokens.css`, paired with `src/ui/components.css` and typed React components (`Button`, `FormControls`, `Overlay`, `Display`) exported via `src/ui/index.ts`, plus a dev-only `/dev/ui-gallery` route.
- **Why**: Ensures every form control (`>=44px` height, `>=16px` font, visible border), modal/drawer (portal, opaque surface, focus trap, Escape, focus restore), and card shares one accessible, bilingual-safe implementation before migrating screens in U2–U6.

---

## UI Refresh U2: Modal, Sheet & Dialog Migration Decisions

### D-UI-U2.1: Portal-Based `Modal` / `Drawer` / `ConfirmDialog` Across All 12 Dialog Surfaces & `%` GST Display
- **Decision**: Migrated all 12 modal/drawer files (`ShopkeeperInventoryEditModal`, `AddProductModal`, `ShopkeeperPaymentModal`, `WholesalerCataloguePage` edit modal, `CustomerPaymentModal`, `CustomerQrModal`, `PaymentSuccessReceiptModal`, `ProductQualityModal`, `QrScannerModal`, `ConsentModal`, `AdminApplicationDetailModal`, `AdminConfirmModal`, `AppModals`) to `src/ui/` `Modal`, `Drawer`, and `ConfirmDialog`, converted GST rate editing/display from `bps` to percentage (`5%`), and avoided nesting `CustomerQrModal` inside `AppModals`'s `<Modal>`.
- **Why**: Eliminates transparent/unstyled `.modal-card` overlays (D1), guarantees Escape/backdrop dismissal, focus trapping, and 390px mobile bottom-sheet sizing across every modal, and removes internal `bps` jargon from user-visible forms.

---

## UI Refresh U3: Role-Specific Shells, Business Header & GPS Banner Decisions

### D-UI-U3.1: Compact Business-Role Header, 7-Day Dismissible Customer GPS Banner & Driver Route-Only GPS
- **Decision**: Restricted customer location bar, `20–30 min` chip, product search bar, Distance Calculator, Customer QR, and GPS prompt in `MobileHeader.tsx` away from `shopkeeper`/`wholesaler`/`admin`, replacing them with `.ui-business-header-pill`, bell, and avatar; added 7-day `localStorage` dismissal (`ook_gps_dismissed_until`) to the customer GPS banner; scoped the driver GPS banner to `page === 'Route'`; and set `main` bottom padding to `calc(var(--nav-h) + var(--space-8) + env(safe-area-inset-bottom, 0px))`.
- **Why**: Resolves D5 (customer chrome cluttering business dashboards), stops the GPS banner from pushing down forms after dismissal, and keeps bottom actions above the fixed bottom navigation bar.

---

## UI Refresh U4: 3-Step Wholesale Create-Bill Wizard & Global Header/Contrast Polish Decisions

### D-UI-U4.1: 3-Step `WholesalerCreateBillPage` Wizard + `StickyActionBar` & Header/Nav Contrast Fix
- **Decision**: Rebuilt `WholesalerCreateBillPage.tsx` as a 3-step wizard (`Items` -> `Buyer` -> `Payment`) using `src/ui/` `Stepper`, `TextField`, `NumberField`, `RadioCards`, `StickyActionBar`, and `QrScannerModal` (auto-selecting `counter` when a registered buyer matches or `raw` for walk-in memos, eliminating the confusing `"Bill Kind"` select and `OOKBIZ:` jargon); enforced `44px` hit areas on `.mobile-wordmark` / `.mobile-header-actions > button` and WCAG AA contrast (`--text-muted` / `--text-primary`) on `.mobile-bottom-nav button small`, `.mobile-avatar`, and `.footer-brand`.
- **Why**: Resolves D2 and fixes the global header/footer R3/R5/R7 findings across every role route.

---

## UI Refresh U5: Dashboards, Catalogue Error States & Neutral Placeholders Decisions

### D-UI-U5.1: Pure SVG Dashboard Charts, 15s Catalogue Timeout & Compact Monogram Placeholders
- **Decision**: Rebuilt `WholesalerDashboardPage.tsx` with `StatGrid`/`KpiCard` and lightweight inline `<svg>` charts (zero external chart dependency), added a 15-second timeout + `ErrorState` Retry in `WholesalerCataloguePage.tsx`, replaced the default shelf stock photo fallback in `media.ts` with an inline neutral SVG placeholder (`hasCustomProductPhoto` + `.ui-monogram-thumb`), and replaced the wrapping chip row in `ShopkeeperCataloguePage.tsx` with `SegmentedControl` + `.ui-tool-grid`.
- **Why**: Resolves D3, D4, D6, and D8 cleanly with zero extra bundle bloat and full offline/deterministic testability.

---

## UI Refresh U6: Admin Desktop & Mobile Dashboard Accessibility Decisions

### D-UI-U6.1: `44px` Admin Controls, `16px` Filter Inputs, Accessible `<select>` Labels & `390px` Responsive Nav
- **Decision**: Standardized `.adm-nav-btn`, `.adm-btn`, `.adm-input`, and `.adm-select` in `src/admin/admin.css` to `min-height: 44px` (`16px` font on inputs/selects), darkened `.adm-card small` to `#4f6255`, added `align-items: center; white-space: nowrap` for `<=820px`, and added `aria-label` to all filter `<select>` controls in `AdminPeopleSections.tsx`, `AdminOpsSections.tsx`, and `AdminPhotoModerationPanel.tsx`.
- **Why**: Achieves `0/23` R1–R10 violations across all 14 Admin sections at `1280x800`, `1024x768`, and `390x844` while preserving the existing Admin desktop layout and testids.

---

## UI Refresh U7: Final CSS Cascade, `check:css-classes` & Honest `check:ui` Accounting

### D-UI-U7.1: `src/main.tsx` CSS Cascade Order & Legacy `check:ui` Accounting
- **Decision**: Imported `src/ui/tokens.css` and `src/ui/components.css` after `src/index.css` and `src/mobile.css` in `src/main.tsx`, defined all 16 previously unstyled JSX classes in `components.css` (`check:css-classes` `0` undefined with empty allowlist), achieved `0` violations across every `test:ui-audit` suite (`Customer`, `Shopkeeper`, `Wholesaler`, `Driver`, `Admin`, `Dev UI Gallery`, `U2`–`U5`), and left `scripts/ui-check-allowlist.json` empty (`{}`) while reporting the measured `check:ui` reduction (`93 -> 85` files, `1530 -> 1246` legacy raw-tag/inline-style occurrences) instead of faking allowlist entries.
- **Why**: Ensures `src/ui/` rules reliably override legacy `mobile.css` rules without rewriting untouched legacy screens out of scope or masking remaining raw-tag debt.

---

## Live Data Cleanup

### D-LIVE-1: Use Authenticated App Data for Driver Routes and Customer Account Details
- **Decision**: Populate the driver route map from `/api/driver/dispatch`, confirm store pickup through the existing delivery lifecycle endpoint, and keep delivery completion on the dispatch PIN flow. Populate customer profile, per-shop loyalty, QR pass, and product quality views from their existing profile, tier, QR, and catalog APIs. Remove fabricated global points, local QR token generation, hard-coded driver routes, and unsupported product quality fallbacks.
- **Why**: These screens had server-backed sources available but continued to show local demonstration values. The current API does not provide global loyalty redemption, rating/on-time metrics, driver contact details, or road-route geometry, so those values are no longer presented as live facts.

## Banner management

- Use a dedicated banner table and private disk storage with random keys. Database blobs would complicate streaming and range delivery. The deployment must provide durable storage.
- Stream multipart uploads with Busboy and re-encode images with Sharp. A bounded pure-JavaScript container reader checks video metadata without transcoding. Reject files with unsupported metadata or codecs.
- Store schedules in UTC and edit them in IST. Use the existing SSE hub for changes and a one-second scheduling sweep. Polling recovers missed events.
- Use a row lock for daily counters and reordering. This serializes concurrent updates without engine-specific upserts.
- Soft-delete for seven days, then purge files and rows. Allow immediate permanent deletion with the same recent reauthentication check.
- Keep direct advertising separate from the existing AdMob slot. Preserve the existing hero as the empty or failed-fetch fallback.
- Keep view deduplication in session storage, with an in-memory fallback when storage is unavailable. This survives reloads without recording personal data.
- Reuse the app's authenticated SSE connection instead of opening a second connection. This avoids exhausting browser connections and restores updates after session restoration.
- Serve validated UUID keys from the private dot-directory with an explicit dot-directory allowance. The public route checks the database before serving a file.
- Update the billing load-test login to use the supported password and role-switch endpoints. The old development login route no longer exists.
