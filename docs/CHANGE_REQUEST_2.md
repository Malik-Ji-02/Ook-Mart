# Change Request 2 — Master Tracker, Root Causes & Evidence

> **Starting Git State**: Branch `audit-and-plan` at `ff83532` (`tag: cr1-p7`, synced with `origin/audit-and-plan` and `origin/main`).
> **Latest Milestone Tags**: `cr1-p1`, `cr1-p2`, `cr1-p3`, `cr1-p4`, `cr1-p5`, `cr1-p6`, `cr1-p7`.
> **Oracle Status**: Pending (`ORACLE_*` unset in `.env`).

---

## 1. Change Request 2 Items (P1 – P8)

| # | Package | Item | Status | Root Cause | Proving Tests | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **P1** | Login & auth forms: zero prefill on every visit & logout, proper `autoComplete`, no hardcoded phones in `src/` | Pending (reproduced) | `AppContext.applyAuthSession` sets `authPhone` from `session.user.phoneE164` and `logout()` never resets `authPhone` to `''`; `AuthPage.tsx` also lacked explicit `autoComplete` attributes, and `src/admin/AdminApp.tsx` / `en.json` / `hi.json` had sample phone strings. | `tests/api/cr2P1AuthAdmin.test.ts`, `tests/propagation/cr2Bugs.spec.ts` | Pending P1 fix |
| **2** | **P1** | Admin `"Confirm it's you"` single-password dialog (no autofill, throttled 5/15m) & working force password reset (`sessions_valid_after`, SSE close, "Reset pending", Cancel) | Pending (reproduced) | `AdminApp.tsx` modal mixed reason + password without `autoComplete="off"`, triggering password-manager autofill and running on non-destructive actions (`Toggle Open`); `forcePasswordReset` didn't invalidate existing stateless JWT access tokens, close SSE streams, or expose `Reset pending` / cancel state. | `tests/api/cr2P1AuthAdmin.test.ts`, `tests/propagation/cr2Bugs.spec.ts` | Pending P1 fix |
| **3** | **P1, P2** | Admin data accuracy audit + shop inspect inventory cards (24/page, exact DB counts) & full cross-profile SSE/API propagation (`delivering now`, suspend, approve, role removal, settings) | Pending (reproduced) | `AdminOpsService.getShopFullDetail` capped `limit(100)` without counts/card fields and `AdminPeopleSections` sliced to 12 `<li>`s; `ShopCardsGrid` never filtered `isDeliverable`/`isDelivNow` in `Delivery` mode; `requireAuth` had no `sessions_valid_after`/active-user DB check; `useLiveResource` + `Cache-Control: no-store` missing. | `tests/api/cr2P1AuthAdmin.test.ts`, `tests/propagation/propagation.spec.ts`, `tests/api/propagation.test.ts` | Pending P1/P2 fix |
| **4** | **P4** | Wholesaler Dashboard (analytics only, `GET /api/wholesale/analytics?range=today\|7d\|30d\|90d`, charts, honest empty states) | Pending | `MainRoleRoutes.tsx` maps all `/wholesaler/{dashboard,orders,catalogue,search}` routes to a single merged `WholesalerDashboardPage`. | — | Pending P4 |
| **5** | **P4** | Wholesaler Orders (5 tabs, live badge, buyer history/metrics, edit rules: counter/pickup only, 409 on delivery), Order Detail (`/wholesaler/orders/:id`), Bill History + CSV export (`/wholesaler/orders/history`) | Pending | Merged into `WholesalerDashboardPage`; lacks order detail route, history filters, CSV export, and per-kind edit locking. | — | Pending P4 |
| **6** | **P5** | Wholesaler Create Bill (`/wholesaler/create-bill`), Shopkeeper Business QR (`My business QR`, `POST /api/wholesale/buyer-lookup`), `order_kind` (`online\|counter\|raw`), Cash/UPI/Pay-later, shared purchase history & raw isolation | Pending | Not yet implemented; wholesale orders currently support only online retail-to-wholesale requests. | — | Pending P5 |
| **7** | **P6** | Wholesaler Catalogue (`/wholesaler/catalogue` cards/rows, Edit rules, `selling_unit`, `retail_units_per_unit`, `min_order_qty`, `enrichment-status`) | Pending | Merged into `WholesalerDashboardPage`; lacks selling-unit/pack conversion fields and full catalogue edit rules. | — | Pending P6 |
| **8** | **P6** | Wholesaler Store Profile (`/wholesaler/store` view/edit, full fields, Leaflet `MapPinPicker` 3/day audited, private docs, read-only compliance + "Request change") | Pending | `WholesalerProfilePage` only shows basic `StoreProfileEditor` without full B2B legal/hours/payment/delivery/document fields or view/edit unsaved-changes guard. | — | Pending P6 |
| **9** | **P3** | Hardened Product Photos (`sharp` re-encode, EXIF strip, 1000px main + 300px thumb webp, `/api/media/...` immutable, CSP, Admin Photo Moderation queue) & Shopkeeper Catalogue Edit rules | Pending | No photo upload/processing pipeline or `Edit` button + catalogue edit rules on inventory rows yet. | — | Pending P3 |
| **10** | **P7** | Shopkeeper Buy Goods (`/shopkeeper/buy-goods`: Browse sorted by distance, Cart per wholesaler, My Purchases) & automatic stocking (`delivered`/`handed_over`/`counter` -> qty × `retail_units_per_unit`, inactive `needs_price` on new items) | Pending | Currently uses manual `Add to My Stock` button in `ShopkeeperWholesalePanel` without per-wholesaler cart, automatic stocking, or `needs_price` inactive creation. | — | Pending P7 |

---

## 2. Part 0.4 — Bug Reproduction Log (Before Fixes)

Recorded per BUG-FIRST RULE via `tests/propagation/cr2Bugs.spec.ts` and `tests/api/cr2P1AuthAdmin.test.ts`:
1. **Prefilled login phone (`Item 1`)**: `AppContext.tsx:103` sets `authPhone` on login and `logout()` (`AppContext.tsx:123-140`) leaves `authPhone` populated when returning to `/auth`.
2. **Admin force reset (`Item 2`)**: `adminUserService.ts:199-215` revokes refresh tokens and nulls `pw_hash`, but existing JWT access tokens continue returning `200` on `/api/me`, SSE remains open, and there is no `Reset pending` or `Cancel forced reset` state.
3. **Admin identity dialog (`Item 2`)**: `AdminApp.tsx:162-191` renders two inputs (`reasonInput` + `reauthPw` without `autoComplete="off"` / unique name), and non-destructive actions like `Toggle Open` trigger the password prompt.
4. **Admin shop inspect inventory (`Item 3`)**: `AdminOpsService.getShopFullDetail` caps at `limit(100)` with no counts/cards/filters, and `AdminPeopleSections.tsx:164` slices to 12 `<li>` bullets.
5. **"Delivering now" toggle not affecting customer Delivery list (`Item 3`)**: `ShopCardsGrid.tsx:10-17` never filters out `isDeliverable === false` / `isDelivNow === false` / `isOpen === false` when `delivery === 'Delivery'`, and `useLiveResource` / `Cache-Control: no-store` is absent.
6. **Missing Wholesaler pages (`Items 4–8`)**: `MainRoleRoutes.tsx:260-264` routes `/wholesaler/dashboard`, `/wholesaler/orders`, `/wholesaler/catalogue`, and `/wholesaler/search` all to the single `WholesalerDashboardPage`.
