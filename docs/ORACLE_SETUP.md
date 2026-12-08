# Ook Mart — Oracle Always Free Autonomous Database Setup Guide

> **Status**: Verification script prepared ([scripts/verify-oracle.ts](../scripts/verify-oracle.ts)); execution on Oracle Cloud stays **pending owner setup** until Oracle Cloud credentials and wallet are provisioned.
> **Important**: Never commit Oracle wallets, `.env`, or credentials to this repository. Keep downloaded wallet files strictly outside the repository root.

---

## 1. Create an Always Free Autonomous Database (OCI Console)

Based on **Oracle Cloud Infrastructure (OCI) Autonomous Database** official documentation ([Oracle Autonomous Database Serverless Documentation](https://docs.oracle.com/en/cloud/paas/autonomous-database/serverless/)):

1. Sign in to the **Oracle Cloud Infrastructure (OCI) Console** and select your home region.
2. Open the navigation menu → **Oracle Database** → **Autonomous Database** → click **Create Autonomous Database**.
3. Configure instance settings:
   - **Workload Type**: **Autonomous Transaction Processing (ATP)** (OLTP workload for Ook Mart).
   - **Deployment Type**: **Serverless**.
   - **Always Free**: Toggle **Always Free** **ON** (`Always Free` configuration).
   - **Database Version**: `19c` or `23ai`.
   - **Administrator Password**: Set a strong password for the `ADMIN` user (minimum 12–30 characters with upper/lower/digit rules; store in your password manager, **not** in `.env` for application runtime).
   - **Network Access**: **Secure access from everywhere** (with mTLS required) or **Allowlisted IP addresses only** (recommended for production VM/API hosts).
4. Wait until the lifecycle state becomes **Available**.

---

## 2. Create a Limited-Privilege Application User (Never Run App as `ADMIN`)

Connect once as `ADMIN` (via OCI Console **Database Actions → SQL**) and create a dedicated, least-privilege application schema/user for Ook Mart rather than granting `ADMIN` or `DBA`:

```sql
-- Run as ADMIN in OCI Database Actions -> SQL
CREATE USER ookmart_app IDENTIFIED BY "REPLACE_WITH_STRONG_UNIQUE_PASSWORD";

-- Minimal schema/role grants needed for Knex migrations and application CRUD
-- DB_DEVELOPER_ROLE is OCI ADB's predefined developer role (prefer explicit system grants below if stricter isolation is required)
GRANT CREATE SESSION TO ookmart_app;
GRANT CREATE TABLE TO ookmart_app;
GRANT CREATE VIEW TO ookmart_app;
GRANT CREATE SEQUENCE TO ookmart_app;
GRANT CREATE PROCEDURE TO ookmart_app;
GRANT CREATE TRIGGER TO ookmart_app;

-- Quota on ADB DATA tablespace (adjust or set UNLIMITED within Always Free storage cap)
ALTER USER ookmart_app QUOTA UNLIMITED ON DATA;
```

> **Security Rule**: Use `ookmart_app` for `ORACLE_USER` in `.env` (for both migrations and API runtime). Never place `ADMIN` credentials inside application environment files or CI secrets.

---

## 3. Download Client Credentials (Wallet) & Store Outside Repo

1. On your Autonomous Database details page in OCI Console, click **Database Connection**.
2. Under **Download Client Credentials (Wallet)**:
   - Select **Wallet Type**: **Instance Wallet** (recommended for a single database).
   - Click **Download Wallet**.
   - Enter a **Wallet Password** (minimum 8 characters, at least 1 letter and 1 number/special character; keep it safe).
3. Save and unzip the archive (e.g., `Wallet_<dbname>.zip`) into a dedicated OS directory **strictly outside this repository** and with restricted permissions (`chmod 700` on dir, `chmod 600` on files), for example:
   - macOS/Linux: `/Users/<user>/.ookmart-secrets/oracle-wallet` (NOT inside the repo!)
4. Note that for **`node-oracledb` Thin mode** (pure JS driver, default when `initOracleClient()` is not called — see [node-oracledb Documentation](https://node-oracledb.readthedocs.io/en/latest/)):
   - `tnsnames.ora`, `sqlnet.ora`, and **`ewallet.pem`** (PEM keystore) must be present inside the unzipped wallet directory.
   - If OCI's wallet download contains only `ewallet.p12` without `ewallet.pem`, convert it locally once in the external wallet directory:
     ```bash
     openssl pkcs12 -in ewallet.p12 -out ewallet.pem -nodes
     chmod 600 ewallet.pem
     ```

---

## 4. Exact Environment Variables Read by `server/db/oracleConfig.ts`

Configure these variables in `.env` (never commit `.env`; template keys exist in `.env.example`):

| Env Variable | Required? | Purpose (`server/db/oracleConfig.ts`) |
| :--- | :--- | :--- |
| `ORACLE_USER` | Yes | Limited-privilege Oracle application user (e.g., `ookmart_app`). |
| `ORACLE_PASSWORD` | Yes | Password for `ORACLE_USER`. |
| `ORACLE_CONNECT_STRING` | Yes | TNS alias from `tnsnames.ora` (e.g., `ookmartdb_tp` or `ookmartdb_low`/`ookmartdb_medium`) when using wallet mTLS, or TLS Easy Connect descriptor if walletless TLS is configured. |
| `ORACLE_WALLET_DIR` | Optional (required for mTLS wallet) | Absolute filesystem path to the unzipped wallet directory (`walletLocation` & `configDir`). **Must resolve strictly outside the repository root** — `readOracleEnvConfig()` throws if placed inside the repo. |
| `ORACLE_WALLET_PASSWORD` | Optional | Wallet encryption password used to unlock `ewallet.pem` in Thin mode. |
| `DB_POOL_MAX` | Optional (default `20`) | Capped to `<= 20` connections by `buildOracleKnexConfig()`. |

---

## 5. Run Verification Script (Once Owner Setup Is Ready)

Once you have created the Always Free Autonomous Database, created `ookmart_app`, downloaded the wallet outside the repo, and populated `ORACLE_*` in `.env`:

```bash
npm run db:verify-oracle
```

This runs [scripts/verify-oracle.ts](../scripts/verify-oracle.ts), which:
1. Confirms `node-oracledb` runs in **Thin mode** (`oracledb.thin === true`, no Oracle Instant Client required).
2. Validates `ORACLE_WALLET_DIR` is outside the repo.
3. Runs all Knex migrations **`up -> down -> up`**.
4. Smoke tests `UserRepo`, `ShopRepo`, `rowMapper` (`'' -> null`, `boolean`, UTC timestamps), and intentional transaction rollback leaving zero rows.

---

## 6. Operational Limits & Caveats on Oracle Always Free

- **7-Day Inactivity Auto-Stop**: Always Free Autonomous Databases **automatically stop after 7 consecutive days with no database activity** (custom OCI Auto Start/Stop schedules are not supported on Always Free). Stopped Free databases that remain inactive across Oracle's reclaim grace window (3 consecutive months stopped) are automatically terminated. Keep a periodic `GET /api/health` DB check active or start manually via OCI Console before running jobs.
- **No Manual Backups or Self-Service PITR on Always Free**: Always Free supports automated retention backups managed by Oracle, **not** on-demand manual backups or self-service point-in-time recovery. Before launch, automate logical exports (Data Pump / SQL export) to encrypted off-host storage or upgrade the production database tier.
- **20-Connection Ceiling**: Keep `DB_POOL_MAX <= 20` per API instance and monitor OCI Always Free concurrent session limits (`_tp` / `_low` / `_medium` service aliases in `tnsnames.ora`).
