# Ook Mart — Dev Test Accounts (`WP-2`)

> **WARNING (DEV ONLY)**: These synthetic accounts use reserved `+9190000000NN` mobile numbers and `@ookmart.example.test` emails. Production server startup (`NODE_ENV=production`) refuses to start if `ALLOW_DEV_SEED=true` or if any of these seeded records exist in the database.
>
> **Dev Fixed OTP (`CR1-P1+`)**: `123456` (real SMS delivery is blocked for `+9190000000xx` seed numbers; OTP is used only for signup and password-reset proofs, never for direct login).
> **Seeded Password Login (`CR1-P1+`)**: Every seeded user has a unique 14-character password derived from `HMAC-SHA256(SEED_PASSWORD_SECRET, userId)` and stored in `user_credential`. Passwords are never committed or printed; after running `npm run db:seed`, read the gitignored `.local/test-credentials.md` file for the exact phone/role/password table. `/api/dev/login` and all 1-tap demo chips have been removed. Default test accounts: `customer` -> `+919000000011` (`Ananya Testuser`), `shopkeeper` -> `+919000000031` (`Ramesh Testuser`), `wholesaler` -> `+919000000041` (`Bharat Testuser`), `driver` -> `+919000000051` (`Vikas Driver Testuser`), `admin` -> `+919000000001` (`Vikram Admin Testuser`).

---

## 1. Admin & Multi-Role Accounts

| Role Code(s) | Name | Mobile (E.164) | Email | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `admin`, `customer` | Vikram Admin Testuser | `+919000000001` | `admin@ookmart.example.test` | Platform verifier for shops & driver KYC (also holds active `cust_qr_token`) |
| `shopkeeper`, `customer` | Ramesh Testuser | `+919000000031` | `shopkeeper1@ookmart.example.test` | Owns `Verma Kirana & General Store` (`gst`, verified) + holds `customer` role & active `cust_qr_token` |

---

## 2. Customer Accounts (`customer`, Sample of 12)

| Name | Mobile (E.164) | QR Token | Sample Tier Highlights |
| :--- | :--- | :--- | :--- |
| Ananya Testuser | `+919000000011` | `OOK-SEED-QR-001` | `gold` at Verma Kirana (`S1`), `silver` at Sharma Provision (`S2`) |
| Rohan Testuser | `+919000000012` | `OOK-SEED-QR-002` | `platinum` (**manual override**) at Verma Kirana (`S1`) |
| Meera Testuser | `+919000000013` | `OOK-SEED-QR-003` | `bronze` at Gupta Corner Mart (`S3`), verified `local` bill |
| Kabir Testuser | `+919000000014` | `OOK-SEED-QR-004` | `silver` at `S1`, `payment_pending` bill with active stock reservation |
| Pooja Testuser | `+919000000015` | `OOK-SEED-QR-005` | `diamond` (**manual override**) at `S2`, active stock reservation |
| Arjun..Deepak Testuser | `+919000000016`..`+919000000022` | `OOK-SEED-QR-006`..`012` | Covers paid inter-state GST (`S6`), closed local delivery, cancelled & expired-resv cases |

---

## 3. Retail Shopkeepers (`shopkeeper`, All 10 — including `pending`, `rejected`, `suspended`)

| Shop Name | Owner Mobile | Category | GSTIN (Synthetic, 4th PAN `X`) | App / Verify State | Open | Delivering Now | Delivery Mode |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `Verma Kirana & General Store` | `+919000000031` | `gst` | `06TSTXM1001Z1Z...` *(mod-36 valid)* | `approved` / `verified` | Yes | Yes | Platform or Own |

> All 10 seeded retail shops carry a synthetic UPI VPA (`ookmartshop1@okaxis` .. `ookmartshop10@okaxis`), masked synthetic PAN/bank fields, and a seeded `shop_doc` (`fssai_cert`) placeholder PNG; each seeded customer has a default `Home` `cust_address` row in Panipat.
>
> **Phase B Billing Note**: `S1` (`Verma Kirana & General Store`, `gst` mode, HSN-confirmed & `ai_generated` sample items) and `S3` (`Gupta Corner Mart`, `local` zero-GST mode) allow testing both GST Tax Invoices (`S12627/000001` paid sample for Ananya) and Local Digital Receipts; Ananya's seeded `#B21A2ED6` draft (`S1`) is ready for cart/checkout walkthroughs.
| Sharma Provision Emporium | `+919000000032` | `gst` | `06TSTXM...` | `approved` / `verified` | Yes | Yes | Own Delivery Only |
| Gupta Corner Mart | `+919000000033` | `local` | — | `approved` / `verified` | Yes | Yes | Platform or Own |
| Aggarwal Daily Needs | `+919000000034` | `local` | — | `approved` / `verified` | Yes | No *(Pickup)* | Pickup |
| Bansal Super Bazaar | `+919000000035` | `gst` | `06TSTXM...` | `approved` / `verified` | No *(Closed)* | No | — |
| Jain Interstate Grocers | `+919000000036` | `gst` | `07TSTXM...` *(Delhi `07`)* | `approved` / `verified` | Yes | Yes | Platform (IGST seed) |
| Kaur Fresh & Pantry | `+919000000037` | `local` | — | `submitted` / `pending` *(pending role)* | Yes | Yes | Own Delivery Only |
| Yadav Family Mart | `+919000000038` | `gst` | `06TSTXM...` | `submitted` / `pending` *(pending role)* | No | No | — |
| Mittal Rejected Traders | `+919000000039` | `local` | — | `rejected` / `rejected` *(pending role)* | No | No | Rejected applicant |
| Malhotra Suspended Mart | `+919000000040` | `gst` | `06TSTXM...` | `suspended` / `suspended` *(is_susp=1)* | No | No | Suspended shop |

---

## 4. Wholesalers / Factories (`wholesaler`, All 3)

| Business Name | Owner Mobile | State | Verify State | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| Bharat Wholesale Traders | `+919000000041` | Haryana (`06`) | `verified` | Intra-state bulk wholesale (`price_incl_tax` = `1` and `0`) |
| Kisan Agro Mills Depot | `+919000000042` | Haryana (`06`) | `verified` | Bulk staples/grains dispatch |
| NCR FMCG Factory Hub | `+919000000043` | Delhi (`07`) | `verified` | Inter-state B2B wholesale supply |

---

## 5. Delivery Drivers (`driver`, All 7)

| Name | Mobile (E.164) | KYC / App State | Approved | Online | Docs / Expiry State |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Vikas Driver Testuser | `+919000000051` | `approved` | Yes | Yes | All docs valid (`2028-06-01`); completed delivery w/ GPS pings |
| Raju Driver Testuser | `+919000000052` | `approved` | Yes | No *(Offline)* | All docs valid (`2028-06-01`) |
| Sunil Driver Testuser | `+919000000053` | `approved` | Yes | No | **`dl` EXPIRED (`2026-06-01`)** — blocked at request time from going online |
| Aman Driver Testuser | `+919000000054` | `submitted` / `pending` | No | No | Pending admin review (`driver` role `pend_activ=1`) |
| Tarun Driver Testuser | `+919000000055` | `rejected` | No | No | Rejected (`blurry RC scan`, `driver` role `pend_activ=1`) |
| Karan Driver Testuser | `+919000000056` | `approved` | Yes | Yes | All docs valid; active `assigned` & `picked_up` delivery jobs |
| Mohit Suspended Testuser | `+919000000057` | `suspended` | No | No | Suspended (`is_susp=1`); forced offline |
