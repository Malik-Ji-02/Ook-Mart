---
description: Authoritative engineering, database, security, payment, GST, ads, localization, and workflow rules for Ook Mart.
---

# Ook Mart Workspace Rules

> Derived from `docs/PRODUCT_SPEC.md` and `docs/PLAN.md`. Follow these rules on every change.

## 1. Money, Server Authority & Payments
- **Money as Integer Paise**: Store and compute all monetary values as integer paise (`BIGINT` / `NUMBER(19,0)`, 1 INR = 100 paise). Store discount and GST rates as integer basis points (`*_bps`, e.g., `500` = 5.00%). Never store money as floats/`REAL`.
- **Server-Side Calculations**: All bill totals, line subtotals, discount allocations, GST tax breakups, stock checks/decrements, delivery fees, and tier calculations must run on the server and be covered by automated tests. Never trust client-sent totals.
- **Payment Authorization Rule**: Only a shopkeeper confirmation (`ManualConfirm`) or a verified payment-provider callback (`PaymentProvider`) may transition a bill to `paid` and lock it (`is_immutable = 1`). A customer must never be able to mark their own bill `paid`.
- **Stock Reservation & Walk-In Rule**: Reserve stock (with expiry) when a payment QR is created and release on expiry/cancel; decrement stock atomically on `paid`. Customer online orders enforce stock strictly. Shopkeeper walk-in bills must never fail on stale stock: record the sale, clamp `stock_qty` at `0`, and log a `stock-discrepancy` audit event.

## 2. GST & Invoice Rules
- **Inclusive Retail Pricing**: Retail prices (`sell_paise`, `mrp_paise`) are tax-inclusive; compute GST by back-calculation (`round(net_incl * gst_bps / (10000 + gst_bps))`).
- **Pre-Tax Line Discount**: Allocate bill/tier discounts per line before computing tax.
- **Tax Split & Wholesale Flag**: Store `state_code` (2 chars derived from GSTIN) on `shop_store` to compute `CGST + SGST` (intra-state) vs `IGST` (inter-state). Wholesale order lines (`ws_order_line`) carry `price_incl_tax` (`0/1`).
- **Invoice Numbering**: Use a per-shop, per-financial-year consecutive `bill_no` (`<= 16` characters).
- **Legal Disclaimer**: Composition-scheme Bill of Supply and e-Invoicing remain open items marked `CA review required`. Never claim statutory legal compliance in code, UI, or docs.

## 3. Oracle-Portable Database & Migration Rules
- **Query Builder & Pool**: Use Knex.js behind a typed repository/transaction layer (`pool.max <= 20`). Local dev uses PostgreSQL 18.3; production target is Oracle Autonomous Database via `node-oracledb` Thin mode.
- **Migrations Use Column Helpers Only**: All schema changes must go through numbered, idempotent migration files tracked in Knex's own migration tables (`knex_migrations` / `knex_migrations_lock`). Migrations must use only the centralized column helper functions (`id`, `money`, `bps`, `flag`, `utcTimestamp`, `latLng`, `bigText`) and never call raw column types directly or alter tables inside request handlers.
- **Row Mapping Layer**: All database values read from or written to queries/repositories must pass through the `server/db/` row mapping layer so PostgreSQL and Oracle return identical JS values (`number` for `BIGINT`/`DECIMAL` while throwing if a money value exceeds `Number.MAX_SAFE_INTEGER`, `boolean` for `0/1` flags, UTC ISO strings for timestamps, `NULL` for empty strings).
- **36-Char UUID IDs**: Every `id` (and foreign key referencing an `id`) is always a UUID of exactly 36 characters (`CHAR(36)`).
- **No Composite Unique Over Nullable Columns**: Never define a composite unique constraint that includes a nullable column (Oracle treats rows with identical non-null values and `NULL`s as duplicate violations); use a single nullable unique key column (e.g., `bill_no_key`) set only when finalized.
- **Oracle-Portability Constraints**:
  - Never use Oracle reserved words (`user`, `order`, `comment`, `level`, `size`, `date`, `time`, `status`, `type`, `number`, `role`, `online`, `offline`, `access`, `file`, `check`, `group`, `index`, `values`, `session`, etc.) as table, column, constraint, or index names.
  - Keep every identifier (table, column, constraint, index) `<= 30` characters.
  - Never rely on `''` vs `NULL` distinction (Oracle treats empty string as `NULL`).
  - Store timestamps in UTC (`*_utc`) configured cleanly on the DB driver and booleans as `0/1` integer with `CHECK (col IN (0, 1))`.
  - **Row-Level Invoice Sequence Lock**: `shop_inv_seq` increments MUST acquire a row-level lock (`SELECT ... FOR UPDATE`) inside the billing finalization transaction before incrementing `last_seq`.
  - **No `onConflict` or Engine-Specific SQL**: Never call Knex `.onConflict()` or PostgreSQL-only SQL (`DISTINCT ON`, `ILIKE`, non-portable `RETURNING`, etc.) in shared migrations, repositories, or seeders; use transaction-scoped repository upsert helpers compatible with both PostgreSQL and Oracle.
  - Never filter, sort, group, or index `TEXT` columns (they map to Oracle `CLOB`).
  - No PostGIS or engine-specific geo/FTS: store `lat_dec`/`lng_dec` (`DECIMAL(9,6)`), filter via SQL bounding box, compute Haversine in app code.
  - **One Transition Function Per State Machine**: Every stateful workflow (bills, onboarding applications, delivery dispatch jobs, wholesale orders) must route all status changes through a single server transition function with an explicit role permission table and audit logging.
  - **Private Uploaded Documents**: Shop and driver onboarding documents must be stored outside public static directories, validated by magic bytes, accessible strictly to the owning applicant and admins via audited authenticated downloads, and must **never collect Aadhaar numbers or images**.
  - **Driver Location Scoping & Purge**: Driver GPS coordinates are accepted and streamed only during active delivery states (`assigned` / `picked_up`) to the job's shopkeeper and customer, never exposed to admins, and purged after `DRIVER_PING_RETENTION_DAYS` (default 30).
  - Driver document expiry is derived at request time (`expires_utc > NOW_UTC`), not stored as a status.

## 4. Security, RBAC, Secrets & AI
- **No Secrets in Repo or Client**: Never commit API keys, passwords, or `.env` files, and never print secret values in logs or responses. Keep secrets exclusively in server-side env vars.
- **Auth & Ownership on Every Endpoint**: Require authentication, role checks, and resource ownership checks on every non-public API endpoint. Wholesalers (`store_kind = 'wholesale'`) are invisible to regular customers.
- **Prod Fail-Safe**: Refuse to start in `NODE_ENV=production` if dev auth/seed flags or seed data are present, or if `CORS_ALLOWED_ORIGINS` is unset.
- **SMS Seed Guard (`WP-3+`)**: Auth/OTP dispatchers must block real SMS API calls to synthetic seeded phone numbers (`+919000000001`..`+919000000099`) even if SMS provider credentials are present in the environment.
- **Gemini Server-Side Only**: Call Gemini only from server code. Catalog matching normalizes brand/name/qty/unit (`NOT NULL` columns) and checks `barcode_ean` / global catalog first (`"Is this the product?"` confirm step); shopkeeper confirms AI-suggested HSN/GST. `ground_html` stays `NULL` and unpersisted until Google Search grounding display terms are verified.

## 5. Ads, Localization & Code Structure
- **Ads (AdMob Only)**: Use Google AdMob only on Capacitor native builds via one config-driven `<AdSlot />` component (`1` on Customer Home, `3` configurable on Payment-Success). Render nothing (`null`) on Web. Never show ads on Payment QR, Bill Verification, or Shopkeeper/Driver/Wholesaler/Admin dashboards. Always label `"Advertisement"`, separate from receipts/buttons, load after receipt content, collapse on error, and follow UMP consent.
- **Localization**: Place all user-facing text in English (`en`) and Hindi (`hi`) localization files; avoid hardcoded UI copy in new/migrated screens.
- **File Size & Refactoring**: Keep source files concise and modular (target `<= 300` lines per file). Refactors must preserve behavior cleanly (no silent behavior changes).
- **Git & Scope Discipline**: Ignore `expo-app/` unless explicitly asked. Never alter `server/` during frontend-only refactors. Commit after each completed work package.

## 6. Communication & Verification Protocol
- **Autonomous Multi-Package Decisions**: In multi-package autonomous runs, resolve normal implementation and UX design choices directly and log each decision (decision, alternatives considered, rationale) in `docs/DECISIONS.md`. Stop and ask the user only for hard stop conditions: (a) a verification gate fails and two fix attempts do not solve it; (b) a secret, paid account, or external signup is required; (c) an operation would delete non-dev/test data, rewrite git history, force-push, or add a remote; (d) an unverified statutory legal or tax claim would be required; or (e) two project rules conflict directly.
- **Mandatory Task Report**: End every finished task with: (1) **what changed**, (2) **how to run it**, (3) **actual verification results** (never assumptions), (4) **what is untested**, and (5) **open questions**.
- **UI Design System (`src/ui/`)**: All new or modified modals, drawers, buttons, and form inputs must use `src/ui/` primitives (`Modal`, `Drawer`, `ConfirmDialog`, `Button`, `TextField`, `NumberField`, `SelectField`, `TextArea`, `Switch`, `Checkbox`) rather than ad-hoc `.modal-backdrop` overlays or unstyled `<input>`/`<select>`/`<button>`. Never display internal jargon (`bps`, `OOKBIZ:`, `Raw Walk-in`) in user-visible UI text. Every JSX `className` must have a matching CSS rule (`npm run check:css-classes`), and all screens must pass `npm run test:ui-audit` (`R1`–`R10` + `axe-core`).
