# Dead, Unused, and Hidden Code Inventory (WP-0b Stage A)

Per the WP-0b rule (*do not delete dead code or change behavior during extraction*), all unused state, hidden chrome, and duplicate navigation targets preserved during the `src/App.tsx` split are catalogued here for cleanup in later work packages.

## 1. Unused State in `src/app/AppContext.tsx`
- `preference` / `setPreference` (`useState('Balanced value')`) — initialized and exported on context; never read or updated by any component.
- `compared` / `setCompared` (`useState(false)`) — initialized and exported on context; never read or updated by any component.
- `ordered` / `setOrdered` (`useState(false)`) — `setOrdered(true)` is called once in `src/shared/AppModals.tsx` (`Your basket` demo order handler); `ordered` itself is never read anywhere.
- `currentShops` — computed as `shops.length ? shops : getNearbyShops(defaultPanipatLocation)` and exported on context; never consumed by any component.

## 2. Globally Hidden Desktop Chrome
- `src/shared/DesktopSidebar.tsx` (`aside.sidebar`) and `src/shared/DesktopTopbar.tsx` (`header.topbar`) — always mounted inside `.app`, but hidden on all viewports by `src/mobile.css:35` (`.sidebar, .topbar { display: none !important; }`).

## 3. Duplicate / No-op Navigation Targets in `src/shared/MobileBottomNav.tsx`
- For `role === 'Shopkeeper'` and `role === 'Wholesale Shopkeeper'`, the bottom nav defines:
  - `Dashboard` -> `target: 'Discover'`
  - `Orders` -> `target: 'Discover'` (duplicate target of `Dashboard`)
  - `Catalogue` -> `target: 'Nearby shops'` (also falls through `page !== 'Account'` into the same dashboard component as `Discover` in `src/app/AppShell.tsx`)
  - `Store` -> `target: 'Account'`
- In `src/shared/MobileBottomNav.tsx`, the branch checking `if (target === 'Distance Calculator')` is never reached because no bottom nav item currently sets `target` to `'Distance Calculator'` (Distance Calculator is opened from `MobileHeader.tsx`, `DeliveryLocationModal.tsx`, and `CustomerDiscoverPage.tsx`).
- **Updated in WP-3 / WP-5 / WP-6**: Role keys are now canonical (`shopkeeper`, `wholesaler`, `driver`, `customer`, `admin`); unused context helpers (`preference`, `compared`, `ordered`, `currentShops`) remain untouched until WP-10 cleanup.
- **Updated in WP-7c / WP-7d**: `AppModals.tsx` `"Your basket"` SQLite demo checkout (`saveOrderToDatabase`), `customerStore.createOrder`, `DEFAULT_ORDERS`, `DEFAULT_BILLS`, and mock `saveBill` are retired cleanly. `ordered` in `AppContext.tsx` now has zero remaining callers and will be removed cleanly in final cleanup (`WP-12`).
- **Superseded in WP-6 (retained for legacy SQLite isolation only)**: `server/qualityEnrichment.js` and legacy SQLite handlers inside `server/apiMiddleware.js` / `server/db.ts` (`404` in production) are unused by any frontend route and scheduled for removal in `WP-12`.
- **Retired in UI Refresh (`U2`–`U7`)**: Old `.modal-card`, `.modal-head`, `.icon-btn`, and unstyled modal wrappers in all 12 modal/drawer files were replaced by `src/ui/Overlay.tsx` (`Modal`, `Drawer`, `ConfirmDialog`), and customer shelf stock photo fallback (`photo-1542838132-92c53300491e`) in `src/shared/media.ts` was replaced by an inline neutral SVG placeholder (`NEUTRAL_PRODUCT_SVG`) + `.ui-monogram-thumb`.
