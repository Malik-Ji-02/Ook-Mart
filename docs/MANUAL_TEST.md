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

---

## 5. Shopkeeper POS, Local QR & UPI VPA Settings (`WP-7b`)
1. Log in as **Shopkeeper** (`Ramesh Testuser` -> `Verma Kirana & General Store`).
2. Open **Controls & UPI** -> configure a valid VPA (e.g. `vermakirana@okaxis`) -> confirm saved masked VPA & manual-verification disclaimer (`Ook Mart cannot verify UPI payments automatically in this version...`).
3. Switch to **POS Bill Builder**:
   - Click **Scan Customer QR** (camera scanner w/ manual token fallback e.g. `OOK-SEED-QR-001` or phone `9000000011`) -> verify customer attaches (`gold` tier).
   - Search / tap `+` on an inventory item (`hsn_conf = 0` items show inline **Confirm HSN/GST Now** blocker in GST mode).
   - Compare server totals between **GST Invoice Mode** and toggling discount/fulfillment -> click **Create Verified Bill** or **Create & Collect QR**.
4. Switch to **Customer** -> click **In-Store QR Pass** -> verify offline SVG QR renders cleanly (confirm in DevTools Network tab zero requests hit `api.qrserver.com`).

## 6. Server-Backed Customer Cart, Closed-Shop Guard & Shopkeeper Edit Ack (`WP-7c`)
1. Log in as **Customer** (`Ananya Testuser`) -> open **Verma Kirana** -> add >=₹199 of HSN-confirmed items -> open **Cart**.
2. Add a new delivery address with optional **📍 Use Map / GPS Pin** -> confirm subtotal, tier discount, delivery fee & GST are calculated exclusively by server preview -> submit order.
3. Verify `/#/customer/orders` shows `"Waiting for shopkeeper"` immediately.
4. Switch to **Shopkeeper** -> expand the incoming cart under **Incoming Customer Carts** (`Manage`) -> adjust quantity (`+`/`−`), click **Save Edits**, then click **Verify Bill**.
5. Switch back to **Customer** -> verify **Orders & Live Tracking** displays the `"Edited by shopkeeper — Review changes"` diff box -> click **Accept Shopkeeper Changes**, and verify **Cancel Order** works cleanly before payment request.
6. As **Shopkeeper**, toggle **Store Closed** -> verify Customer Shop Detail displays the closed-store banner with disabled `+ ADD` buttons (reopen store afterward).

## 7. Payment Collection, Read-Only Customer Pay, Immutable Receipt, Sales Ledger & Logout Cache Purge (`WP-7d`)
1. Submit & verify an order for **Verma Kirana** as Customer -> Shopkeeper clicks **Payment QR** -> **Generate UPI Payment QR** -> observe countdown timer & **Copy UPI Link** button (note **Regenerate QR** appears after expiry).
2. Switch to **Customer** -> `/#/customer/orders` -> click **Pay Now** -> confirm QR + `upi://pay?...` deep link render cleanly and **verify NO "Mark Paid" button exists**.
3. Switch back to **Shopkeeper** -> click **Payment QR** -> **Payment Received** -> confirm exact ₹ amount & enter test UTR (e.g. `UTR778899001122`) -> click **Confirm UPI Received**.
4. Confirm **TAX INVOICE** modal opens showing `GSTIN`, `HSN`, `CGST + SGST`, `UTR`, Print & Share actions; check **Sales Ledger** tab filters (`All Dates` / `Today` / `Last 7 Days` and `GST Tax Invoices` / `Local Receipts`).
5. As **Customer**, check Shop Detail stock decremented by ordered qty, open **Profile -> Digital Bills**, click the receipt to view immutable tax invoice + empty `WP-11` slot placeholder below actions, test **EN / हिं** switch (`कर चालान`), and verify clicking **Log Out** clears `localStorage.ook_offline_bills_cache_v1`.

---

## WP-8a: Partner Onboarding, Private Document Upload & Admin Portal
1. Log in as **Customer** (`Ananya Testuser`), open **Account -> Preferences**, click **Partner with Ook Mart (Open Shop / Driver)** -> lands on `#/onboarding`.
2. Confirm the Aadhaar-free privacy notice is shown and no Aadhaar field exists. Click **Open a Retail Shop**, fill store/owner/address/pincode, click **Save Draft**, attach a valid PNG/JPG/PDF in step 2 (`Private Documents`), and click **Submit Application**. Verify `shopkeeper` role is not yet active until approved.
3. Log in as **Admin** (`Vikram Admin Testuser` via Switch Account -> Admin -> `#/admin/overview`). Inspect the pending shop application, click **View Private File** to stream the authorized document, select billing mode (`Local` or `GST` with GSTIN), and click **Approve** (or test **Reject** / **Suspend** with mandatory note).
4. Verify in **Catalog Reports** and **Audit Log** tabs that flagged catalog items can be promoted (`admin_verify`) and `doc.download` / approval events appear cleanly.

## WP-8b: Delivery Dispatch, 4-Digit PIN & Driver Ledger
1. Ensure a customer prepaid delivery order is marked **Paid** (via **Payment QR -> Payment Received**; confirm COD is not permitted for delivery in v1).
2. As **Shopkeeper**, open the **Deliveries** tab on Dashboard -> click **Broadcast to Nearby Drivers** (or choose **Start Own Delivery** w/ custom ETA mins).
3. Switch to **Delivery Partner** (`Vikas Driver Testuser`, `+919000000051`) on `/#/driver/dispatch` -> see the live **Incoming Delivery Offer** with distance and payout -> click **Accept Job** -> verify **Customer** (`My Orders`) now reveals the 4-digit delivery PIN & estimated ETA range (previously `"Within 1 day"`).
4. As **Driver**, click **Mark Picked Up**, enter the customer's 4-digit PIN, and click **Complete Delivery (Verify PIN)** -> verify bill closes and **Earnings** (`/driver/earnings`) reflects an `OWED` ledger entry settled offline by the shopkeeper (**Shopkeeper -> Deliveries -> Mark Settled Offline**).

## WP-8c: Live Delivery Tracking (Foreground + Wake Lock)
1. Accept a prepaid delivery job as **Delivery Partner** (`Vikas`, `+919000000051` or **Karan**, `+919000000056`).
2. Observe the yellow foreground-tracking banner (`Active delivery tracking: keep the app open & screen awake...`) on `#/driver/dispatch` while an active `assigned`/`picked_up` job exists; confirm browser/device wake lock engages automatically and releases once the delivery is marked completed.
3. As **Customer**, open `#/customer/orders` for that active delivery -> confirm `<CustomerTrackingMap />` displays Shop (`🏪`), Drop (`📍`), live Driver pin (`🛵`), trail polyline, last updated IST timestamp, and tile attribution cleanly.

## WP-9: B2B Wholesale Portal & Stock Replenishment
1. As an **Approved Shopkeeper** (`Ramesh Testuser`, `+919000000031`), open **Dashboard -> Wholesalers** tab -> browse approved wholesale hubs (`Bharat Wholesale Traders`), verify bulk prices and GST mode (`excl.` vs `incl.`), add `>=₹2,500` of bulk items using `+` / `+10`, check prefilled GSTIN, and click **Submit B2B Order**.
2. Log in as **Customer** (`Ananya Testuser`) -> confirm zero wholesale shops appear in discovery, search, or direct links.
3. Log in as **Wholesaler** (`Bharat Testuser`, `+919000000041`) -> `#/wholesaler/dashboard` -> toggle tax-inclusive setting or minimum order, then click **Accept & Issue Invoice**, **Mark Dispatched**, **Mark Delivered**, and **Mark Payment Received**.
4. Switch back to **Shopkeeper -> Wholesalers** -> click **Add to My Stock** on the delivered B2B order -> confirm retail inventory quantity increases without overwriting retail prices and button transitions to **Synced to Inventory**.

## WP-10: Smart Cart Optimizer, Forecasting & 5-Role Maps
1. Log in as **Customer** (`Ananya`, `+919000000011`) -> open **AI Basket** (`#/customer/smart-cart`) -> enter `Pasteurized Full Cream Milk` and `Nonexistent Item`, select **Cheapest** / **Balanced** and `Pickup` or `Delivery` -> click **Optimize Multi-Shop Basket** -> confirm unmatched lines are listed separately (never guessed), quality caveat is shown, and **Create Carts** creates real draft bills on `#/customer/cart`.
2. Open **Profile -> Grocery Planner** (`#/customer/lists`) -> edit and save monthly budget, add/check/delete items in a household list (persists on reload), and verify Pantry Replenishment Cycles show real cycles or `"Not enough paid bill history yet"`.
3. Log in as **Shopkeeper** (`Ramesh`, `+919000000031`) -> open **Restock Suggestions (28-Day Sales)** -> click **1-Tap Wholesale Cart** to jump into **Wholesalers** prefilled with that SKU.
4. Click **Live Role-Scoped Map** (`Customer`, `Shopkeeper`, `Driver`, `Wholesaler`, `Admin`) and verify `Admin -> Map Overview` displays shop pins and non-GPS driver directory summaries (`lat`/`lng` omitted).

## WP-11 & WP-12: Native Ads Consent & Offline Read-Only Verification
1. Open **Customer -> Profile -> Preferences -> Ad Privacy & Consent**, choose **Non-Personalized Ads Only**, and verify the preference persists on reload while zero `<AdSlot>` banners render on web.
2. View **Digital Bills** while logged in (syncs up to 50 paid bills into `ook_offline_bills_cache_v1`), then click **Log Out** and verify `ook_offline_bills_cache_v1` is cleared completely.
