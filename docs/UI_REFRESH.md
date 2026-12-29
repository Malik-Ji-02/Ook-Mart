# UI Refresh 1 — Defect Tracker & Visual Inspection Log

> **Branch**: `audit-and-plan` (starting from `5c65580`, tag `cr2-p8`)
> **Oracle Status**: Pending (`ORACLE_*` unset in `.env`)

---

## 1. Reported Defects (D1 – D8)

| ID | Package | Defect | Status | Root Cause | Before Screenshot | After Screenshot | Guarding Test |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **D1** | **U2** | Shopkeeper "Edit Product & Photo" modal transparent over blurred page, unstyled inputs/buttons, labels running into values, `GST (bps) 500` | Fixed | `ShopkeeperInventoryEditModal.tsx` used `.modal-card`, `.modal-head`, `.icon-btn`, `.stack` (zero CSS rules), raw `<input>`/`<button>`, and `GST (bps)`. | `docs/screens/ui-p2/before-d1-edit-modal.png` | `docs/screens/ui-p2/after-d1-edit-modal.png` | `test:ui-audit` (`U2 Modals (R6 + D1 390px)`) |
| **D2** | **U4** | Wholesale "Create Wholesale Bill" borderless inputs/selects, bare `0` qty, bottom CTA hidden behind nav, single-page form with jargon | Fixed | `WholesalerCreateBillPage.tsx` rebuilt as a 3-step wizard (`Items -> Buyer -> Payment`) using `src/ui/` `PageHeader`, `Stepper`, `Card`, `TextField`, `NumberField`, `RadioCards`, `StickyActionBar`, and `QrScannerModal`, with zero `OOKBIZ:`/raw jargon and header/footer contrast + 44px hit-area fixes. | `docs/screens/ui-p4/before-d2-wholesaler-create-bill.png` | `docs/screens/ui-p4/after-d2-wholesaler-create-bill.png` | `test:ui-audit` (`U4 Create-Bill Wizards`) + `test:propagation` |
| **D3** | **U5** | Wholesale dashboard shows plain text lines (`Total Revenue ₹0 / B2B Orders 0`) with no cards or CR2 P4 charts | Reproduced | `WholesalerDashboardPage.tsx` uses `.kpi-grid` / `.card` (zero CSS rules) and lacks CR2 P4 breakdown KPIs and SVG charts. | `docs/screens/ui-p0/before-d3-d5-wholesaler-dashboard.png` | Pending U5 | Pending U5 (`test:ui-audit` + `smoke.spec.ts`) |
| **D4** | **U5** | Wholesale catalogue stuck on `"Loading wholesale catalogue…"` on failure/hang | Reproduced | `WholesalerCataloguePage.tsx:90` swallows `fetchWholesalerDashboardApi()` errors in `catch {}` and never leaves `if (!data) return ...` loading state; no 15s timeout or Retry `ErrorState`. | `docs/screens/ui-p0/before-d4-wholesaler-catalogue.png` | Pending U5 | Pending U5 (hanging request -> `ErrorState` test) |
| **D5** | **U3** | Shopkeeper and wholesaler pages show customer-only header chrome (`Store location`, `20–30 min`, `Search for milk...`, offers icon, GPS banner) | Fixed | `MobileHeader.tsx` now renders a compact business topbar (`Ook Mart` + store/console pill + bell + avatar) for `shopkeeper`/`wholesaler`/`admin`, hiding location, `20–30 min`, customer search, ruler, QR, and GPS banner. | `docs/screens/ui-p3/before-d5-wholesaler-header.png` | `docs/screens/ui-p3/after-d5-wholesaler-header.png` | `test:ui-audit` (`U3 Role Shells & Business Header`) |
| **D6** | **U5** | Product cards all show the same large shelf stock photo placeholder dominating the card | Reproduced | `resolveProductPhotoSrc` falls back to Unsplash shelf stock photo `photo-1542838132-92c53300491e` (`145px` tall) when no uploaded product photo exists. | `docs/screens/ui-p0/before-d6-d8-shopkeeper-catalogue.png` | Pending U5 | Pending U5 (`test:ui-audit` R10 + `smoke.spec.ts`) |
| **D7** | **U1, U3, U4** | Buttons across the app have missing/uneven padding, `<44px` hit areas, cramped rows, and buttons touching card edges | Reproduced | `@layer base` strips button border/padding; ad-hoc inline styles and raw `<button>` tags lack shared `Button` / `ButtonRow` / spacing tokens. | `docs/screens/ui-p0/before-d6-d8-shopkeeper-catalogue.png` | Pending U3/U4 | Pending U3/U7 (`test:ui-audit` R3/R4) |
| **D8** | **U5** | Shopkeeper catalogue chip row wraps into uneven lines | Reproduced | `ShopkeeperCataloguePage.tsx` uses a wrapping flex row of uneven-width `.outline`/`.primary` buttons instead of a segmented `Products | Services` control + 2-column tool tile grid. | `docs/screens/ui-p0/before-d6-d8-shopkeeper-catalogue.png` | Pending U5 | Pending U5 (`smoke.spec.ts`) |

---

## 2. Part 0 Visual Inspection (`390x844` Before Screenshots)

- `before-d1-edit-modal.png`: Transparent overlay over blurred product cards; `"Edit Product & Photo"` and `✕` sit unaligned on the left; `"Selling Price (₹)105.28"`, `"MRP (₹)112.00"`, and `"GST (bps)500"` have no input borders and run directly into values; `Close` and `Save Changes` float over the bottom bar.
- `before-d2-wholesaler-create-bill.png`: Customer header (`Model Town, Panipat`, `20–30 min`, `Search for milk...`, `Enable Live GPS Location`) pushes content down; inputs (`Scan OOKBIZ:...`, `Walk-in buyer name`) and selects (`Counter Tax Bill (syncs to buyer Purchases)`) have no border or padding; quantity `0` inputs float bare on the right; the bottom submit bar is clipped below the bottom navigation.
- `before-d3-d5-wholesaler-dashboard.png`: Same customer header chrome above `"Bharat Wholesale Traders"`; KPI metrics render as unstyled stacked text (`Total Revenue ₹0`, `B2B Orders 0`) with no cards or charts.
- `before-d4-wholesaler-catalogue.png`: Customer header chrome above `"Wholesale Catalogue"`; product cards show unstyled text blocks, and `WholesalerCataloguePage` has no error/retry/timeout handling if the API hangs.
- `before-d6-d8-shopkeeper-catalogue.png`: Customer header + GPS banner above `"Your product catalogue"`; uneven 3-row button/chip wrapping (`Products (25)`, `Services`, `Restock Suggestions (28-Day Sales)`, `Wholesalers`, `Buy Goods`, `Live Role-Scoped Map`); duplicate `"Your product catalogue"` subheading; large green placeholder image on cards.

---

## 3. Package Progress & Modal Inventory (Populated in U2–U7)

- **Part 0 (`ui-p0`)**: CSS inventory (`src/index.css` 31 KB, `src/mobile.css` 90 KB, `src/admin/admin.css` 3.8 KB), `check:css-classes` (`75` undefined classes), `check:ui` (`93` files / `1530` occurrences), `test:ui-audit` baseline captured across all 5 roles.
- **U1 (`ui-p1`)**: Built `src/ui/tokens.css`, `src/ui/components.css`, `Button`, `FormControls`, `Overlay`, `Display`, `src/ui/index.ts`, `docs/UI_COMPONENTS.md`, dev-only `/dev/ui-gallery`, `tests/ui/uiComponents.test.ts` (`3/3`), and verified `/dev/ui-gallery` passes `test:ui-audit` R1–R10 (`0` violations at `360x740` & `390x844`).
- **U2 (`ui-p2`) — Modal Inventory & Visual Inspection**:
  - Migrated all 12 modal/drawer files to `src/ui/` `Modal`, `Drawer`, and `ConfirmDialog`: `ShopkeeperInventoryEditModal.tsx` (D1), `AddProductModal.tsx`, `ShopkeeperPaymentModal.tsx`, `WholesalerCataloguePage.tsx` (inline Edit modal), `CustomerPaymentModal.tsx`, `CustomerQrModal.tsx`, `PaymentSuccessReceiptModal.tsx`, `ProductQualityModal.tsx`, `QrScannerModal.tsx`, `ConsentModal.tsx`, `AdminApplicationDetailModal.tsx` (`Drawer`), `AdminConfirmModal.tsx`, and `AppModals.tsx`.
  - **D1 Before (`before-d1-edit-modal.png`) -> After (`after-d1-edit-modal.png`, intended style)**: White rounded sheet/panel over dimmed backdrop (`z-index: 2000`), `Edit product` title + `✕` close button cleanly aligned, bordered product summary card, 96px product photo placeholder + `Change photo` button, bordered `44px+` inputs with `₹` prefix, zero `bps` jargon, and sticky footer with `Close` and `Save Changes` inside the panel. Zero `"other"` differences.
- **U3 (`ui-p3`) — Role Shells, Headers & GPS Banner (`D5`)**:
  - `MobileHeader.tsx` hides customer location bar, `20–30 min` delivery window, customer search input, distance ruler, QR pass, and GPS banner for `shopkeeper`, `wholesaler`, and `admin`, replacing them with `.ui-business-header-pill`.
  - Customer GPS banner now has an accessible dismiss button (`ook_gps_dismissed_until`, 7-day persistence in `localStorage`), and driver GPS banner renders only on `Route`.
  - Added safe bottom-nav clearance to `main` (`calc(var(--nav-h) + var(--space-8) + env(safe-area-inset-bottom, 0px))`) and flex-wrap/gap to `.ui-row-between`.
  - **D5 Before (`before-d5-wholesaler-header.png`) -> After (`after-d5-wholesaler-header.png`, `after-d5-shopkeeper-header.png`, intended style)**: Customer chrome removed completely on business roles; fixed inline-flex ellipsis on `.ui-business-header-pill` (`inline-block` + `132px` max-width) after visual inspection. Zero `"other"` differences.
- **U4 (`ui-p4`) — 3-Step Wholesale Create-Bill Wizard (`D2`) & Global Contrast/Hit-Target Fixes**:
  - Rebuilt `WholesalerCreateBillPage.tsx` into a 3-step wizard (`1. Items`, `2. Buyer`, `3. Payment`) with `PageHeader`, `Stepper`, `Card`, `TextField`, `NumberField`, `RadioCards`, `StickyActionBar`, and `QrScannerModal`, removing `OOKBIZ:` and `"Raw Walk-in"` jargon.
  - Fixed header button hit targets (`44x44px` on `.mobile-wordmark`, `.mobile-header-actions > button`) and WCAG AA color contrast on `.mobile-avatar`, `.mobile-bottom-nav button small`, `.footer-brand`, and `.breadcrumb`.
  - **D2 Before (`before-d2-wholesaler-create-bill.png`) -> After (`after-d2-wholesaler-create-bill.png`, intended style)**: Bordered 44px+ search and quantity fields, clean SKU cards, 3-step stepper (`1. Items`, `2. Buyer`, `3. Payment`), sticky bottom action bar clearing `.mobile-bottom-nav`. Fixed duplicate `1. 1.` stepper prefix and wrapped SKU quantity alignment after inspecting the initial screenshot. Zero `"other"` differences.
