# Ook Mart — Product Specification

> Source: Authoritative product specification provided by the project owner (2026-12-07).

---

## 1. Overview & Roles

Ook Mart is a hyperlocal commerce platform for India supporting **five roles**, where **a single user account can hold more than one role**:

1. **Customer** — Discovers nearby retail shops, manages per-shop loyalty tiers, builds carts, pays via shopkeeper-generated payment QR, tracks live deliveries, uses Smart Cart AI, and accesses digital bills offline/online.
2. **Local Shopkeeper** — Manages their shop profile, open/closed status, delivering-now toggle, fixed minimum home-delivery charge, per-shop customer loyalty tiers, item-by-item billing (local or GST), cart verification & payment QR generation, inventory management, and wholesale restocking from wholesalers.
3. **Delivery Driver** — Uploads vehicle & KYC documents for admin approval before going online, receives nearest-driver job broadcasts (first to accept gets the job, max 1 day), shares live GPS coordinates during active delivery, and completes drops.
4. **Wholesaler / Factory** — Operates shops with `type = 'wholesale'`, visible **only** to shop owners (who order from them as customers). Has a dedicated B2B wholesaler dashboard for fulfilment and bulk inventory.
5. **Admin** — Approves/rejects driver documents and shop verification (including `local` vs `GST` bill category), manages platform governance and moderation.

---

## 2. Core Functional Requirements

### 2.1 Nearby Shops & Live Store Status
- Customers see nearby shops filtered/sorted by location, with:
  - Live inventory (per-shop stock, selling price, MRP).
  - Shop `open / closed` status.
  - Shop `delivering now / not delivering now` status.
- Map view is available to **all roles**.

### 2.2 Per-Shop Customer Loyalty Tiers
- Five tiers: **Bronze**, **Silver**, **Gold**, **Diamond**, **Platinum**.
- **Per-shop configuration**: Each shopkeeper sets the spending/points thresholds and discount percentage (`%`) for their own shop.
- **Manual override**: A shopkeeper can manually override a specific customer's tier at their shop.
- **AI role**: AI may *suggest* tier adjustments or discounts, never auto-enforce without shopkeeper control.

### 2.3 Customer Identification & Shopkeeper Billing
- Every customer has a unique **QR code / Customer ID** (privacy-preserving; does not directly expose sensitive personal history).
- Shopkeepers can create a bill by **scanning the customer's QR** or **entering the customer's mobile number**.
- **Two bill categories** (fixed during shop verification):
  1. `local` — Simple neighbourhood bill, **no GST**.
  2. `gst` — **GSTIN printed** with itemized GST tax breakup (CGST + SGST / IGST).
- The shopkeeper builds bills **item-by-item** from shop inventory (no manual calculator entry).

### 2.4 Customer Cart → Shopkeeper Verification → Payment → Immutable Bill
1. Customer builds a cart at a chosen shop and **submits it to the shopkeeper's dashboard**.
2. Shopkeeper **verifies and edits** the cart/bill (quantities, items, optional discount/tier discount).
3. Shopkeeper generates a **Payment QR** (`payment_pending`).
4. After payment completes:
   - Bill transitions to **`paid`** and becomes **immutable** (no further edits to amounts, items, or taxes).
   - Final bill is sent/attached to the **customer's account**.
   - **Shop inventory automatically decrements** by the billed quantities inside an atomic server transaction.

### 2.5 Global Product Catalog & Server-Side Gemini Enrichment
- When adding a product, the shopkeeper enters only **4 fields**:
  1. Product name
  2. Company / brand
  3. Quantity (package size & unit)
  4. MRP (plus their own shop selling price / stock)
- System workflow:
  1. Search **Global Product Catalog** first (normalized match + similarity).
  2. On a miss, call **Gemini API (server-side only)** to enrich product metadata/quality details, store in **Global Catalog**, then create the **per-shop inventory** entry.
- **MRP and selling price remain per-shop** (different shops may stock the same global catalog item at different prices/MRPs).
- Gemini API key must **never** leave the server; Google Search grounding display terms (including Search Suggestions where grounded) must be respected when grounded output is rendered.

### 2.6 Delivery Architecture
- Two delivery modes per order:
  1. **Shop's own delivery**: Shopkeeper enters the estimated arrival time (ETA).
  2. **Platform drivers**:
     - Maximum delivery window: **1 day**.
     - **Nearest online approved drivers** are notified.
     - **First driver to accept** claims the job atomically.
     - **AI-estimated ETA**.
- **Driver compliance**: Drivers must upload vehicle & KYC documents and be **approved by Admin** before being allowed to go online.
- **Delivery charges**: Each shop sets a **fixed minimum home-delivery charge**.
- **Live tracking**: Driver's live location is visible to the customer during an active delivery.

### 2.7 Wholesalers / Factories
- Implemented as shops with `type = 'wholesale'`.
- **Visibility rule**: Hidden from regular customers; visible **only** to shopkeepers (who browse and order from wholesalers as B2B customers).
- Wholesalers have their own **Wholesaler Dashboard**; shopkeepers have a dedicated **Wholesalers section**.

### 2.8 Smart Cart & AI Capabilities
- **Smart Cart** across shops in the customer's city, with AI helping optimize by **price and quality**.
- AI assists with:
  - Discount suggestions for shopkeepers.
  - Inventory depletion / restock forecasting.
  - Delivery ETA estimation.

### 2.9 Google Ads
- **1 ad slot** on the customer **Home** page.
- **3 ad slots** (configurable) on the **Payment-Success** page.
- Never show ads on Payment QR screens, Bill Verification screens, or Shopkeeper / Driver / Wholesaler / Admin dashboards.

---

## 3. Engineering & Compliance Standards
- **Server-side authority**: All bill totals, discounts, GST breakups, and inventory updates are computed and validated on the server and covered by automated tests.
- **Money & portability**: Integer paise, UTC timestamps, Oracle-portable SQL/schema (`<= 30` char identifiers, no reserved words, `0/1` booleans).
- **Security**: No secrets in git or client bundles; RBAC & ownership checks on every endpoint; never use real people's PII in test data.
- **Localization**: All user-facing strings externalized into **English (`en`) and Hindi (`hi`)** localization files.
