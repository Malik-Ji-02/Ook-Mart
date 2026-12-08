# Ook Mart — Phase A Manual QA Checklist (`WP-3` .. `WP-6`)

> Use against local dev server (`npm run dev:all` -> UI `http://localhost:5173`, API `http://localhost:3001`) with `ookmart_dev` migrated & seeded (`npm run db:migrate && npm run db:seed`). See [TEST_ACCOUNTS.md](./TEST_ACCOUNTS.md) for dev OTP (`123456`) and phone numbers.

---

## 1. Authentication, OTP & Multi-Role RBAC (`WP-3`)
1. Open `http://localhost:5173/#/customer/discover` in an incognito window -> verify redirect to `#/auth`.
2. Switch to `#/auth`, enter `+919000000011` (`Ananya Testuser`) and click **Send OTP**.
3. Enter fixed dev OTP `123456` and submit -> confirm sign-in lands on `#/customer/discover` with no unauthenticated 401 console errors on fresh boot.
4. Click **My QR** (`CustomerQrModal`) -> verify token renders cleanly; click **Rotate QR** (if shown) or reload page -> verify session persists via `HttpOnly` refresh cookie.
5. Sign in with Ramesh (`+919000000031`, holds `shopkeeper` + `customer`) or use Dev Quick Login (`Switch Account`) -> switch between **Customer** (`#/customer/discover`) and **Shopkeeper** (`#/shopkeeper/dashboard`) cleanly; attempt visiting `#/driver/dispatch` with a non-driver role -> confirm `AuthGuard` blocks access.

## 2. English / Hindi Localization & Indian Formatting (`WP-4`)
1. On **Landing**, **Auth**, **Customer Account**, and **Shopkeeper Store Profile**, click the **EN / हिं** language toggle.
2. Confirm UI labels switch between English and Hindi (`हिन्दी`) with no raw dot-keys (`nav.home`), text overlap, or horizontal overflow on `390x844` mobile viewport.
3. Verify prices display in `₹` (`Intl.NumberFormat('en-IN')`) and timestamps format in IST (`Asia/Kolkata`).

## 3. Live Store Discovery, Shop Controls, Inventory, Tiers & SSE (`WP-5`)
1. Log in as **Shopkeeper** (`Verma Kirana & General Store`). In **Live Store Controls**, toggle **Open / Closed** and **Delivering Now** and edit stock quantity on an item.
2. Open a second browser tab as **Customer** (`Ananya Testuser`). Verify store open/delivering badges and stock counts reflect the live PostgreSQL update automatically via SSE (or fallback poll) without full page reload.
3. Verify no wholesaler shops (`Bharat Wholesale Traders`, `Kisan Agro Mills Depot`, `NCR FMCG Factory Hub`) appear in customer retail discovery or `/api/public/search`.
4. As **Shopkeeper**, configure tier thresholds/discounts or assign a manual customer tier override (`diamond` / `platinum`), and click **AI Suggest** -> confirm suggestion displays as strictly advisory (`advisory tier suggestion`) without auto-overwriting.
5. As **Customer**, open **Rewards / Loyalty** -> verify live per-shop tiers match PostgreSQL state.

## 4. Global Catalog Matching, Enrichment & Provenance (`WP-6`)
1. Log in as **Shopkeeper** -> open **Add New Product** (`AddProductModal`).
2. **Match-Confirm path**: Enter a barcode or close variant of a seeded item (e.g., `Tata Salt` `1 kg`) -> submit -> verify **"Is this the product?"** shows ranked matches -> attach directly or click **None of these — Create New**.
3. **New Product + Enrichment + HSN/GST Confirm path**:
   - Fill a brand-new product (e.g., `Artisanal Roasted Makhana`, brand `Panipat Harvest`, MRP `180`, Price `165`).
   - Submit -> confirm enrichment runs asynchronously (`MockEnricher` by default in dev, or `LiveGeminiEnricher` when `GEMINI_API_KEY` is set and `MOCK_ENRICHER=false`).
   - On the mandatory HSN / Tax confirmation step, review `HSN` and `GST Slab`, click **Confirm HSN & Tax Slab** -> verify toast confirms addition and item appears in live inventory.
4. **Customer Provenance & Reporting**:
   - Switch to **Customer** and click **Quality** on a product card (`ProductQualityModal`).
   - Confirm an honest provenance badge renders (`AI-Generated (Unverified)`, `Shopkeeper-Confirmed HSN / Tax`, or `Admin Verified Official Data`) rather than synthetic test claims.
   - Click **Report inaccuracy** and submit -> confirm report confirmation without errors.
