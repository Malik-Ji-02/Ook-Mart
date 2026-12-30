# Ook Mart — Manual QA & Verification Guide (`CR1-P7`)

## 1. Prerequisites & Dev Credentials
1. Ensure PostgreSQL is running and `.env` has `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET`, `OTP_HMAC_SECRET`, and `SEED_PASSWORD_SECRET` set.
2. Run migrations & idempotent seed (safe on `ookmart_dev`; **do not** run `db:reset` if you have manual test data):
   ```bash
   npm run db:migrate && npm run db:seed
   ```
3. Start the API + Vite dev server:
   ```bash
   npm run dev
   ```
4. Open `.local/test-credentials.md` (gitignored) to get the derived phone + password for any seeded account (`customer`, `shopkeeper`, `driver`, `wholesaler`, `admin`). In development (`ALLOW_DEV_AUTH=true`), the OTP for signup/forgot-password is `123456`.

---

## 2. Password Auth & Onboarding (`P1`)
- Visit `http://localhost:8443/#/landing`: verify only logo, tagline, **Log in**, and **Sign up** appear (no demo chips or quick-login buttons).
- Test **Sign up**: phone -> OTP `123456` -> name + password -> logs in as `customer`.
- Test **Log in**: enter a wrong password 5 times -> account locks for 15 minutes (`Incorrect phone number or password.`).
- Test **Forgot password**: phone -> OTP `123456` -> new password -> redirects to login and invalidates prior refresh tokens.

---

## 3. Customer Flow (`P3`, `P5`, `P6`)
1. Log in as a Customer (`+919000000011`).
2. **Home (`/#/customer/discover`)**: toggle **Delivery** vs **Visit Store** vs **Services**. Verify out-of-range shops show the visit-store badge in Delivery mode.
3. **Services (`/#/customer/services`)**: browse the 20 EN/HI service categories, filter by category/search, click **Request Service**, submit with address & time slot, and cancel a `requested` booking.
4. **Smart Cart & Grocery Planner (`/#/customer/smart-cart`)**: verify the floating assistant FAB is gone and Grocery Planner lives inside Smart Cart AI.
5. **Cart & Billing**: add items from a GST shop -> submit cart -> verify no `"Awaiting merchant HSN confirmation"` warning blocks the customer.
6. **Account (`/#/customer/account`)**: verify vertical full-width menu -> open **Preferences** to edit Full Name/Email (`PATCH /api/me/profile`), **Help & Complaints** to submit a support ticket, and **Security & Password** to change password.

---

## 4. Shopkeeper Flow (`P4`, `P5`, `P6`)
1. Log in as a Shopkeeper (`+919000000031`).
2. Verify the 5-tab bottom navigation: **Dashboard | Orders | Create bill | Catalogue | Store**.
3. **Dashboard (`/#/shopkeeper/dashboard`)**: switch **Today / 7 Days / 30 Days**, inspect server-computed KPIs, daily sales SVG chart, top items, and pending orders alert banner.
4. **Orders (`/#/shopkeeper/orders`)**: switch between the 5 state tabs (**Submitted | Verified | Payment Pending | Paid | Cancelled**). Open an order detail (`/#/shopkeeper/orders/:billId`), adjust item qty (blocked once `paid`/`closed`), verify, generate UPI QR, confirm payment, or dispatch delivery.
5. **Bill History (`/#/shopkeeper/orders/history`)**: search by bill # or phone, filter by state/category, and click **Export CSV**.
6. **Create Bill Wizard (`/#/shopkeeper/create-bill`)**:
   - Step 1: Attach customer via Phone lookup or QR Scanner, or enter Walk-in phone.
   - Step 2: Add items, confirm HSN if needed, apply manual discount.
   - Step 3: Collect **Cash** (enter tendered amount to see change due) or **Generate UPI QR**.
7. **Catalogue (`/#/shopkeeper/catalogue`)**:
   - Every product card has an **Edit** button (never customer cart `Add`) opening the inventory & photo upload modal; newly auto-stocked SKUs appear with **Needs Price (Inactive)**.
   - Click **Buy Goods** (`/#/shopkeeper/buy-goods`) to browse distance-sorted wholesalers, manage per-wholesaler carts, and inspect **My Purchases** (with **Auto-stocked** status).
8. **Store Profile (`/#/shopkeeper/account`)**: view **My Business QR** (`OOKBIZ:...`), edit store details (`StoreProfileEditor`), and pin location (`MapPinPicker`).

---

## 5. Driver & Wholesaler Flows (`P6`, `CR2 P4–P6`)
- **Driver (`/#/driver/account`)**: verify `DriverProfileEditor` updates `vehicleKind` and `vehicleReg`.
- **Wholesaler 5-Tab Flow**:
  - **Dashboard (`/#/wholesaler/dashboard`)**: analytics KPIs with `Today | 7D | 30D | 90D` filter.
  - **Orders (`/#/wholesaler/orders`)** & **History (`/#/wholesaler/orders/history`)**: 5 state tabs, detail view (`/#/wholesaler/orders/:id`) allowing line qty adjustments ONLY on `pickup`/`counter` orders (`409` locked on `delivery`), and **Export CSV**.
  - **Create Bill (`/#/wholesaler/create-bill`)**: scan/lookup Business QR or phone -> issue `counter` (syncs to buyer Purchases) or `raw` (isolated) bill -> **Cash / UPI / Pay Later**.
  - **Catalogue (`/#/wholesaler/catalogue`)**: toggle Cards/Table, edit `selling_unit`, `retail_units_per_unit`, `min_order_qty`, upload photo.
  - **Store (`/#/wholesaler/store`)**: read-only compliance + **Request Compliance Change** + View/Edit toggle for `StoreProfileEditor` & `MapPinPicker`.

---

## 6. Dedicated Admin Web Dashboard (`/admin/`, `P2`, `P6`)
1. Open `http://localhost:8443/admin/`.
2. Try logging in as a non-admin (`+919000000011`) -> blocked with `403` (`admin role required`).
3. Log in as Admin (`+919000000001`).
4. Verify **Overview** KPIs & charts, **Users** (suspend/force-reset with reauth + reason), **Shops** (approve/reject/compliance), **Support Tickets** inbox, **Audit Log**, and **Settings**.

### Advertising banners

1. Open Advertising banners as an admin and add a 1200×600 image with alt text.
2. Add a short H.264 MP4 with a poster. Schedule one banner in IST and set an action.
3. Reorder the banners, preview each, and leave customer Discover open in a second browser.
4. Check that edits and deactivation appear on the open customer page.
5. Delete the final banner with password confirmation and check that the welcome hero returns.
