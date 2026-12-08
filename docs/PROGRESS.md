# Ook Mart — Work Package Progress Tracker

> Branch: `audit-and-plan` · Reference: [PLAN.md](./PLAN.md) · Decisions: [DECISIONS.md](./DECISIONS.md)

| Package | Status | Tag / Final Commit | Gates & Verification Summary | Oracle Status | Open / Deferred Items |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **WP-0** | Done | `462f1e0` / `3f585f6` | TS, build, standalone API + proxy parity, prod CORS guard | N/A | — |
| **WP-0b** | Done | `08e8813` | `7/7` smoke (`0` diff px across all 25 baseline shots vs `eb7f793`) | N/A | — |
| **WP-1** | Done | `b7bda7c` | `6/6` `test:db`, `up -> down -> up`, schema lint, `TZ` parity | Pending (`ORACLE_*` unset) | Oracle Always Free check deferred until credentials exist in `.env` |
| **WP-2** | Done | `wp2-complete` (`8a28f9a` incl. `007` guard) | `db:reset`, `db:seed` x2, `db:seed:verify`, `5/5` `test:seed`, `7/7` `test:db`, `007` cancel guard | Pending (`ORACLE_*` unset) | Seeded dev DB ready for WP-3..WP-6 |
| **WP-3** | Done | `wp3-complete` | `tsc`, `build`, `test:db` `6/6`, `test:seed` `5/5`, `test:api` `6/6`, `test:smoke` `8/8` (`ookmart_test`), `check:secrets` (`281+` files); `01-auth-login` before/after in `docs/screens/wp-3/` | Pending (`ORACLE_*` unset) | Seeded auth, OTP, RBAC, QR token issue/rotate complete |
| **WP-4** | Done | `wp4-complete` | `tsc`, `build`, `test:i18n` `4/4`, `test:db` `6/6`, `test:seed` `5/5`, `test:api` `6/6`, `test:smoke` `9/9` (incl. Hindi), `check:secrets`; `docs/I18N_REVIEW.md` + `docs/screens/wp-4/hi-*.png` | Pending (`ORACLE_*` unset) | 262 EN/HI keys complete; remaining secondary screens tracked in `I18N_REVIEW.md` |
| **WP-5** | Done | `wp5-complete` | `tsc`, `build`, `test:db` `6/6`, `test:seed` `5/5`, `test:api` `10/10`, `test:i18n` `4/4`, `test:smoke` `10/10`, `check:secrets`; `docs/screens/wp-5/` diffs | Pending (`ORACLE_*` unset) | PG shops/inventory/tiers/SSE wired end-to-end; wholesale strictly isolated |
| **WP-6** | Done | `wp6-complete` | `tsc`, `build`, `test:db` `6/6`, `test:seed` `5/5`, `test:catalog` `2/2` (`40` FMCG pairs), `test:api` `14/14`, `test:i18n` `4/4`, `test:smoke` `11/11`, `check:secrets`; `docs/screens/wp-6/` + `docs/MANUAL_TEST.md` | Pending (`ORACLE_*` unset) | Catalog norm/matcher, async `Mock`/`LiveGemini` worker, mandatory HSN/GST confirm, provenance badges & inaccuracy report |
| **WP-7a** | Done | `wp7a-complete` | `tsc`, `build`, `test:db` `6/6` (10 migs), `test:seed` `5/5`, `test:billing` `5/5`, `test:api` `18/18` (incl. 50 concurrent payments), `test:smoke` `11/11`, `check:secrets` | Pending (`ORACLE_*` unset) | Server billing engine, NPCI `upi://pay`, `PaymentProvider`, FY `forUpdate()` seq, reservation sweeper, `cust_address`, strict triggers |
| **WP-7b** | Done | `wp7b-complete` | `tsc`, `build`, `test:db` `6/6`, `test:seed` `5/5`, `test:billing` `5/5`, `test:api` `18/18`, `test:i18n` `4/4`, `test:smoke` `12/12` (local QR + POS + Hindi POS), `check:secrets` | Pending (`ORACLE_*` unset) | Live dashboard KPIs, POS builder, cart queue verify/reject, `LocalQrCode`, `QrScannerModal` (native scanner untested on hardware), `upiVpa` settings |
