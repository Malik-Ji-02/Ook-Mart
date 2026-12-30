# Ook Mart — Pre-Launch Compliance & Operations Checklist

> **Disclaimer**: This checklist tracks operational, security, and regulatory readiness items prior to public production release. Tax and legal items marked **CA review required** or **Legal review required** must be signed off by qualified professionals; this repository does not claim statutory compliance by default.

---

## 1. India Telecom & SMS OTP Compliance (DLT)
- [ ] Select production SMS OTP provider (e.g., MSG91, Twilio India, Kaleyra, Gupshup).
- [ ] Complete **TRAI DLT (Distributed Ledger Technology)** Principal Entity registration on an operator portal (Jio/Airtel/Vodafone Idea/BSNL).
- [ ] Register Sender ID (Header) and exact OTP SMS **Content Templates** with DLT Template IDs.
- [ ] Configure `SMS_PROVIDER`, `DLT_ENTITY_ID`, `DLT_TEMPLATE_ID` in production server environment only.
- [ ] Confirm dev fixed OTP (`123456`) and `ALLOW_DEV_AUTH` are impossible in `NODE_ENV=production` (enforced by startup guard).

## 2. Payment Gateway KYC & Webhooks
- [ ] **UPI Manual Confirmation vs Automated PG at Scale (`WP-7a`..`WP-7d`)**: v1 uses `ManualConfirmProvider` (merchant inspects UPI app/SMS and confirms with optional 12-digit UTR; `MockPaymentProvider` is dev-only). Before scaling beyond owner-verified manual QR, integrate a live UPI Payment Gateway (`WP-13+`) with HMAC webhook verification so bills confirm automatically without human reconciliation.
- [ ] **Manual Refunds for Cancelled Paid Delivery Orders (`WP-8b`)**: In v1, cancelling a prepaid delivery job after `bill_state = 'paid'` requires the shopkeeper to refund the customer outside the app (via UPI/cash) and record a mandatory `refund_note` logged in `audit_event`. Define merchant SLA & customer dispute escalation procedures until automated PG refunds land in `WP-13+`.
- [ ] Complete merchant/aggregator KYC for chosen gateway (e.g., Razorpay / Cashfree / PayU) — PAN, GSTIN, Bank Cancelled Cheque, Business Registration, Live Website/App Privacy & Refund Policy URLs.
- [ ] Implement and verify HMAC webhook signature verification (`PaymentProvider` production adapter in `WP-13+`).
- [ ] Verify settlement routing / sub-merchant split compliance (RBI Payment Aggregator guidelines) if platform collects funds on behalf of shops.

## 3. GST, Tax Formats & Financial Governance *(CA Review Required)*
- [ ] **CA review required**: Validate `gst` Tax Invoice template (`PaymentSuccessReceiptModal` — GSTIN, 16-char max per-shop consecutive FY invoice number, HSN/SAC codes, CGST+SGST vs IGST place-of-supply logic, tax-inclusive half-up rounding, largest-remainder pre-tax discount allocation).
- [ ] **CA review required**: Validate `local` (non-GST unregistered merchant) receipt format so it renders zero GST/HSN/GSTIN claims.
- [ ] **CA review required**: Confirm delivery fee GST treatment (`deliv_gst_bps` defaults to `0` / `0%` in v1) and whether **inter-state B2C retail delivery** (currently blocked in v1 to match shop `state_code`) requires different place-of-supply handling.
- [ ] **CA review required**: Confirm whether **Composition Scheme ("Bill of Supply")** support is needed for eligible small shopkeepers.
- [ ] **CA review required**: Confirm **e-Invoicing (IRP / IRN / QR)** and **TCS (Section 52 CGST)** obligations for e-commerce operators before enabling online payment collection.

## 4. Account Deletion & Statutory Invoice Retention
- [ ] Provide self-service **Delete Account** workflow in Customer, Shopkeeper, Driver, and Wholesaler profiles (and via web URL for Google Play / Apple App Store policies).
- [ ] **Personal Data Anonymization vs Tax Retention**:
  - Anonymize personal profile identifiers (`full_name` -> `Deleted User`, clear `phone_e164`/`email_addr`/saved addresses, deactivate `cust_qr_token`, delete unrequired KYC docs after legal hold).
  - **Retain immutable `bill_doc`, `bill_line`, `bill_payment`, and `ws_order` tax/accounting records** for statutory GST retention period (typically 6–8 years under GST law — **CA/Legal review required**) linked to anonymized customer IDs.

## 5. Rate Limiting, Auth & Security Hardening
- [x] OTP & global API rate limiting added (`server/services/rateLimiter.ts` + `server/index.ts` JSON size cap); replace in-memory rate limiter with Redis before running multiple API replicas in production.
- [ ] Configure `JWT_SECRET` and `OTP_HMAC_SECRET` (>= 32 high-entropy random bytes each; validated by `server/config/envGuard.ts` on `NODE_ENV=production` startup).
- [ ] **Web & Native Token Storage Risk Mitigation**:
  - Web keeps short-lived JWT access tokens strictly in JS memory (never `localStorage`/`sessionStorage`) and stores rotating opaque refresh tokens in `HttpOnly; SameSite=Lax; Path=/api/auth` (plus `Secure` over HTTPS) cookies; avoid introducing any unsanitized HTML/XSS vectors and keep state-changing auth routes restricted to `CORS_ALLOWED_ORIGINS`.
  - **Verify `HttpOnly` cookie refresh inside Capacitor iOS & Android WebViews** before store submission: cross-origin `SameSite` cookies are frequently blocked in iOS WKWebView (`capacitor://localhost`). Keep the native-only fallback (`X-Ook-Client: native` + refresh token stored in OS Keychain / Keystore and sent in request body on native builds only, never on web; logged in [DECISIONS.md](./DECISIONS.md) §D-3.2).
- [ ] Enforce **CORS allowlist** from `CORS_ALLOWED_ORIGINS` env var (API refuses to start in `NODE_ENV=production` if unset; no `*` wildcard).
  - Include production web origin(s) (e.g., `https://app.ookmart.in`) **plus Capacitor native WebView origins** observed from `capacitor.config.ts` & Capacitor 8 platform defaults:
    - **Android** (`server.androidScheme: 'https'`, default `hostname: 'localhost'`): `https://localhost`
    - **iOS** (default `iosScheme: 'capacitor'`, default `hostname: 'localhost'`): `capacitor://localhost`
    - *(If `server.hostname` is changed in `capacitor.config.ts`, update these allowlisted origins to match `https://<hostname>` and `capacitor://<hostname>`.)*
- [ ] Rotate all previously exposed development/gateway keys and store secrets only in environment variables / secret manager.
- [ ] Confirm private KYC document storage (`storage/private_docs/` or `.private_uploads/` / private S3/OCI bucket) has public access blocked, short-lived authenticated downloads only, **anti-virus / malware scanning hook** on uploaded KYC files before review, and **server-side image re-encoding** (e.g., via `sharp`) to strip EXIF/GPS metadata from uploaded photos (v1 enforces magic-byte MIME + 5 MB cap without EXIF stripping or AV scanning).
- [ ] Enable HTTPS/TLS everywhere (reject plain HTTP in production mobile builds).
- [ ] Configure `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-2.5-flash` on the API server only (`MOCK_ENRICHER=false`, `ENRICH_GROUNDING=false` unless Google Search grounding terms are verified & approved), and establish an admin verification queue for `cat_item.verify_state = 'ai_generated'` and customer catalog inaccuracy reports.

## 6. Database Backups & Oracle Always Free Limits
- [ ] **Oracle Always Free Autonomous Database Limits**:
  - **Inactivity Auto-Stop**: Oracle Always Free Autonomous Databases are automatically stopped after **7 consecutive days of inactivity** (no connections/activity) and may be reclaimed if stopped/idle past Oracle's grace period (e.g., ~90 days). Set up a lightweight health ping / cron or upgrade before launch.
  - **Backup/Restore Limitation**: Oracle Always Free does **not** allow manual on-demand backups or self-service point-in-time restore without upgrading to a paid tier.
- [ ] Schedule automated logical exports (`pg_dump` for PostgreSQL or Data Pump / logical backup script) to encrypted off-host storage and test restore drills before launch.
- [ ] Keep DB connection pool size `<= 20` per API instance.

## 7. Monitoring, Alerting & Error Tracking
- [ ] Set up uptime checks on `GET /api/health` (including DB connectivity check).
- [ ] Configure structured server logging (request ID, status, latency, **zero PII/OTP/secrets in logs**) and centralized log retention.
- [ ] Configure error tracking (e.g., Sentry) and alerts for payment/stock-discrepancy audit events, 5xx spikes, and DB pool exhaustion.

## 8. App Store & Google Play Developer Accounts & AdMob Disclosures
- [ ] Register **Google Play Console** developer account & **Apple Developer Program** account (DUNS/organization verification if publishing under business entity).
- [ ] Verify **AdMob** plugin compatibility with Capacitor version, configure production AdMob App ID & Ad Unit IDs in release env only, and enable **Google UMP Consent SDK**.
- [ ] Complete **Google Play Data Safety** form accurately declaring Google Mobile Ads SDK data (Approximate IP location, Advertising ID/App Set ID, App interactions, Diagnostics) + Location + Account deletion URL.
- [ ] Complete **Apple App Store Privacy Nutrition Labels** + Info.plist usage descriptions (`NSLocationWhenInUseUsageDescription`, `NSCameraUsageDescription` for QR scanner, `NSUserTrackingUsageDescription` if ATT enabled).
- [ ] Publish final **Privacy Policy** (including DPDP Act Data Fiduciary & Grievance Officer details + AdMob notice) and **Terms of Service** on a public HTTPS URL.
- [ ] **Native camera barcode & QR hardware test (`WP-7b`)**: `@capacitor-mlkit/barcode-scanning@^8` + Android/iOS permissions (`AndroidManifest.xml`, `Info.plist`) and web `getUserMedia`/`jsqr`/manual fallback are wired, and web/mocked scan paths are tested in E2E; **physical Android & iOS device camera scanning is untested and MUST be verified on hardware before store submission**.
- [ ] **Native foreground GPS & screen wake-lock hardware test (`WP-8c`)**: `@capacitor-community/keep-awake@8.0.1` (`FLAG_KEEP_SCREEN_ON`) and foreground GPS (`NSLocationWhenInUseUsageDescription`, `ACCESS_FINE_LOCATION`) must be field-tested on Android & iOS hardware during an active delivery to confirm battery/thermals and OS wake retention.
- [ ] **Map tile provider commercial license & terms (`WP-8c`)**: Confirm production `VITE_MAP_TILE_URL` & `VITE_MAP_TILE_ATTRIBUTION` comply with the chosen tile provider's (CARTO / OSM / contracted Mapbox or Stadia) commercial SLA and attribution rules prior to store launch.
- [ ] **AdMob App ID, Ad Unit IDs & `@capacitor-community/admob@8.5.1` wiring (`WP-11`)**: Create AdMob account & Android/iOS App/Banner Unit IDs, install `@capacitor-community/admob@^8.5.1` (compatible with `@capacitor/core@^8.6.0`), add `GADApplicationIdentifier` (`Info.plist`) and `com.google.android.gms.ads.APPLICATION_ID` (`AndroidManifest.xml`), and register the live `IAdProvider` adapter.
- [ ] **Native-speaker Hindi review**: Review all **543+** Hindi UI strings in `src/i18n/hi.json` (tracked in [I18N_REVIEW.md](./I18N_REVIEW.md)) before public launch.

## 9. Third-party runtime dependencies
Network interception in Playwright (`tests/smoke/networkStubs.ts` under `--host-resolver-rules`) identified the following third-party external hosts contacted by the frontend at runtime:

| Host | Runtime Purpose | Pre-Launch Action Required |
| :--- | :--- | :--- |
| `images.unsplash.com` | Demo shop banners & product thumbnail URLs (`photo()` helper / seed URLs) | Verify commercial/production licensing & Unsplash API guidelines/attribution, or replace with self-hosted / merchant-uploaded media in platform storage (**WP-5 / WP-6**). |
| `fonts.googleapis.com` (+ `fonts.gstatic.com`) | Webfont stylesheets & font files (`DM Sans`, `Manrope`) | Verify production availability/privacy requirements (IP logging) or self-host WOFF2 font assets locally in the web/Capacitor bundle prior to launch. |
| `a/b/c/d.basemaps.cartocdn.com` | CARTO Voyager raster map tiles rendered by Leaflet (`DriverRoutePage`) | Verify CARTO Basemaps terms of service for commercial mobile/web usage, required attribution strings, and rate/tile limits, or configure a contracted commercial tile provider (**WP-8**). |
| `www.openstreetmap.org` (`export/embed.html`) | Embedded iframe map preview (`ShopMap` / Shop Detail view) | Verify OpenStreetMap Foundation tile/embed usage policy & required `© OpenStreetMap contributors` attribution before production release, or switch to an approved map SDK/tile plan (**WP-5 / WP-8**). |
| `api.qrserver.com` | Previously used for customer QR image generation (`CustomerQrModal`) | **Resolved in WP-7b** (replaced completely by offline `<LocalQrCode />` SVG generator via `qrcode` npm package; zero requests hit `api.qrserver.com`). |

### Direct advertising banners

- Configure durable private banner storage and a CDN when traffic warrants it. Budget for video bandwidth.
- Add antivirus scanning for uploads and consider server-side transcoding for large source videos.
- Review advertiser agreements, content responsibilities and disclosure wording.
- Test native WebView video autoplay on devices and confirm image licences.
