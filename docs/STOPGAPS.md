# WP-0 Stopgaps

Temporary stopgap code added during `WP-0` solely to fix TypeScript compilation without altering runtime behavior before the full domain work packages land. Each item must be removed in its designated work package.

| Location | Symbol / Field | Reason Added in WP-0 | Replaced & Removed In |
| :--- | :--- | :--- | :--- |
| [customerStore.ts](../src/data/customerStore.ts) | `customerStore.createOrder(...)` | `MultiShopCart.tsx` called `customerStore.createOrder(...)`, which did not exist (causing `tsc` error TS2339 and runtime checkout crash). Added minimal adapter delegating to `saveOrder`. | **WP-7c** (Customer cart flow submits carts/bills directly to server API instead of `localStorage`). |
| [shopDatabase.ts](../src/data/shopDatabase.ts) | `Product.shop_id?: number \| string` | `MultiShopCart.tsx` accessed `prod.shop_id`, which was missing from `Product` (causing `tsc` error TS2339). | **WP-5** (Shop inventory is separated cleanly into `ShopInventory` per `shop_id` distinct from `GlobalCatalog`). |
