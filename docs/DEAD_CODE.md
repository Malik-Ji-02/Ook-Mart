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
- `role === 'Retail Shopkeeper'` and `'Wholesaler / Distributor'` (referenced in `AppShell.tsx` `Account` switch and `ShopkeeperDashboardPage.tsx`) fall back to customer nav items in `MobileBottomNav.tsx` because `MobileBottomNav.tsx` only checks `'Shopkeeper' || 'Wholesale Shopkeeper'`.
