# Ook Mart — Architecture & Implementation Plan (Amended)

> **Status**: **WP-0**, **WP-0b**, **WP-1**, and **WP-2** complete (deterministic UUIDv5 seeders, `envGuard` production fail-safe, `SeedCalculator`, `db:seed`/`db:reset`/`db:seed:verify`/`db:summary`; Oracle verification stays **pending owner setup**). Next step: Execute **WP-3** when approved.  
> **Reference Spec**: [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) · **Baseline Audit**: [AUDIT.md](./AUDIT.md) · **Architecture**: [ARCHITECTURE.md](./ARCHITECTURE.md) · **Pre-Launch**: [LAUNCH_CHECKLIST.md](./LAUNCH_CHECKLIST.md)

---

## A. Connection Matrix (End-to-End Cross-Role Data Flow)

| # | Action | Performed By | What Changes in Database | Which Roles See It & On Which Screen | Live-Update or Refresh |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Shop toggles open / closed** | Shopkeeper | `shop_store.is_open` (`1`↔`0`), `updated_utc` | **Customer**: Home, Nearby Shops, Search, Shop Detail, Smart Cart AI.<br>**Shopkeeper**: Store Header & Profile.<br>**Admin**: Shops Directory. | **Live-update** (SSE event `shop:status` + polling fallback 30s) |
| 2 | **Shop toggles delivering-now** | Shopkeeper | `shop_store.is_deliv_now` (`1`↔`0`), `updated_utc` | **Customer**: Shop Card badge (`Delivering now` / `Pickup only`), Checkout delivery option disabled if `0`, Smart Cart AI filtering.<br>**Shopkeeper**: Store Dashboard toggle. | **Live-update** (SSE `shop:status`) |
| 3 | **Inventory edit (price, MRP, stock, out-of-stock)** | Shopkeeper (or Wholesaler on wholesale SKU) | `shop_inventory` (`sell_paise`, `mrp_paise`, `stock_qty`, `is_active`, `updated_utc`); if new item: `global_catalog` lookup (barcode / normalized match-then-confirm `"Is this the product?"`) → server Gemini call on miss → `global_catalog` insert (`verify_state='ai_generated'`) → shopkeeper confirms HSN/GST → `shop_inventory` insert | **Customer**: Shop Detail live inventory, Search results, Smart Cart AI basket optimizer.<br>**Shopkeeper** (if Wholesaler edited): Wholesalers Catalogue screen.<br>**Shopkeeper**: Inventory list. | **Refresh on screen entry / search** + SSE `inv:updated` on open Shop Detail |
| 4 | **Tier thresholds, discount %, or manual customer tier override** | Shopkeeper (AI may suggest values; shopkeeper saves) | `shop_tier_cfg` (`min_spend_paise`, `disc_bps`) or `shop_cust_tier` (`tier_code`, `is_manual_ovrd=1`, `ovrd_by_user_id`, `updated_utc`) | **Customer**: Per-shop Loyalty view & Shop Detail banner; applied automatically in server bill preview.<br>**Shopkeeper**: Customer Loyalty Settings & POS Customer Lookup card. | **Refresh** on screen load / bill recalculation |
| 5 | **Customer cart submitted to shopkeeper** | Customer | `bill_doc` inserted/updated (`bill_state='submitted'`, `bill_cat=shop.bill_cat`, server-computed line prices, per-line discounts, back-calculated GST for `gst` shops, strict stock check); `bill_line` rows saved | **Customer**: Orders & Cart Confirmation (`Waiting for shopkeeper verification`).<br>**Shopkeeper**: Incoming Carts / Billing Queue (`New Submitted Cart`). | **Live-update** (SSE `bill:submitted` to Shopkeeper dashboard) |
| 6 | **Shopkeeper verifies or edits a bill (or builds walk-in bill via QR/mobile)** | Shopkeeper | `bill_line` quantities/items edited (from `shop_inventory` only); optional discount/tier discount allocated per line before tax; server recalculates tax-inclusive back-calculated `cgst_paise`/`sgst_paise`/`igst_paise` (if `bill_cat='gst'`), `total_paise`; `bill_doc.bill_state='verified'` (`cust_user_id` nullable for walk-ins, linkable by phone/QR) | **Customer**: Live Order / Bill Detail updates with verified items & final payable.<br>**Shopkeeper**: Bill Verification / POS screen. | **Live-update** (SSE `bill:updated` to Customer) |
| 7 | **Payment QR created** | Shopkeeper | `bill_doc.bill_state='payment_pending'`; **stock reserved** via `stock_resv` (with `expires_utc`) + `shop_inventory.resv_qty` incremented (for online customer orders strictly; walk-in bills never fail on stale stock); `bill_payment` row created (`pay_state='pending'`, `qr_payload`, `amount_paise`, `expires_utc`). On expiry/cancel, reservation is released. | **Customer**: Payment QR screen / Pay Now prompt on order.<br>**Shopkeeper**: POS Payment Waiting modal showing QR & reservation countdown. | **Live-update** (SSE `bill:payment_pending`) |
| 8 | **Payment completed** | **Shopkeeper** (via `ManualConfirm` provider) or **Verified Payment Provider Callback** (`Mock` in dev; gateway in later package). **Customers can never mark their own bill `paid`.** | **Atomic DB transaction**: `bill_payment.pay_state='captured'`; per-shop, per-FY consecutive `bill_no` (`<= 16` chars) finalized; `bill_doc.bill_state='paid'`, `is_immutable=1`, `paid_utc=NOW_UTC`; triggers #9 & #10 | **Customer**: Redirected to **Payment-Success Receipt Screen** (immutable bill + 3 AdMob slots on native).<br>**Shopkeeper**: POS Paid confirmation & Ready for Dispatch.<br>**Admin**: Audit/Orders log. | **Live-update** (SSE `bill:paid` to both Customer & Shopkeeper) |
| 9 | **Bill sent to customer** | System (on `paid` commit) | `bill_doc` linked to `cust_user_id` (if present or matched by phone) & `audit_event` logged; customer's offline bill cache synced via API response | **Customer**: Digital Bills Archive (`local` or `gst` invoice, PDF/share, offline cached).<br>**Shopkeeper**: Shop Sales Ledger (read-only immutable copy). | **Live-update** + local offline cache sync |
| 10 | **Inventory decrement on payment** | System (same atomic DB transaction as #8) | Releases `stock_resv` for `bill_id`; decrements `shop_inventory.stock_qty` (and `resv_qty`). **Customer online orders**: strict `stock_qty >= qty` check. **Shopkeeper walk-in bills**: never fail on stale stock — record sale, clamp `stock_qty = MAX(0, stock_qty - qty)`, and log a `stock-discrepancy` row in `audit_event`. | **Shopkeeper**: Live stock count updates immediately; discrepancy/low-stock alert shown.<br>**Customer**: Shop Catalogue reflects updated stock / out-of-stock. | **Live-update** (SSE `inv:updated`) + transactional DB lock |
| 11 | **Delivery requested (`own` vs `platform`)** | Shopkeeper (or Customer checkout preference confirmed by Shopkeeper) | `delivery_job` created (`deliv_mode='own'|'platform'`, `deliv_state='requested'|'broadcasting'`, `fee_paise`, `eta_utc` — shopkeeper-entered if `own`, AI-estimated if `platform`, max `+24h`) | **Customer**: Order Tracking (`Preparing` / `Searching for driver`).<br>**Driver** (if `platform`): Nearest online approved (with non-expired docs) drivers receive job offer notification.<br>**Shopkeeper**: Dispatch tab. | **Live-update** (SSE `delivery:offered` to nearest drivers) |
| 12 | **Driver notified & accepts job** | Delivery Driver (first-to-accept) | Atomic update `WHERE id=? AND deliv_state='broadcasting'`: sets `driver_id`, `deliv_state='assigned'`, `assigned_utc`; other drivers' offers expire | **Winning Driver**: Job moves to Active Route & Map (screen kept awake while active).<br>**Other Drivers**: Job disappears from Available queue.<br>**Shopkeeper & Customer**: Assigned driver name, vehicle & ETA shown. | **Live-update** (SSE `delivery:assigned` to Customer, Shopkeeper, Drivers) |
| 13 | **Driver location updates** | Delivery Driver app (foreground GPS during active job) | `driver_loc_ping` appended + `driver_profile.last_lat`/`last_lng`/`last_ping_utc` updated (throttled every 5–10s while on active job) | **Customer**: Live moving rider pin + updated ETA on Order Tracking Map.<br>**Shopkeeper**: Live pickup/drop progress.<br>**Driver**: Own Route Map. | **Live-update** (SSE `delivery:location` scoped to active order's customer & shopkeeper) |
| 14 | **Delivery completed** | Delivery Driver (or Shopkeeper if `own`) | `delivery_job.deliv_state='delivered'`, `delivered_utc`; `bill_doc.bill_state='closed'`; driver payout ledger entry created | **Customer**: Order Tracking marked `Delivered` / `Closed` (live driver location stops).<br>**Shopkeeper**: Order moved to Completed.<br>**Driver**: Earnings dashboard incremented; wake-lock released. | **Live-update** (SSE `delivery:completed`) |
| 15 | **Shop orders from a wholesaler** | Shopkeeper (acting as B2B customer) | `ws_order` (`ws_state='submitted'`, server totals in paise) + `ws_order_line` (with `price_incl_tax` `0/1` flag) created referencing `shop_store` where `store_kind='wholesale'` | **Wholesaler**: Wholesaler Dashboard → Incoming Retail Store Orders.<br>**Shopkeeper**: Wholesalers → My B2B Restock Orders. | **Live-update** (SSE `ws:order_created`) |
| 16 | **Wholesaler fulfils order** | Wholesaler / Factory | `ws_order.ws_state` (`accepted` → `dispatched` → `delivered`), wholesale stock decremented, optional retail shop restock prompt/increment | **Shopkeeper**: B2B Order status & GST wholesale invoice.<br>**Wholesaler**: Fulfilled Ledger & Revenue. | **Live-update** (SSE `ws:order_updated`) |
| 17 | **Driver document upload & Admin approval** | Driver (upload) → Admin (approve/reject) | `driver_doc` rows (`dl`, `rc`, `insurance`, `kyc_masked`) saved privately with `expires_utc`; `driver_profile.kyc_state='pending'`. Admin sets `'approved'` or `'rejected'` (`is_approved=1|0`). **Document expiry is derived at request time** (`expires_utc <= NOW_UTC`), not stored as a status. | **Driver**: Online/Offline toggle **unlocked only when `is_approved=1` AND no required doc is expired at request time**.<br>**Admin**: Driver Verification Queue. | **Live-update** (SSE `driver:kyc_updated`) + hard server guard on `POST /driver/online` |

---

## B. Data Layer & Infrastructure Strategy

### B.1 Replacement Architecture for `localStorage` and In-Memory Mocks
1. **Standalone Node.js + TypeScript API Server** (`server/index.ts`):
   - Runs as a standalone backend server in dev (`tsx` / Node) and production (`dist-server/`), with Vite proxying `/api/*` during frontend development.
   - Serves REST JSON endpoints + Server-Sent Events (`/api/events/stream`).
   - Browser `localStorage` becomes **strictly a read-through offline cache** for the authenticated customer's previously synced `paid`/`closed` bills and order summaries — never the source of truth and never used for writes or price/tax calculations.
2. **Repository / Data-Access Layer (`server/repositories/*`)**:
   - All SQL/query-builder logic sits behind typed interfaces (`IUserRepo`, `IShopRepo`, `IInventoryRepo`, `ICatalogRepo`, `IBillRepo`, `IDeliveryRepo`, `IWholesaleRepo`, `ITierRepo`).
   - Multi-table mutations (QR reservation, atomic payment capture + stock decrement, driver claim lock) run inside `withTransaction(async (tx) => ...)`.
3. **Payment Provider Abstraction (`PaymentProvider` interface)**:
   - `PaymentProvider` defines `createPaymentIntent(bill, shop)`, `verifyCallback(req)`, and `getPaymentStatus(paymentId)`.
   - **v1 Providers**:
     - `ManualConfirmProvider`: Shopkeeper explicitly confirms cash/UPI QR receipt via an authenticated shopkeeper endpoint (`POST /api/bills/:id/confirm-payment`).
     - `MockPaymentProvider`: Dev/test-only simulated callback provider (`NODE_ENV !== 'production'`).
   - **Strict Rule**: Only a verified shopkeeper confirmation (`ManualConfirm`) or a signed/verified provider callback can transition `bill_doc` from `payment_pending` → `paid`. Customers **cannot** call any endpoint to mark their own bill `paid`.
   - Real payment gateway (Razorpay / Cashfree / UPI Intent webhook) is deferred to a later package (`WP-13`).
4. **Authentication, RBAC & Ownership Enforcement**:
   - Every `/api/*` endpoint (except `/api/health`, `/api/auth/*`, and public shop discovery `/api/public/*`) enforces `requireAuth` + role + ownership checks (`shopkeeper` owns `shop_id`; `driver` is approved & non-expired at request time and owns `delivery_job`; `customer` owns their `bill_doc` and cannot see `store_kind='wholesale'` shops; `admin` handles verifications).

### B.2 Local Database Evaluation & Oracle Verification

#### Local Machine Findings (Observed Directly During Audit)
- **RAM**: `17,179,869,184` bytes = **16 GB RAM**.
- **Docker**: **Not installed** (`docker not found`).
- **PostgreSQL**: **PostgreSQL 18.3 (Homebrew)** is **already installed** at `/usr/local/bin/postgres` and `/usr/local/bin/psql` (currently stopped).

#### Comparison & Decision
- **PostgreSQL 18.3 + Knex.js — APPROVED** for local development (zero Docker blocker, already installed, fast local test resets).
- **Connection Pool Limit**: Knex connection pool configured with `pool: { min: 1, max: 20 }` (`<= 20` connections everywhere, protecting Oracle Always Free connection limits).
- **WP-1 "Oracle Verification" Step (Pending Owner Setup)**:
  - Prepare `server/db/oracleConfig.ts` and `scripts/verify-oracle.ts` using `node-oracledb` **Thin mode** (no Oracle Instant Client binaries required) targeting an **Oracle Always Free Autonomous Database** (wallet/mTLS or TLS connection string via env vars).
  - Once the owner provides Oracle Always Free connection details, execute all Knex migrations and repository smoke tests against Oracle. Until then, mark this sub-step **"pending owner setup"**.
- **Query Builder & Migrations**: **Knex.js** (`pg` locally, `oracledb` Thin mode for Oracle). All schema changes strictly via idempotent numbered migration files tracked in Knex's own migration tables (`knex_migrations` / `knex_migrations_lock`).

---

## C. Database Schema & State Machine (Oracle-Portable)

### C.1 Oracle-Portability & Compliance Rules
1. **No Oracle reserved words**: Avoid `user`, `order`, `comment`, `level`, `size`, `date`, `time`, `status`, `type`, `number`, `role`, `online`, `offline`, `access`, `file`, `check`, `group`, `index`, `values`, `session`.
2. **All identifiers $\le 30$ characters**: Every table, column, constraint, and index name verified $\le 30$ chars.
3. **Empty string vs `NULL`**: Optional text/code columns store `NULL` (never `""`); repo normalizes `"" -> null`.
4. **`TEXT` / `CLOB` Warning**: Columns typed `TEXT` (`cert_json`, `ingred_json`, `qual_evidence`, `ground_html`, `payload_json`, `ovrd_reason`, `review_note`) map to **`CLOB` on Oracle** and **must never appear in `WHERE` filters, `ORDER BY`, `GROUP BY`, `DISTINCT`, or indexes**.
5. **Money & Rates**: All currency amounts stored as **integer paise** (`BIGINT` / `NUMBER(19,0)`). Discounts & GST rates stored as integer basis points (`*_bps`, e.g. `500` = `5.00%`).
6. **GST Calculation Rule (Back-Calculation)**:
   - Retail `sell_paise` and `mrp_paise` are **tax-inclusive**.
   - Discounts (line/bill/tier) are allocated **per line before tax** (`net_incl_paise = gross_incl_paise - line_disc_paise`).
   - For `bill_cat = 'gst'`, tax is back-calculated per line: `tax_paise = round(net_incl_paise * gst_bps / (10000 + gst_bps))`, `taxable_paise = net_incl_paise - tax_paise`.
   - Shop `state_code` (2-digit GST state code derived from `gstin_code.slice(0,2)`) vs place-of-supply `state_code` decides **CGST + SGST** (intra-state) vs **IGST** (inter-state).
   - **Open Items (CA Review Required)**: Composition-scheme "Bill of Supply" format and e-Invoicing / IRN thresholds are documented as **"CA review required"**; this platform does not claim statutory legal compliance.
7. **Timestamps & Booleans**: Timestamps stored in UTC (`*_utc`); booleans stored as `SMALLINT`/`NUMBER(1)` with `CHECK (col IN (0, 1))`.
8. **IDs & Geo**: Every `id` across all tables is a **UUID of exactly 36 characters** (`CHAR(36)`); `lat_dec` / `lng_dec` (`DECIMAL(9,6)`) indexed with SQL bounding box + Haversine in app code.
9. **Nullable Unique Keys**: **No composite unique constraint over nullable columns** (Oracle treats multiple rows with identical non-null values and `NULL`s as duplicate key violations). Use a single nullable unique column (e.g., `bill_no_key`) populated only when finalized (`paid`).
10. **Sequence Row Lock (`shop_inv_seq`)**: Every per-shop financial-year invoice counter increment MUST lock the `shop_inv_seq` row with `SELECT ... FOR UPDATE` inside the atomic billing transaction before incrementing `last_seq` and building `bill_no`.
11. **No PG-Only Query Builders**: Never use Knex `.onConflict()` or PostgreSQL-specific SQL (`DISTINCT ON`, `ILIKE`, non-portable `RETURNING` clauses) in shared repositories or seeders; use explicit transaction-scoped upsert helpers compatible with both `pg` and `oracledb`.

### C.2 Entity-Relationship Diagram

```mermaid
erDiagram
    app_user ||--o{ user_role_link : holds
    app_user ||--o{ shop_store : owns
    app_user ||--o| driver_profile : registers
    app_user ||--o| cust_qr_token : has
    shop_store ||--o{ shop_tier_cfg : defines
    shop_store ||--o{ shop_cust_tier : assigns
    app_user ||--o{ shop_cust_tier : earns
    shop_store ||--o{ shop_inventory : stocks
    global_catalog ||--o{ shop_inventory : enriches
    shop_store ||--o{ shop_inv_seq : sequences
    shop_store ||--o{ bill_doc : issues
    app_user ||--o{ bill_doc : buys
    bill_doc ||--o{ bill_line : contains
    shop_inventory ||--o{ bill_line : references
    bill_doc ||--o{ stock_resv : reserves
    shop_inventory ||--o{ stock_resv : locks
    bill_doc ||--o{ bill_payment : settles
    bill_doc ||--o| delivery_job : dispatches
    driver_profile ||--o{ driver_doc : submits
    driver_profile ||--o{ delivery_job : fulfills
    driver_profile ||--o{ driver_loc_ping : emits
    shop_store ||--o{ ws_order : places_or_receives
    ws_order ||--o{ ws_order_line : contains
    shop_inventory ||--o{ ws_order_line : references
```

### C.3 Table Specifications

| Table (`<=30c`) | Primary Key | Foreign Keys | Key Columns & Types | Constraints & Indexes |
| :--- | :--- | :--- | :--- | :--- |
| `app_user` | `id CHAR(36)` | — | `full_name VARCHAR(120)`, `phone_e164 VARCHAR(20)`, `email_addr VARCHAR(160)`, `city_code VARCHAR(60)`, `is_active SMALLINT`, `created_utc TIMESTAMP`, `updated_utc TIMESTAMP` | `uq_user_phone (phone_e164)`, `ck_user_act (is_active IN (0,1))` |
| `user_role_link` | `id CHAR(36)` | `user_id -> app_user(id)` | `user_id CHAR(36)`, `role_code VARCHAR(24)` (`customer`\|`shopkeeper`\|`driver`\|`wholesaler`\|`admin`), `is_active SMALLINT`, `created_utc TIMESTAMP` | `uq_user_role (user_id, role_code)`, `ck_role_code`, `ck_role_act` |
| `cust_qr_token` | `id CHAR(36)` | `user_id -> app_user(id)` | `user_id CHAR(36)`, `token_code VARCHAR(64)`, `is_active SMALLINT`, `rotated_utc TIMESTAMP` | `uq_qr_user (user_id)`, `uq_qr_token (token_code)`. Every seeded `customer`-role user holds an active `cust_qr_token`; `WP-3` also lazily issues one on first request if a newly granted `customer` user lacks one. |
| `shop_store` | `id CHAR(36)` | `owner_user_id -> app_user(id)` | `owner_user_id CHAR(36)`, `store_name VARCHAR(140)`, `store_kind VARCHAR(16)` (`retail`\|`wholesale`), `bill_cat VARCHAR(12)` (`local`\|`gst`), `gstin_code VARCHAR(15)`, `state_code CHAR(2)`, `fssai_code VARCHAR(14)`, `verify_state VARCHAR(16)`, `is_open SMALLINT`, `is_deliv_now SMALLINT`, `own_deliv_only SMALLINT`, `min_deliv_fee_paise BIGINT`, `min_order_paise BIGINT`, `city_code VARCHAR(60)`, `addr_line VARCHAR(240)`, `pincode VARCHAR(10)`, `lat_dec DECIMAL(9,6)`, `lng_dec DECIMAL(9,6)`, `created_utc TIMESTAMP`, `updated_utc TIMESTAMP` | `ck_shop_kind`, `ck_shop_bcat`, `ck_shop_open`, `ck_shop_deliv`, `ix_shop_geo (city_code, store_kind, is_open, lat_dec, lng_dec)`, `ix_shop_owner (owner_user_id)` |
| `shop_inv_seq` | `id CHAR(36)` | `shop_id -> shop_store(id)` | `shop_id CHAR(36)`, `fy_code VARCHAR(6)` (e.g. `2627`), `prefix_code VARCHAR(6)` (e.g. `VK`), `last_seq INT` | `uq_shop_fy (shop_id, fy_code)` — atomic per-shop per-FY consecutive `bill_no` (`<=16` chars, e.g. `VK2627/000001`) |
| `shop_tier_cfg` | `id CHAR(36)` | `shop_id -> shop_store(id)` | `shop_id CHAR(36)`, `tier_code VARCHAR(16)` (`bronze`..`platinum`), `tier_rank SMALLINT`, `min_spend_paise BIGINT`, `disc_bps INT`, `updated_utc TIMESTAMP` | `uq_shop_tier (shop_id, tier_code)`, `ck_tier_rank (1..5)`, `ck_disc_bps (0..5000)` |
| `shop_cust_tier` | `id CHAR(36)` | `shop_id -> shop_store(id)`, `cust_user_id -> app_user(id)` | `shop_id CHAR(36)`, `cust_user_id CHAR(36)`, `tier_code VARCHAR(16)`, `total_spend_paise BIGINT`, `points_bal INT`, `is_manual_ovrd SMALLINT`, `ovrd_reason VARCHAR(200)`, `updated_utc TIMESTAMP` | `uq_shop_cust (shop_id, cust_user_id)`, `ck_sct_ovrd (0\|1)` |
| `global_catalog` | `id CHAR(36)` | — | `barcode_ean VARCHAR(32)` (nullable), `item_name VARCHAR(160) NOT NULL`, `brand_name VARCHAR(120) NOT NULL`, `pack_qty VARCHAR(32) NOT NULL`, `pack_unit VARCHAR(24) NOT NULL`, `norm_name VARCHAR(160) NOT NULL`, `norm_brand VARCHAR(120) NOT NULL`, `norm_qty VARCHAR(32) NOT NULL`, `norm_unit VARCHAR(24) NOT NULL`, `verify_state VARCHAR(24) NOT NULL` (`ai_generated`\|`shopkeeper_confirmed`\|`admin_verified`), `category_code VARCHAR(48)`, `hsn_code VARCHAR(12)`, `gst_bps INT`, `fssai_code VARCHAR(14)`, `mfg_name VARCHAR(160)`, `cert_json TEXT`, `ingred_json TEXT`, `qual_evidence TEXT`, `source_ref VARCHAR(240)`, `ground_html TEXT` (nullable; not persisted until Google grounding terms verified), `enrich_src VARCHAR(24)`, `created_utc TIMESTAMP` | `uq_gcat_ean (barcode_ean)` (unique when non-null), `uq_gcat_norm (norm_brand, norm_name, norm_qty, norm_unit)`, `ck_gcat_vstate`, `ix_gcat_name (norm_name)`. Note: `TEXT` (`CLOB` on Oracle) columns never filtered/sorted/indexed. |
| `shop_inventory` | `id CHAR(36)` | `shop_id -> shop_store(id)`, `cat_item_id -> global_catalog(id)` | `shop_id CHAR(36)`, `cat_item_id CHAR(36)`, `mrp_paise BIGINT`, `sell_paise BIGINT`, `stock_qty INT`, `resv_qty INT DEFAULT 0`, `low_thresh INT`, `hsn_conf SMALLINT`, `gst_bps_ovrd INT`, `is_active SMALLINT`, `updated_utc TIMESTAMP` | `uq_inv_shop_cat (shop_id, cat_item_id)`, `ck_inv_mrp (>0)`, `ck_inv_sell (>0 AND <= mrp_paise)`, `ck_inv_stock (>=0)`, `ck_inv_resv (>=0)`, `ix_inv_shop (shop_id, is_active)` |
| `stock_resv` | `id CHAR(36)` | `bill_id -> bill_doc(id)`, `inv_item_id -> shop_inventory(id)` | `bill_id CHAR(36)`, `inv_item_id CHAR(36)`, `resv_qty INT`, `resv_state VARCHAR(16)` (`active`\|`committed`\|`released`\|`expired`), `expires_utc TIMESTAMP`, `created_utc TIMESTAMP` | `uq_sresv_line (bill_id, inv_item_id)`, `ix_sresv_exp (resv_state, expires_utc)` |
| `bill_doc` | `id CHAR(36)` | `shop_id -> shop_store(id)`, `cust_user_id -> app_user(id)` (NULLABLE) | `bill_no VARCHAR(16)` (per-shop FY sequence assigned by `shop_inv_seq`, NULL while `draft`/`submitted`), `bill_no_key VARCHAR(56)` (nullable single-column unique key set to `<shop_id>_<bill_no>` when `paid`, `NULL` prior to `paid` — avoids Oracle composite unique issues on nullable `bill_no`), `shop_id CHAR(36)`, `cust_user_id CHAR(36)` (nullable for walk-ins, linked later via phone/QR), `cust_phone VARCHAR(20)`, `bill_cat VARCHAR(12)` (`local`\|`gst`), `bill_state VARCHAR(20)` (`draft`\|`submitted`\|`verified`\|`payment_pending`\|`paid`\|`closed`\|`cancelled`), `fulfill_mode VARCHAR(16)`, `shop_gstin VARCHAR(15)`, `pos_state_code CHAR(2)`, `subtotal_paise BIGINT`, `disc_paise BIGINT`, `tier_disc_paise BIGINT`, `deliv_fee_paise BIGINT`, `taxable_paise BIGINT`, `cgst_paise BIGINT`, `sgst_paise BIGINT`, `igst_paise BIGINT`, `total_paise BIGINT`, `is_immutable SMALLINT`, `created_utc TIMESTAMP`, `paid_utc TIMESTAMP`, `closed_utc TIMESTAMP` | `uq_bill_no_key (bill_no_key)`, `ck_bill_state`, `ck_bill_immut (0\|1)`, `ck_bill_immut_st`, `tr_bill_term_guard`, `ix_bill_shop (shop_id, bill_state, created_utc)`, `ix_bill_cust (cust_user_id, created_utc)`, `ix_bill_phone (cust_phone)` |
| `bill_line` | `id CHAR(36)` | `bill_id -> bill_doc(id)`, `inv_item_id -> shop_inventory(id)` | `bill_id CHAR(36)`, `inv_item_id CHAR(36)`, `item_title VARCHAR(160)`, `pack_label VARCHAR(48)`, `hsn_code VARCHAR(12)`, `qty INT`, `unit_mrp_paise BIGINT`, `unit_sell_paise BIGINT`, `line_disc_paise BIGINT`, `gst_bps INT`, `taxable_paise BIGINT`, `cgst_paise BIGINT`, `sgst_paise BIGINT`, `igst_paise BIGINT`, `line_tot_paise BIGINT` | `ck_bline_qty (qty > 0)`, `ix_bline_bill (bill_id)` |
| `bill_payment` | `id CHAR(36)` | `bill_id -> bill_doc(id)` | `bill_id CHAR(36)`, `provider_code VARCHAR(24)` (`manual_confirm`\|`mock`), `pay_method VARCHAR(16)` (`upi_qr`\|`cash`\|`online`), `pay_state VARCHAR(16)` (`pending`\|`captured`\|`failed`\|`expired`), `amount_paise BIGINT`, `qr_payload VARCHAR(255)`, `txn_ref VARCHAR(80)`, `conf_by_user_id CHAR(36)`, `expires_utc TIMESTAMP`, `captured_utc TIMESTAMP` | `ix_bpay_bill (bill_id, pay_state)` |
| `driver_profile` | `id CHAR(36)` | `user_id -> app_user(id)` | `user_id CHAR(36)`, `veh_kind VARCHAR(24)`, `veh_reg_no VARCHAR(24)`, `kyc_state VARCHAR(16)` (`pending`\|`approved`\|`rejected`), `is_approved SMALLINT`, `is_online SMALLINT`, `last_lat DECIMAL(9,6)`, `last_lng DECIMAL(9,6)`, `last_ping_utc TIMESTAMP`, `reviewed_by CHAR(36)`, `review_note VARCHAR(240)` | `uq_drv_user (user_id)`, `ck_drv_kyc`, `ck_drv_online (is_online = 0 OR is_approved = 1)`, `ix_drv_geo (is_online, is_approved, last_lat, last_lng)`. **Expiry is derived at request time from `driver_doc.expires_utc`.** |
| `driver_doc` | `id CHAR(36)` | `driver_id -> driver_profile(id)` | `driver_id CHAR(36)`, `doc_kind VARCHAR(20)` (`dl`\|`rc`\|`insurance`\|`pan_mask`\|`aadhaar_mask`), `masked_ref VARCHAR(32)`, `obj_key VARCHAR(240)`, `expires_utc TIMESTAMP`, `verify_state VARCHAR(16)`, `uploaded_utc TIMESTAMP` | `ix_ddoc_drv (driver_id, doc_kind)` |
| `delivery_job` | `id CHAR(36)` | `bill_id -> bill_doc(id)`, `shop_id -> shop_store(id)`, `driver_id -> driver_profile(id)` | `bill_id CHAR(36)`, `shop_id CHAR(36)`, `driver_id CHAR(36)`, `deliv_mode VARCHAR(12)` (`own`\|`platform`), `deliv_state VARCHAR(20)`, `fee_paise BIGINT`, `eta_utc TIMESTAMP`, `max_due_utc TIMESTAMP`, `drop_lat DECIMAL(9,6)`, `drop_lng DECIMAL(9,6)`, `drop_addr VARCHAR(240)`, `assigned_utc TIMESTAMP`, `picked_utc TIMESTAMP`, `delivered_utc TIMESTAMP` | `uq_djob_bill (bill_id)`, `ix_djob_state (deliv_state, deliv_mode)`, `ix_djob_drv (driver_id, deliv_state)` |
| `driver_loc_ping` | `id CHAR(36)` | `driver_id -> driver_profile(id)`, `deliv_job_id -> delivery_job(id)` | `driver_id CHAR(36)`, `deliv_job_id CHAR(36)`, `lat_dec DECIMAL(9,6)`, `lng_dec DECIMAL(9,6)`, `ping_utc TIMESTAMP` | `ix_dloc_job (deliv_job_id, ping_utc)` |
| `ws_order` | `id CHAR(36)` | `buyer_shop_id -> shop_store(id)`, `ws_shop_id -> shop_store(id)` | `order_no VARCHAR(16)`, `buyer_shop_id CHAR(36)`, `ws_shop_id CHAR(36)`, `ws_state VARCHAR(20)`, `subtotal_paise BIGINT`, `gst_paise BIGINT`, `total_paise BIGINT`, `created_utc TIMESTAMP`, `updated_utc TIMESTAMP` | `uq_wso_no (order_no)`, `ix_wso_ws (ws_shop_id, ws_state)`, `ix_wso_buyer (buyer_shop_id, created_utc)` |
| `ws_order_line` | `id CHAR(36)` | `ws_order_id -> ws_order(id)`, `inv_item_id -> shop_inventory(id)` | `ws_order_id CHAR(36)`, `inv_item_id CHAR(36)`, `item_title VARCHAR(160)`, `qty INT`, `unit_paise BIGINT`, `price_incl_tax SMALLINT`, `gst_bps INT`, `tax_paise BIGINT`, `line_tot_paise BIGINT` | `ck_ws_qty (qty > 0)`, `ck_ws_pincl (price_incl_tax IN (0,1))` |
| `audit_event` | `id CHAR(36)` | `actor_user_id -> app_user(id)` | `actor_user_id CHAR(36)`, `entity_kind VARCHAR(32)`, `entity_id CHAR(36)`, `action_code VARCHAR(40)` (incl. `stock-discrepancy`), `payload_json TEXT`, `created_utc TIMESTAMP` | `ix_audit_ent (entity_kind, entity_id, created_utc)` |

> Schema migrations are tracked by Knex's built-in migration tables (`knex_migrations` / `knex_migrations_lock`); no custom `schema_migr` table is created.

### C.4 Bill State Machine

```mermaid
stateDiagram-v2
    [*] --> draft: Customer cart or Shopkeeper walk-in bill
    draft --> submitted: Customer submits cart to shop
    draft --> verified: Shopkeeper builds walk-in bill
    draft --> cancelled: Customer/Shopkeeper cancels draft
    submitted --> verified: Shopkeeper verifies or edits items & discounts
    submitted --> cancelled: Customer/Shopkeeper cancels submitted cart
    verified --> payment_pending: Shopkeeper generates payment QR (reserves stock)
    verified --> cancelled: Cancelled before payment
    payment_pending --> verified: QR expired/cancelled without order cancel (releases reservation)
    payment_pending --> cancelled: Bill cancelled (releases active stock reservations)
    payment_pending --> paid: Shopkeeper ManualConfirm or verified callback (locks bill & decrements stock)
    paid --> closed: Pickup handed over or delivery completed
    closed --> [*]
    cancelled --> [*]
```

**Cancellation & Immutability Rules**:
- **`cancelled` is terminal**, reachable **only** from `draft`, `submitted`, `verified`, and `payment_pending` (never from `paid` or `closed`), and releases any active `stock_resv` reservations (`resv_state = 'released'`, decrements `shop_inventory.resv_qty`).
- Once `bill_state IN ('paid', 'closed')` (`is_immutable = 1`), `ck_bill_immut_st`, `tr_bill_term_guard`, and repository guards reject transitioning back to `cancelled` or earlier states, as well as any mutation to `bill_line` or monetary/tax fields of `bill_doc`.

---

## D. Onboarding Forms Benchmark (Comparable Indian Platforms)

### D.1 Customer Onboarding
Comparable platforms: **Blinkit / Swiggy Instamart / Zomato / Dukaan**.

| Field | Req / Opt | Why We Need It | Validation Rule | Comparable Platforms | Sources |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Mobile Number (+91) & OTP | Required | Primary identity, OTP login, walk-in store billing lookup | 10-digit Indian mobile `^[6-9]\d{9}$` + 6-digit OTP | Swiggy, Zomato, Blinkit, Dukaan | [Swiggy Partner](https://partner.swiggy.com/), [Blinkit Seller Hub](https://seller.blinkit.com/) |
| Full Name | Required | Delivery greeting, receipt display | 2–80 chars, trimmed | Swiggy, Zomato, Blinkit | — |
| Delivery Address + Pin/GPS | Required on order | Nearest-shop discovery, bounding-box & fee calculation | Valid lat/lng + pincode `^\d{6}$` | Swiggy, Zomato, Blinkit | — |
| Email | Optional | Backup receipt recovery | Standard RFC email | Zomato, Dukaan | — |

### D.2 Local Shopkeeper Onboarding
Comparable platforms: **Swiggy / Zomato / Blinkit Seller Hub / Dukaan / Vyapar / Khatabook**.

| Field | Req / Opt | Why We Need It | Validation Rule | Comparable Platforms | Sources |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Owner Mobile (+91 OTP) & Full Name | Required | Auth, primary signatory identity | `^[6-9]\d{9}$`, 2–80 chars | Swiggy, Zomato, Dukaan, Vyapar | [Swiggy Partner](https://partner.swiggy.com/), [Vyapar](https://vyaparapp.in/blog/gst-billing-software-guide/) |
| Shop Name, Category & Address + GPS | Required | Storefront listing, customer map & radius checks | Non-empty name, `lat_dec`/`lng_dec`, 6-digit PIN | Swiggy, Zomato, Blinkit, Dukaan | [Zomato Partner](https://www.zomato.com/partner-with-us), [Blinkit Seller](https://seller.blinkit.com/) |
| Bill Category (`local` vs `gst`) | Required (Admin verified) | Controls `local` (no GST) vs `gst` (GSTIN + CGST/SGST/IGST) | Enum `local` \| `gst` | Vyapar, Khatabook, Dukaan | [Vyapar](https://vyaparapp.in/), [Khatabook](https://khatabook.com/) |
| GSTIN (15-char) + State Code | Required if `gst`; Optional if `local` | Tax invoice printing & intra/inter-state split (`state_code = gstin[0..2]`) | `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$` | Blinkit, Swiggy, Zomato, Vyapar | [GST Portal](https://www.gst.gov.in/), [Blinkit](https://seller.blinkit.com/) |
| FSSAI License / Registration (14-digit) | Required for food/grocery shops | Statutory food safety compliance under FSS Act | `^\d{14}$` + expiry date >= today | Swiggy, Zomato, Blinkit | [FoSCoS FSSAI](https://foscos.fssai.gov.in/) |
| PAN (Proprietor/Business) | Required at verification | Tax compliance & entity name match | `^[A-Z]{5}[0-9]{4}[A-Z]$` (stored masked/encrypted) | Swiggy, Zomato, Blinkit | [Zomato](https://www.zomato.com/partner-with-us) |
| Bank Account / UPI VPA + Cancelled Cheque | Required for payouts | Payment settlement matching shop entity | Valid IFSC `^[A-Z]{4}0[A-Z0-9]{6}$` or UPI VPA | Swiggy, Zomato, Blinkit, Dukaan | [Swiggy](https://partner.swiggy.com/) |
| Min Home-Delivery Charge & Delivery Mode | Required | Fixed minimum delivery fee (`min_deliv_fee_paise`) | Integer paise `>= 0` | Dukaan, Swiggy | — |

### D.3 Delivery Driver Onboarding
Comparable platforms: **Rapido / Uber / Porter**.

| Field | Req / Opt | Why We Need It | Validation Rule | Comparable Platforms | Sources |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Mobile (+91 OTP), Full Name & Live Selfie | Required | Rider identity & anti-impersonation | `^[6-9]\d{9}$`, live camera photo | Rapido, Uber, Porter | [Rapido](https://www.rapido.bike/), [Porter](https://www.porter.in/driver-partner), [Uber Drive](https://www.uber.com/in/en/drive/) |
| Driving Licence (DL) Number, Expiry & Scan | Required | Legal authorization before going online | State DL format, `expires_utc > NOW_UTC` (checked at request time), front/back scan | Rapido, Uber, Porter | [Rapido](https://www.rapido.bike/), [Porter](https://www.porter.in/driver-partner) |
| Vehicle Registration Certificate (RC) & Type | Required | Confirms valid registered vehicle | Indian reg `^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$` | Rapido, Uber, Porter | [Uber](https://www.uber.com/in/en/drive/) |
| Vehicle Insurance Policy & Expiry | Required | Active motor cover | Policy doc + `expires_utc > NOW_UTC` | Rapido, Uber, Porter | [Porter](https://www.porter.in/driver-partner) |
| PUC Certificate | Optional / City-dependent | Emissions compliance | Valid expiry date | Rapido | [Rapido](https://www.rapido.bike/) |
| Identity KYC + PAN *(NO Aadhaar in v1)* | PAN optional/masked; **zero Aadhaar collected** | Payout TDS & basic identity verification without Aadhaar storage | `^[A-Z]{5}[0-9]{4}[A-Z]$` stored masked (`XX***1234X`) + live selfie (`dl`, `rc`, `insurance`, `selfie` suffice for drivers in v1) | Rapido, Uber, Porter *(Ook Mart omits Aadhaar in v1)* | [Uber Drive](https://www.uber.com/in/en/drive/), [Porter Driver Partner](https://porter.in/driver-partner) |
| Bank Account / UPI ID | Required | Driver payout settlement | Valid IFSC + account or UPI VPA | Rapido, Uber, Porter | [Porter](https://www.porter.in/driver-partner) |

### D.4 Wholesaler / Factory Onboarding
Comparable platforms: **Udaan / Jumbotail / IndiaMART**.

| Field | Req / Opt | Why We Need It | Validation Rule | Comparable Platforms | Sources |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Business Entity Name, Warehouse GPS & Contact | Required | B2B visibility to retail shopkeepers only | `store_kind='wholesale'`, `lat_dec`/`lng_dec` | Udaan, Jumbotail, IndiaMART | [Udaan](https://udaan.com/), [Jumbotail](https://www.jumbotail.com/), [IndiaMART](https://seller.indiamart.com/) |
| GSTIN (15-char) | Required | B2B GST invoicing & ITC | Valid 15-char GSTIN; `bill_cat='gst'` | Udaan, Jumbotail, IndiaMART | [Udaan](https://udaan.com/), [IndiaMART](https://seller.indiamart.com/) |
| Business PAN & Entity Proof | Required | B2B seller verification | Valid 10-char PAN + entity doc | Udaan, Jumbotail | [Jumbotail](https://www.jumbotail.com/) |
| FSSAI State/Central License | Required for food/FMCG | Food wholesale distribution tracking | 14-digit FSSAI + valid expiry | Udaan, Jumbotail | [FoSCoS FSSAI](https://foscos.fssai.gov.in/) |
| Bank Account & Cancelled Cheque | Required | B2B settlement payouts | Verified IFSC & beneficiary match | Udaan, Jumbotail | [Udaan](https://udaan.com/) |

### D.5 Legally Sensitive Data & Document Storage Rules
- **Aadhaar**: **Never** collect, store, or upload raw 12-digit Aadhaar numbers or Aadhaar images in v1 (`dl`, `rc`, `insurance`, `selfie` + masked PAN/bank suffice).
- **PAN & Bank Accounts**: Never return full values in list APIs; store masked display strings and encrypt sensitive fields at rest.
- **DL / RC / Insurance Scans**: Store in a **private non-webroot folder / private bucket** (`storage/private_docs/`, never in `public/` or `dist/`), served only via authenticated owner/admin check or short-lived signed URLs (`<= 60s`) with access logged in `audit_event`.
- **CA Review Note**: Composition-scheme "Bill of Supply" and e-Invoicing/IRN applicability are flagged as **CA review required**; do not claim statutory legal compliance anywhere in docs or UI.

---

## E. Seed and Test Data Plan (Dev-Only)

1. **Commands**:
   - `npm run db:seed`: Idempotent seed script (`scripts/seed.ts`).
   - `npm run db:reset`: Drops/clears dev data, runs migrations, runs `db:seed` (refuses unless `NODE_ENV=development` and `ALLOW_DEV_SEED=true`).
2. **Production Hard Guard**:
   - Server startup fails fatally (`process.exit(1)`) if `NODE_ENV === 'production'` AND (`ALLOW_DEV_AUTH === 'true'` OR `ALLOW_DEV_SEED === 'true'` OR dev seed markers exist in DB).
3. **Seed Composition (Strictly Synthetic PII)**:
   - Fake contacts only (`+91 90000 00001..99`, `@ookmart.example.test`).
   - **1 Admin**, **12 Customers** (varying per-shop tiers + manual overrides), **8 Retail Shops** (open/closed, delivering/not delivering, `local` vs `gst`, fixed delivery charges), **3 Wholesalers/Factories** (`store_kind='wholesale'`), **6 Drivers** (approved online, approved offline, pending review, rejected, approved with expired `driver_doc.expires_utc` derived at request time, active assigned job), **~150 catalog products** with barcodes/HSN/GST rates & per-shop inventory (healthy, low-stock, `0`-stock), **stock reservations**, **bills in every state** (`draft`..`closed`) & both categories (`local`/`gst`), **deliveries in every status**, and **wholesale orders** (with `price_incl_tax`).
4. **Dev Quick Login Switcher, Fixed OTP (`123456`), Synthetic Phone SMS Guard, `docs/TEST_ACCOUNTS.md`, and `MockGeminiEnricher`**:
   - Dev accounts use seeded synthetic phone range `+919000000001..+919000000099`. In `WP-3`, the OTP dispatcher MUST enforce an explicit guard blocking real SMS API calls to synthetic `+9190000000xx` seed numbers even if SMS provider keys exist in env.

---

## F. Google Ads Plan (AdMob Native Only)

### F.1 Platform Scope
- **AdMob ONLY on Capacitor Native Builds (`Capacitor.isNativePlatform() === true`)**.
- **Web Builds (`!Capacitor.isNativePlatform()`)**: **No AdSense.** `<AdSlot />` renders `null` (nothing) on web.
- **Pre-WP-11 Verification Gate**: Before starting `WP-11`, verify that the selected Capacitor AdMob plugin (e.g. `@capacitor-community/admob`) officially supports the installed Capacitor version (`^8.6.0` in `package.json`), or isolate a native plugin wrapper matching Capacitor 8.

### F.2 Official Google AdMob Test IDs & Config
- **Rule**: Real AdMob Unit IDs come exclusively from env config (`VITE_ADMOB_ANDROID_BANNER_ID`, `VITE_ADMOB_IOS_BANNER_ID`), never committed. Never click live ads during dev/testing.
- **Official Google Test Ad Unit IDs (Dev/Test)**:
  - Android Fixed Banner: `ca-app-pub-3940256099942544/6300978111` (Adaptive: `ca-app-pub-3940256099942544/9214589741`)
  - iOS Fixed Banner: `ca-app-pub-3940256099942544/2934735716` (Adaptive: `ca-app-pub-3940256099942544/2435281174`)
  - Reference: [AdMob Android Test Ads](https://developers.google.com/admob/android/test-ads), [AdMob iOS Test Ads](https://developers.google.com/admob/ios/test-ads).

### F.3 Reusable `<AdSlot />` Component & Rules
- Config-driven `<AdSlot slotKey />` with `enabled` switch, `slots` map, and `paymentSuccessSlotCount` (default `3`).
- **Allowed Placements ONLY**:
  1. **Customer Home (`Discover`)**: **1** slot (`home_banner`).
  2. **Payment-Success Page (`PaymentSuccess`)**: **3** slots (configurable default `3`).
- **Strict Exclusions**: Never render on Payment QR screen, Bill Verification screens, or Shopkeeper / Driver / Wholesaler / Admin dashboards.
- **UX Rules**: Label every loaded ad `"Advertisement"`; enforce >= `24px` separation from receipt & action buttons; load asynchronously *after* receipt renders; collapse to `null` (zero height) if no ad loads or on web.

### F.4 Consent Flow, Privacy Policy Text & Store Disclosures
- Integrate **Google UMP SDK** (`ConsentInformation.update` → `loadAndShowConsentFormIfRequired` → `MobileAds.initialize()` only after `canRequestAds()`) plus India DPDP itemized notice & consent withdrawal in Profile settings.
- Privacy Policy clause & Google Play Data Safety / Apple App Store Privacy Nutrition Label notes cover Advertising ID/IDFA, IP-based approximate location, ad interactions, and diagnostics collected by Google Mobile Ads SDK ([Play Data Disclosure](https://developers.google.com/admob/android/play-data-disclosure)).

---

## G. Ordered Work Packages

> **Architectural Decision for Owner (Do Not Execute Without Decision)**: `expo-app/` currently wraps the Vite web server in a `react-native-webview` and duplicates native GPS handling alongside Capacitor (`android/`, `ios/`). Should `expo-app/` be removed in favor of Capacitor-only native builds, or kept as a lightweight preview wrapper? **Do not delete `expo-app/` until owner decides.**

| Pkg | Title | Goal | Primary Files Touched | Risk & Mitigation | Verification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **WP-0** *(Done)* | **Tooling, TS Fixes & Server Skeleton** | Fix 4 TS errors, standalone Node+TS API server + Vite `/api` proxy, `GET /api/health`, CORS allowlist from env + prod guard, `.env.example`, remove hardcoded key, untrack `wemart.sqlite*`. | `server/index.ts`, `vite.config.ts`, `tsconfig.json`, `.env.example`, `.gitignore`, `server/qualityEnrichment.ts`, `src/components/customer/MultiShopCart.tsx` | **Risk**: Breaking Vite dev proxy. **Mitigation**: Test standalone server + `vite build` + `curl /api/health`. | Verified (`npx tsc --noEmit`, `npm run build`, `npm start`, `npm run dev`, direct + proxied API checks, prod CORS fail-fast check). |
| **WP-0b** *(Done)* | **Modularize `src/App.tsx` by Role & Add Router** | Split `src/App.tsx` into `src/app/`, `src/roles/{customer,shopkeeper,driver,wholesaler}/`, `src/shared/` (all files `<= 297` lines) + `HashRouter` URLs & `AuthGuard` placeholder with **zero behaviour change**. | `src/App.tsx`, `src/app/*`, `src/roles/*`, `src/shared/*`, `docs/ARCHITECTURE.md`, `docs/DEAD_CODE.md`, `tests/smoke/*` | **Risk**: Subtle UI state regression during extraction or routing. **Mitigation**: Exact UI/CSS parity + Playwright visual snapshots & deep-link tests across all 4 roles. | Verified (`npx tsc --noEmit`, `npm run build`, `npm run test:smoke` — 6/6 specs + 22 screenshots pass). |
| **WP-1** *(Done; Oracle verification pending owner setup)* | **Oracle-Portable DB Layer, Migrations & Oracle Verification Setup** | Configure Knex (`pg` locally, pool `<= 20`, UTC session + parsers), `columnHelpers.ts`, `rowMapper.ts`, 6 domain migrations (`up`/`down`), repository interfaces + `BaseRepo`/`UserRepo`/`ShopRepo`, `oracleReservedWords.ts`, and `verify-oracle.ts` (`node-oracledb` Thin mode — **pending owner setup**). | `server/db/*`, `server/repositories/*`, `scripts/migrate.ts`, `scripts/verify-oracle.ts`, `tests/db/*`, `.env.example` | **Risk**: Oracle reserved words, `>30c` names, nullable composite uniques, or TZ drift. **Mitigation**: Automated PostgreSQL catalog schema lint, constraint checks, rollback test, and `TZ=UTC`/`TZ=Asia/Kolkata` suite. | `npm run db:migrate`, `npm run test:db` (`6/6` pass: `up`/`down`/`up`, schema lint, constraints, rollback, repos, `TZ` parity); Oracle Thin step **pending owner setup**. |
| **WP-2** *(Done)* | **Dev Seed, Reset & Prod Startup Guard** | Idempotent transactional UUIDv5 seeders (`scripts/seed/*`: 1 admin, 12 customers, 8 retail shops, 3 wholesalers, 6 drivers w/ doc expiry coverage, 150 catalog SKUs, bills across all 7 states, deliveries across all 6 states, reservations, `stock-discrepancy` audit event, wholesale orders), `SeedCalculator` GST + tests, `db:reset`, `db:seed:verify`, `db:summary`, `docs/TEST_ACCOUNTS.md`, and hard `envGuard` prod startup refusal. | `server/config/envGuard.ts`, `server/index.ts`, `scripts/seed/*`, `scripts/seed.ts`, `scripts/reset-db.ts`, `scripts/seed-verify.ts`, `scripts/seed-summary.ts`, `tests/db/seed.test.ts`, `docs/TEST_ACCOUNTS.md`, `.env.example` | **Risk**: Dev seed/OTP running in prod. **Mitigation**: `envGuard` blocks `NODE_ENV=production` with dev flags or DB seed markers; verified by integration & subprocess tests. | Verified (`db:reset`, `db:seed` x2 idempotency, `db:seed:verify`, `db:summary`, `test:seed` `5/5`, `test:db` `6/6`). |
| **WP-3** *(Done; Oracle: pending)* | **Auth, Multi-Role RBAC, QR Token Endpoint & Dev Switcher** | **Verified (`D-3.1`)**: phone+OTP auth (`DevOtpProvider` fixed `123456` / prod SMS block on `+9190000000xx` seed numbers), migration `008_auth_and_tokens`, short-lived in-memory JWT + `HttpOnly` rotating refresh cookie (family revocation on reuse) + native RT, IP+phone rate limiting, canonical role codes (`customer`, `shopkeeper`, `driver`, `wholesaler`, `admin`), `/api/me/qr-token` lazy issuance & rotation, `requireAuth`/`requireRole`/`requireShopOwner` + route-auth coverage test, `AuthGuard`, 3-step `AuthPage`, dev-only quick login (`ALLOW_DEV_AUTH=true && NODE_ENV=development`), and `check:secrets`. | `server/routes/auth.ts`, `server/middleware/auth.ts`, `server/services/{auth,otp,token,otpProvider,rateLimiter}.ts`, `src/app/{authClient,AuthGuard,AppContext,routes}.ts*`, `src/shared/{AuthPage,LandingPage,AppModals,MobileHeader,MobileBottomNav}.tsx` | **Risk**: Auth bypass on role switch or token leak. **Mitigation**: Server validates `user_role_link` + reuses rotating family revocation outside rollback; `check:secrets` scans tracked/staged files. | Verified (`tsc`, `build`, `test:db` `6/6`, `test:seed` `5/5`, `test:api` `6/6`, `test:smoke` `8/8` on seeded `ookmart_test`, `check:secrets`). |
| **WP-4** *(Done; Oracle: pending)* | **Localization (`en` & `hi`) Foundation** | Lightweight typed `I18nProvider` (`en.json` & `hi.json`, 262 keys, `ook_locale` persistence + `navigator.language` detection + English fallback), INR/IST `Intl` formatters, EN/HI switcher in Landing, Auth, Customer Preferences, and Shopkeeper Profile, migrated auth/nav/customer-home/shop-detail/shopkeeper-dashboard/profile/add-product + toasts/errors, key-parity + raw-key unit tests (`test:i18n`), Hindi layout smoke test & screenshots, and `docs/I18N_REVIEW.md`. | `src/i18n/*`, `src/shared/*`, `src/app/AppShell.tsx`, `src/roles/{customer,shopkeeper}/*`, `tests/i18n/i18n.test.ts`, `docs/I18N_REVIEW.md` | **Risk**: Missing keys or Devanagari overflow. **Mitigation**: Automated parity & placeholder test + Playwright overflow/raw-key check + English fallback. | Verified (`tsc`, `build`, `test:i18n` `4/4`, `test:smoke` `9/9`, `check:secrets`). |
| **WP-5** *(Done; Oracle: pending)* | **Shops, Status Toggles, Per-Shop Inventory & Tiers** *(Ahead of Catalog/Gemini)* | **Verified (`D-5.1`..`D-5.3`)**: PostgreSQL public endpoints (`/api/public/config`, `/api/public/shops`, `/shops/:id`, `/shops/:id/inventory`, `/search`), wholesale invisibility (`store_kind='retail'`, `404` on wholesale IDs), server Haversine + ETA, shopkeeper status/fee/inventory/5-tier/customer-override + `HeuristicSuggestionProvider` (`POST /api/shop/tier-suggestions`) w/ `audit_event` logging, `/api/me/tiers`, scoped SSE `/api/events/stream` w/ 30s client polling fallback (`src/app/sseClient.ts`), removed Panipat clamp & `Product.shop_id` / `shop_id: 1` stopgaps, wired `CustomerShopDetail`, `CustomerLoyaltyView`, `ShopkeeperDashboard`, and `ShopCardsGrid`. | `server/services/{shopService,sseHub,suggestionProvider}.ts`, `server/routes/{publicShops,shopOwner,customerTiers,events}.ts`, `src/app/{sseClient,useGpsLocation,useAppEffects}.ts`, `src/data/shopDatabase.ts`, `src/roles/*` | **Risk**: Wholesale leak or customer cross-shop data exposure. **Mitigation**: Repo & route filters enforce `store_kind='retail'` and SSE scopes `tier.updated` strictly by `userId`/`ownedShopIds`. | Verified (`tsc`, `build`, `test:db` `6/6`, `test:seed` `5/5`, `test:api` `10/10`, `test:i18n` `4/4`, `test:smoke` `10/10`, `check:secrets`). |
| **WP-6** *(Done)* | **Global Catalog, Barcode/Match-Confirm & Server Gemini** | Normalized + `barcode_ean` matcher (`catalogNormalizer.ts`, `catalogMatcher.ts`) with **"Is this the product?"** match-then-confirm UI, server-side async enrichment (`enrichWorker.ts`: `MockEnricher` + `LiveGeminiEnricher`, `verify_state='ai_generated'`, `ground_html=null`), mandatory shopkeeper HSN/GST confirmation, and customer provenance + `Report inaccuracy`. | `server/db/migrations/009_catalog_enrich_job.ts`, `server/services/{catalogNormalizer.ts, catalogMatcher.ts, enrichWorker.ts}`, `server/routes/catalog.ts`, `src/roles/shopkeeper/components/AddProductModal.tsx`, `src/roles/customer/components/ProductQualityModal.tsx` | **Risk**: Duplicate catalog entries or unconfirmed GST/HSN. **Mitigation**: Normalized unique `norm_key` + barcode index + explicit match/create confirm & mandatory HSN/GST confirm before `shop_inventory` activation. | `normalizer.test.ts` (40+ pairs), `catalog.test.ts` (4/4: barcode hit, norm/fuzzy confirm, mock worker + HSN confirm, provenance & report), `smoke.spec.ts` WP-6 E2E. |
| **WP-7a** *(Done; Oracle: pending)* | **Billing Engine & Tests (Server Only)** | Integer paise billing engine (`server/services/billing/`): half-up inclusive GST back-calc (`CGST+SGST` w/ deterministic odd-paisa split to SGST vs `IGST` via `state_code`), tier-first then manual discount w/ largest-remainder pre-tax line allocation, `local` zero-tax mode, configurable delivery fee GST (`0%` default; **CA review required**; v1 delivery limited to shop's state — **CA review required**), gapless FY invoice series (`<=16` chars, `forUpdate()`), strict vs walk-in stock reservation + sweeper, `PaymentProvider` (`ManualConfirm` + dev `Mock`, NPCI `upi://pay` payload), `cust_address`, `upi_vpa`, and immutable `paid`/`closed` lock. | `server/db/migrations/010_billing_and_addresses.ts`, `server/services/billing/*`, `server/routes/{bills,addresses}.ts`, `tests/billing/*` | **Risk**: Rounding drift, concurrency seq gap, or oversell race. **Mitigation**: Pure integer property tests, concurrent `forUpdate()` invoice stress test (50 payments / 3 shops), and DB triggers blocking direct SQL mutation of `paid` bills/lines. | `test:billing` `5/5`, `test:api` `18/18`, `test:db` `6/6`, `test:seed` `5/5`. |
| **WP-7b** *(Done; Oracle: pending)* | **Shopkeeper POS UI & Local QR Rendering** | Live shopkeeper KPIs (`todayPaidSales`, pending carts, low stock, recent bills w/ honest empty state), POS inventory search & barcode/QR scanner (`@capacitor-mlkit/barcode-scanning@^8` native + web `getUserMedia`/`jsqr` + manual fallback; native scanner untested on physical device), local offline SVG QR rendering (`LocalQrCode`, removed `api.qrserver.com` stopgap), customer lookup, debounced `POST /api/bills/preview` (`local` vs `gst`), HSN quick-confirm banner, incoming cart diff/verify/reject queue, and masked `upiVpa` settings w/ manual-verify disclosure. | `src/roles/shopkeeper/{pages,components}/*`, `src/shared/{LocalQrCode,QrScannerModal}.tsx`, `src/roles/customer/components/CustomerQrModal.tsx`, `src/data/billingApi.ts` | **Risk**: Camera permissions fallback. **Mitigation**: Clean manual customer-ID/mobile input alongside camera QR scan. | `test:smoke` WP-7b test (POS w/ mocked scanner, verify/reject queue, offline local QR, Hindi POS), `test:i18n` `4/4`. |
| **WP-7c** *(Done; Oracle: pending)* | **Customer Cart Flow** | Server-backed per-shop customer cart (`MultiShopCart` + `AddressPickerSection` w/ saved `cust_address` + map/GPS pin), `POST /api/bills/preview` (zero client totals/tax math), closed-shop & delivery-min blockers, `CustomerShopDetailPage` closed-store guard, removed `customerStore.createOrder`/`DEFAULT_ORDERS`/`AppModals` SQLite demo checkout, live SSE (`bill:submitted`/`bill:updated`/`bill:payment_pending`/`bill:paid`), `OrderHistoryView` 7-state tracking + shopkeeper-edit diff/ack + cancel (`draft`/`submitted`/`verified`). | `src/roles/customer/pages/{MultiShopCart,OrderHistoryView,CustomerShopDetailPage}.tsx`, `src/roles/customer/components/{AddressPickerSection,CheckoutSummaryCard,ShopCartGroupCard}.tsx`, `src/app/{sseClient,useAppEffects,AppContext,MainRoleRoutes}.ts*`, `src/data/customerStore.ts`, `src/shared/AppModals.tsx` | **Risk**: Stale client totals or closed-shop bypass. **Mitigation**: Server computes all totals; closed/min-order blocked in UI & server. | `test:smoke` Test 13 (server cart + address + submit -> shopkeeper edit/verify -> customer ack/cancel + closed-shop + Hindi), `test:i18n` `4/4`, `test:api` `18/18`. |
| **WP-7d** *(Done; Oracle: pending)* | **Payment (`PaymentProvider`), Receipt & Sales Ledger** | `ShopkeeperPaymentModal` (NPCI `upi://pay` QR w/ countdown, Regenerate, Copy link, exact amount confirm w/ UTR, Cash option, double-click guard), customer read-only `CustomerPaymentModal` (no mark-paid control), `PaymentSuccessReceiptModal` (`.printable-receipt` `@media print`, Web Share/Clipboard, `local` zero-GST vs `gst` Tax Invoice CGST+SGST/IGST, empty `<section data-ad-slot-placeholder="wp-11">` >=24px below receipt), `DigitalBillsView` synced w/ 50-bill read-only offline cache cleared on `logout()`, and `ShopkeeperSalesLedger` read-only ledger w/ date/category filters. | `src/roles/customer/{components/{CustomerPaymentModal,PaymentSuccessReceiptModal}.tsx,pages/DigitalBillsView.tsx}`, `src/roles/shopkeeper/components/{ShopkeeperPaymentModal,ShopkeeperSalesLedger}.tsx`, `src/roles/shopkeeper/pages/ShopkeeperDashboardPage.tsx`, `src/data/customerStore.ts`, `src/app/AppContext.tsx`, `src/index.css` | **Risk**: Customer marking own bill paid, offline cache leak, or GST shown on `local` bills. **Mitigation**: Customer mark-paid `403`, cache capped at 50 & wiped on logout, `receipt.test.ts` + E2E verify strict `local` vs `gst` rendering. | `test:billing` `7/7`, `test:smoke` Test 14 (QR -> read-only pay -> UTR confirm -> stock decrement -> GST receipt, ledger filter, Hindi, cache purge on logout), `test:api` `18/18`. |
| **WP-8a** *(Done; Oracle: pending)* | **Partner Onboarding, Document Storage & Admin Portal** | Re-verified official Indian onboarding pages; migration `011` (`shop_doc`, `user_role_link.pend_activ`, `app_state`/`is_susp` w/ `aadhaar_mask` removed); offline GSTIN/PAN/IFSC/FSSAI/DL/RC validators + zero-Aadhaar block; magic-byte `LocalPrivateStorage` (5 MB max, owner/admin streamed `no-store` + `doc.download` audit); `OnboardingPortalPage` multi-step wizards; `admin:create` bootstrap CLI; `AdminDashboardPage` review/approve/suspend/moderation/audit; request-time driver gating + `sweepExpiredDrivers`. | `server/db/migrations/011_onboarding_docs_and_admin.ts`, `server/services/onboarding/*`, `server/routes/{onboarding,admin,driverStatus}.ts`, `scripts/admin-create.ts`, `src/roles/{onboarding,admin}/*` | **Risk**: Expired/unapproved driver or hidden shop leak. **Mitigation**: Server derives `expires_utc > NOW_UTC` on every status toggle, `requireShopOwner` blocks unapproved/suspended stores, and pending roles activate only on admin approve. | `test:api` (`23/23`), `test:smoke` (`15/15`), `test:db` (`6/6`), `test:seed` (`5/5`), `test:i18n` (`4/4`). |
| **WP-8b** | **Delivery Dispatch** | Shop `own` delivery (shopkeeper ETA) vs `platform` driver broadcast to nearest online approved drivers (max 1 day), atomic first-accept lock, AI ETA. | `server/services/dispatchService.ts`, `server/routes/delivery.ts` | **Risk**: Two drivers claiming same job. **Mitigation**: Atomic conditional `UPDATE` returning affected row count `=== 1`. | Concurrency test: 2 drivers accept simultaneously -> 1 succeeds, 1 gets `409 Conflict`. |
| **WP-8c** | **Live Delivery Tracking (Foreground + Wake-Lock)** | Driver active route map with **foreground GPS + screen wake-lock** during active job, live GPS pings to server, customer live tracking map & ETA updates. *(Background GPS tracking is a later package.)* | `src/DeliveryRouteMap.tsx`, `src/modules/customer/OrderTrackingMap.tsx` | **Risk**: Battery/screen sleep stopping foreground GPS. **Mitigation**: Enable Web/Capacitor KeepAwake only while `delivery_job` is active and release on complete. | Live SSE location ping test from driver -> visible on customer order map. |
| **WP-9** | **Wholesalers (`type='wholesale'`) & Shopkeeper Restocking** | Filter `store_kind='wholesale'` away from customers, Wholesaler Dashboard, Shopkeeper Wholesalers section, B2B cart/order with `price_incl_tax` support & GST invoicing. | `server/routes/wholesale.ts`, `src/modules/wholesaler/*`, `src/modules/shopkeeper/WholesalersView.tsx` | **Risk**: Customer viewing wholesale shop. **Mitigation**: Repo/route guards filter `store_kind='retail'` for customers and return `403` on B2B routes. | API test: customer blocked from wholesale shop; shopkeeper places B2B order -> wholesaler fulfills. |
| **WP-10** | **Smart Cart AI, Forecasting & Multi-Role Maps** | Real city-wide Smart Cart optimizer over `shop_inventory` + `global_catalog`, inventory depletion forecasts, shared Leaflet map view for all 5 roles. | `server/services/smartCartService.ts`, `src/modules/customer/SmartAiBasket.tsx`, `src/modules/shared/RoleMapView.tsx` | **Risk**: Price mismatch at checkout. **Mitigation**: Checkout re-prices from live `shop_inventory`. | Optimizer unit tests + map renders cleanly for all 5 roles. |
| **WP-11** | **Google AdMob (`AdSlot`), Consent & Disclosures** | Verify AdMob plugin compatibility with Capacitor `^8.6.0`, implement native-only `<AdSlot>` (web returns `null`), 1 home + 3 payment-success slots, UMP consent flow, receipt-first async render & error collapse. | `src/config/ads.ts`, `src/components/ads/AdSlot.tsx`, `src/modules/privacy/ConsentModal.tsx` | **Risk**: Plugin incompatibility with Capacitor 8 or ads on forbidden screens. **Mitigation**: Pre-check plugin version first; strict route/role allowlist. | Component tests verify `null` on web, 1 home + 3 payment-success on native, 0 on QR/POS/dashboards. |
| **WP-12** | **End-to-End QA, Offline Cache Polish & Docs** | Full automated integration/E2E suite across all 5 roles, offline read-only bill cache validation, docs cleanup. | `tests/*`, `README.md` | **Risk**: Cross-role regressions. **Mitigation**: Full CI test run + `tsc --noEmit` + `vite build`. | All tests green, 0 TS errors, clean production build. |
| **WP-13+** | **Later Packages (Post-v1)** | Real Payment Gateway integration (Razorpay/UPI webhook), Background Driver Location Tracking, CA-approved Composition / e-Invoicing extensions. | — | Deferred intentionally beyond v1. | — |
