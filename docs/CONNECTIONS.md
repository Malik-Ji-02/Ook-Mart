# Cross-Profile Connection Matrix (`docs/CONNECTIONS.md`)

> Audited in **CR2 Part 0** by inspecting code paths and running multi-context / multi-actor tests against PostgreSQL (`ookmart_test`).
> Status values: `connected` (verified end-to-end live + reload), `broken` (fails live propagation or visibility rules today; target fix package noted), `missing` (feature/event not yet implemented; target package noted).

---

## 1. Shopkeeper Actions

| Action | Performed By | DB Change | Who Must See It & Where | Mechanism | Status | Proving Test |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Open / closed toggle | Shopkeeper | `shop_store.is_open` | Customer Home, Nearby, Shop Detail, Cart (`Delivery` drops; `Visit store` shows Closed) | SSE `shop.status` + `useLiveResource` | **connected** (`computeShopEligibility` + `ShopCardsGrid` + `useLiveResource`) | `tests/propagation/propagation.spec.ts` |
| Delivering-now toggle | Shopkeeper | `shop_store.is_deliv_now` | Customer `Delivery` list (drops when off, returns when on), Shop Detail, Cart checkout | SSE `shop.status` + `useLiveResource` | **connected** (`ShopCardsGrid` filters `isDelivNow` in Delivery mode; `emitPublicRetail`) | `tests/propagation/propagation.spec.ts` |
| Delivery radius / min order / min delivery fee | Shopkeeper | `shop_store.deliv_rad_m`, `min_order_paise`, `min_deliv_fee_paise` | Customer `Delivery` list (`isDeliverable`), Shop Detail, Cart preview & submit | SSE `shop.status` + refetch | **connected** (`useAppEffects` refetches on `shop.status` + `focus`) | `tests/propagation/propagation.spec.ts` |
| Inventory price, MRP, stock & active changes | Shopkeeper | `shop_inventory` (`sell_paise`, `mrp_paise`, `stock_qty`, `is_active`) | Customer Shop Detail, Search, Cart; Admin Shop Inspect | SSE `inventory.updated` + `useLiveResource` | **connected** (`useLiveResource` + `Cache-Control: no-store`) | `tests/propagation/propagation.spec.ts` |
| Product added or removed | Shopkeeper | `shop_inventory` insert / `is_active=0` | Customer Shop Detail, Search; Admin Shop Inspect | SSE `inventory.updated` | **connected** (`useLiveResource` + `emitPublicRetail`) | `tests/propagation/propagation.spec.ts` |
| Tier configuration & manual tier override | Shopkeeper | `shop_tier_cfg`, `cust_shop_tier` | Customer Loyalty/Rewards, Cart discount preview | SSE `tier.updated` + refetch | **connected** (SSE `tier.updated` wired in `tests/api/shops.test.ts` + `useAppEffects`) | `tests/api/shops.test.ts` |
| Location pin change | Shopkeeper | `shop_store.lat_dec`, `lng_dec` | Customer distance/deliverability, Buy goods, Admin map | SSE `shop.status` + refetch | **connected** (`ProfileService` emits `shop.status` via `emitPublicRetail`) | `tests/api/propagation.test.ts` |
| Profile & opening-hours edits | Shopkeeper | `shop_store.store_name`, `addr_line`, etc. | Customer Shop Detail, Nearby, Admin Shop Detail | SSE `shop.status` + refetch | **connected** (`ProfileService.updateStoreProfile` emits `shop.status`) | `tests/api/propagation.test.ts` |
| UPI ID change | Shopkeeper | `shop_store.upi_vpa` | Payment QR payload (`upi://pay?pa=...`) | Server read on `payment-qr` | **connected** (Read fresh from DB on `POST /api/shop/bills/:id/payment-qr`) | `test:api` (`billing.test.ts`) |
| Services added, edited or removed | Shopkeeper | `shop_store.offers_services`, `shop_service` | Customer `/customer/services` | SSE `services.updated` + `useLiveResource` | **connected** (`ShopServicesService` emits `services.updated`) | `tests/api/propagation.test.ts` |
| Order state changes (verify, reject, payment QR, paid, closed) | Shopkeeper | `bill_doc.bill_state`, `bill_no`, `stock_resv` | Customer Orders & Digital Bills | SSE `bill:updated`, `bill:payment_pending`, `bill:paid` | **connected** (Verified in `smoke.spec.ts` Test 13 & 14; add 2-context propagation test) | `test:propagation` |

---

## 2. Customer Actions

| Action | Performed By | DB Change | Who Must See It & Where | Mechanism | Status | Proving Test |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Cart submitted | Customer | `bill_doc.bill_state = 'submitted'` | Shopkeeper Orders (`Submitted` tab + badge + Dashboard alert) | SSE `bill:submitted` | **connected** | `test:propagation` |
| Cart cancelled | Customer | `bill_doc.bill_state = 'cancelled'` | Shopkeeper Orders (`Cancelled` tab, removes from `Submitted`) | SSE `bill:updated` | **connected** | `test:propagation` |
| Service request submitted / cancelled | Customer | `service_request` | Shopkeeper Catalogue -> Services (`Incoming Service Requests`) | SSE `service_request.updated` | **connected** (`ShopServicesService` emits `service_request.updated`) | `tests/api/propagation.test.ts` |
| Address change | Customer | `cust_address` | Customer Cart delivery address selector | Refetch on Cart mount | **connected** | `test:api` (`billing.test.ts`) |
| Complaint submitted & admin reply | Customer / Admin | `support_ticket` | Admin Complaints inbox; User Help & Complaints list | SSE `ticket.updated` + refetch | **connected** (`adminConsole` & support routes emit `ticket.updated`) | `tests/api/propagation.test.ts` |

---

## 3. Admin Actions

| Action | Performed By | DB Change | Who Must See It & Where | Mechanism | Status | Proving Test |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Approve shop, wholesaler, or driver | Admin | `shop_store.verify_state` / `driver_profile.is_approved` + `user_role_link.is_active=1` | Applicant status screen, role switcher, Customer lists (retail), Buy goods (wholesale), Driver dispatch | SSE `onboarding.updated` + `requireAuth` DB check | **connected** (`adminConsole` emits `onboarding.updated` + `shop.status`) | `tests/api/propagation.test.ts` |
| Reject application | Admin | `verify_state='rejected'`, `review_note` | Applicant status screen | SSE `onboarding.updated` | **connected** (`adminConsole` emits `onboarding.updated`) | `tests/api/propagation.test.ts` |
| Suspend / unsuspend user | Admin | `app_user.is_active=0/1`, `sessions_valid_after` | Target user's API calls (`401`/`403`), SSE closed immediately | `requireAuth` DB check + `sseHub.closeUser` | **connected** (`cr2P1AuthAdmin.test.ts` + `SseHub.closeUserConnections`) | `tests/api/cr2P1AuthAdmin.test.ts` |
| Suspend / unsuspend shop or wholesaler | Admin | `shop_store.is_susp=1/0` | Customer lists, Search, Map, Cart payment blocked, Shopkeeper sees `"Your shop is suspended"`, Buy goods | Shared `computeShopEligibility` + SSE `shop.status` | **connected** (`BillService`/`BillPaymentService` 409 + banner + `emitPublicRetail`) | `tests/propagation/propagation.spec.ts` |
| Suspend / unsuspend driver | Admin | `driver_profile.is_approved=0` / `is_online=0` | Driver forced offline, no offers | `DriverStatusService` + SSE `driver.status` | **connected** (API forces offline + `onboarding.updated`) | `tests/api/deliveryDispatch.test.ts` |
| Force password reset | Admin | `user_credential.must_set_pw=1`, `sessions_valid_after`, revoke refresh | Target user blocked immediately (`401`), SSE closed, OTP reset clears state | `requireAuth` + `sseHub.closeUser` | **connected** (`AdminUserService.forcePasswordReset` + `cancelForcedReset`) | `tests/api/cr2P1AuthAdmin.test.ts` |
| Add or remove a role | Admin | `user_role_link.is_active`, `sessions_valid_after` | Target user's API access & Profile role switcher | `requireAuth` + SSE `session.invalidated` | **connected** (`requireAuth` checks active `user_role_link` + `sessions_valid_after`) | `tests/api/cr2P1AuthAdmin.test.ts` |
| Edit compliance fields (bill_cat, gstin, state_code, fssai) | Admin | `shop_store.*` | Billing engine, Shopkeeper Store profile | SSE `shop.status` + DB read on bill preview/verify | **connected** (Billing reads DB + emits `shop.status`) | `tests/api/propagation.test.ts` |
| Override open or delivering status / edit shop location | Admin | `shop_store.is_open`, `is_deliv_now`, `lat_dec`, `lng_dec` | Customer lists, Map, Shopkeeper Dashboard | SSE `shop.status` | **connected** (`adminConsole` emits `shop.status` via `emitPublicRetail`) | `tests/propagation/propagation.spec.ts` |
| Catalog edits, merges & verification | Admin | `global_catalog.*` | Shopkeeper & Customer search/catalog | SSE `catalog.updated` | **connected** (`adminConsole` emits `catalog.updated`) | `tests/api/propagation.test.ts` |
| Platform settings changes | Admin | `platform_setting` | `/api/public/config`, browse/delivery radius defaults, AdSlot switches | DB read per request + SSE `config.updated` | **connected** (`GET /api/public/config` reads DB settings + emits `config.updated`) | `tests/api/propagation.test.ts` |
| Cancel unpaid bill | Admin | `bill_doc.bill_state='cancelled'`, release `stock_resv` | Customer & Shopkeeper order views | SSE `bill:updated` + `inventory.updated` | **connected** (`adminConsole` emits `bill:updated` + `inventory.updated`) | `tests/api/propagation.test.ts` |

---

## 4. Wholesaler, Buying & Driver Actions

| Action | Performed By | DB Change | Who Must See It & Where | Mechanism | Status | Proving Test |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Wholesale catalogue change | Wholesaler | `shop_inventory` (`shop_id=wsShopId`) | Shopkeeper Buy Goods / Wholesalers tab | SSE `wholesale:updated` | **connected** (`WholesaleOwnerService.updateCatalogueItem` emits `wholesale:updated` + `useLiveResource`) | `tests/api/cr2P6WholesalerCat.test.ts` |
| Wholesale order placed / accepted / rejected / dispatched / delivered / paid | Wholesaler / Shopkeeper | `ws_order`, `ws_order_line`, `shop_inventory` (on accept/deliver/counter) | Wholesaler Orders & Shopkeeper My Purchases (`raw` isolated) | SSE `wholesale:updated` + `inventory.updated` | **connected** (`applyWholesaleStockCreditInTrx` auto-stocks `qty * retail_units_per_unit`; `raw` excluded from `listBuyerOrders`) | `tests/api/cr2P4Wholesaler.test.ts`, `tests/api/cr2P5WholesalerBill.test.ts`, `tests/api/cr2P7BuyGoods.test.ts` |
| Driver online / offline | Driver | `driver_profile.is_online` | Dispatch eligibility & Admin Drivers list | DB read on dispatch | **connected** | `test:api` (`deliveryDispatch.test.ts`) |
| Driver offer accepted / delivered | Driver | `delivery_job.deliv_state`, `bill_doc` | Shopkeeper Order Detail & Customer Tracking | SSE `delivery:updated` | **connected** (Verified in `smoke.spec.ts` Test 28) | `test:propagation` |
| Driver location ping | Driver | `driver_loc_ping` | Customer Tracking & Shopkeeper Order Detail (never Admin) | SSE `delivery:location` | **connected** (Verified in `liveTracking.test.ts`) | `test:api` |

### Customer home banners

| Source | Event | Consumers |
| --- | --- | --- |
| Admin banner create, edit, reorder, settings, delete and schedule sweeper | `banner:changed` | Customer home refetches `GET /api/public/banners` |
