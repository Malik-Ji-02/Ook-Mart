# Change Request 1 — Master Tracker & Preflight Inventory

> **Starting Git State**: Branch `audit-and-plan` at `e18dac6` (`tag: wp12-final`, synced with `origin/main` & `origin/audit-and-plan`).
> **Latest Milestone Tags**: `wp9-complete`, `wp10-complete`, `wp11-complete`, `wp12-complete`, `wp12-final`.
> **Oracle Status**: Pending (`ORACLE_*` unset in `.env`).

---

## 1. Change Request 1 Items (P1 – P7)

| Item | Package | Summary | Status | Commit / Tag |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **P2** | Dedicated Admin Web Dashboard (`/admin/`, separate Vite entry, excluded from native bundle, 12 modules) | Done (`cr1-p2`) | `cr1-p2` |
| **2** | **P1** | Password Login, Signup/Reset OTP proofs, Policy, Lockout, Derived Seed Credentials, Remove Dev/Quick Login & Switch-Account | Done (`cr1-p1`) | `cr1-p1` |
| **3** | **P3** | Customer Delivery vs Visit Store vs Services segmented control, `isDeliverable`, per-shop delivery radius & sorting | Done (`cr1-p3`) | `cr1-p3` |
| **4** | **P3** | Customer Profile: move Grocery Planner to Smart Cart, vertical full-width account routes, persistent profile icon, Help & Complaints across roles + Admin inbox | Done (`cr1-p3`) | `cr1-p3` |
| **5** | **P3** | Remove floating `"Your local shopping assistant"` FAB button, modal, dead code & i18n keys | Done (`cr1-p3`) | `cr1-p3` |
| **6** | **P3** | Remove customer-facing `"Awaiting merchant HSN confirmation"` warning; provisional tax calc + shopkeeper verify-time HSN lock | Done (`cr1-p3`) | `cr1-p3` |
| **7** | **P4** | Split Shopkeeper Dashboard (analytics only) & Orders (5-state tabs, live SSE badge, edit rules) | Done (`cr1-p4`) | `cr1-p4` |
| **8** | **P4** | Shopkeeper bottom navigation (`Dashboard \| Orders \| Create bill \| Catalogue \| Store`), Order detail (`/shopkeeper/orders/:id`) | Done (`cr1-p4`) | `cr1-p4` |
| **9** | **P4** | Shopkeeper Bill History (`/shopkeeper/orders/history`, CSV export) & 3-step Create Bill wizard (QR, Mobile, Raw bill; Cash w/ change & Online QR) | Done (`cr1-p4`) | `cr1-p4` |
| **10** | **P5** | Catalogue & Services (`Products \| Services` tabs, `sells_products`/`offers_services`, ~20 `service_category` rows, `shop_profession`, `shop_service`, customer Services & Request Service) | Done (`cr1-p5`) | `cr1-p5` |
| **11** | **P6** | Profiles & Map (view/edit forms, reusable Leaflet pin picker w/ 3/day audit, single source of truth fields for Customer, Shopkeeper, Driver, Wholesaler, Admin override) | Done (`cr1-p6`) | `cr1-p6` |

---

## 2. Preflight Code & File Map (Part 0.2)

1. **Demo & Quick-Login Buttons / Endpoint**:
   - `server/routes/auth.ts:176-190` (`POST /api/dev/login`)
   - `src/app/authClient.ts:219` (`devLoginApi`)
   - `src/app/AppContext.tsx:114` (calls `devLoginApi`)
   - `src/shared/LandingPage.tsx:90` (`.landing-role-chips` quick-login portal)
   - `src/shared/AuthPage.tsx` (demo login / role quick-entry controls)
   - `src/shared/AppModals.tsx:64-95` (`Switch account` quick-switch modal)
2. **Delivery & Visit-Store Buttons on Customer Home**:
   - `src/roles/customer/pages/CustomerDiscoverPage.tsx:58-65` (`.segmented` toggle using `t('discover.modeDelivery')` / `t('discover.modeVisit')`)
3. **Profile Page Scrolling Button Strip**:
   - `src/roles/customer/pages/CustomerProfileView.tsx:110-150` (`ProfileTab` horizontal scrolling `overflowX: 'auto'` tab strip: `Loyalty | Bills | Orders | Planner | Preferences | Support`)
4. **Grocery Planner on Profile Page**:
   - `src/roles/customer/pages/CustomerProfileView.tsx:11,22,155` (`HouseholdPlannerView` rendered inside `activeTab === 'Planner'`)
   - `src/roles/customer/pages/HouseholdPlannerView.tsx`
   - `src/app/MainRoleRoutes.tsx:14,140` (`/customer/lists`)
5. **Floating Shopping-Assistant Button & Popup**:
   - `src/app/AppShell.tsx:62` (`<button className="assistant-fab" onClick={() => setModal('Your local shopping assistant')}>`)
   - `src/shared/AppModals.tsx:214-224` (`modal === 'Your local shopping assistant'`)
   - `src/index.css` / `src/mobile.css` (`.assistant-fab*` CSS rules)
6. **`"Awaiting merchant HSN confirmation"` Warning**:
   - `src/i18n/en.json:439` / `src/i18n/hi.json:439` (`cart.hsnUnconfirmedBlock`)
   - `src/roles/customer/pages/MultiShopCart.tsx` (customer cart blocker using `hsnUnconfirmedBlock`)
7. **Shopkeeper Dashboard (Currently Merged Dashboard + Orders)**:
   - `src/roles/shopkeeper/pages/ShopkeeperDashboardPage.tsx` (single page combining overview metrics, incoming cart queue, recent orders, POS builder, ledger, deliveries, restock, wholesale, map, and controls tabs)
   - `src/app/MainRoleRoutes.tsx:176-179` (`/shopkeeper/{dashboard,orders,catalogue,search}` all render `ShopkeeperDashboardPage`)
8. **Store Profile Page**:
   - `src/roles/shopkeeper/pages/ShopkeeperProfilePage.tsx`
9. **`"Switch Business Role / Account"` & `"Welcome & Login Portal"` Controls**:
   - `src/roles/shopkeeper/pages/ShopkeeperProfilePage.tsx:104-120`
   - `src/roles/driver/pages/DriverProfilePage.tsx:156-172`
   - `src/roles/driver/pages/DriverDispatchPage.tsx:263` (`Switch role`)
   - `src/roles/wholesaler/pages/WholesalerProfilePage.tsx:99-115`
   - `src/shared/DesktopSidebar.tsx:19,63` (`Switch account`)
   - `src/shared/AppModals.tsx:63-95` (`Switch account` modal)
