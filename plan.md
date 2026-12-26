# Invenza — Commercial Product & Engineering Implementation Plan

This document outlines the strategic roadmap, database architecture specifications, and implementation milestones for evolving **Invenza** from an administrative dashboard into a high-value commercial Inventory and Point of Sale (POS) software platform.

---

## 💼 Commercial Packaging & Pricing Strategy

| Tier | Target Market | Price Point | Hosting / Tech Model | Included Features |
| :--- | :--- | :--- | :--- | :--- |
| **Starter / Small Business** | Local retailers, single grocery/electronics shops | **₹25,000 – ₹30,000** (one-time or annual) | Local Shop PC or $4/mo Cloud VPS (PostgreSQL) | Single-counter POS, stock alerts, customer directory, invoice generator, standard reporting. |
| **Enterprise / Multi-Branch** | Multi-outlet chains, distributors, wholesalers | **₹60,000 – ₹1,50,000+** (+ ₹15,000/yr AMC) | Dedicated Supabase / AWS RDS Cloud Database | Multi-branch inventory, Role-Based Access Control (Admin/Manager/Cashier), daily automated backups, audit trail, barcode scanning. |

---

## 🗄️ Complete Database Schema Matrix (16 Tables)

The enterprise database architecture is organized into 5 relational domains:

| Domain | Table Name | Key Columns | Linked UI View |
| :--- | :--- | :--- | :--- |
| **Store Core** | `store_settings` | `id, company_name, tax_number, email, phone, currency, currency_symbol, invoice_prefix, logo_url` | [settings/general.html](file:///settings/general.html) |
| **Identity & Access** | `users` | `id, name, email, password_hash, role, status, avatar, phone, last_login` | [users/users.html](file:///users/users.html), [pages/login.html](file:///pages/login.html) |
| **Catalog & Taxonomy** | `categories` | `id, name, slug, description` | [inventory/categories.html](file:///inventory/categories.html) |
| | `brands` | `id, name, slug, logo` | [inventory/brands.html](file:///inventory/brands.html) |
| | `units` | `id, name, short_code, status` | [inventory/units.html](file:///inventory/units.html) |
| | `products` | `id, name, sku, category, brand, unit, stock, min_stock, purchase_price, selling_price, image, barcode` | [inventory/products.html](file:///inventory/products.html) |
| **Sales & Billing** | `customers` | `id, name, email, phone, address, status, total_spent` | [customers/customers.html](file:///customers/customers.html) |
| | `sales` | `id, invoice_no, customer_id, customer_name, subtotal, tax, discount, total, payment_method, status, cashier_id` | [sales/sales.html](file:///sales/sales.html), [invoices/invoices.html](file:///invoices/invoices.html) |
| | `sale_items` | `id, sale_id, product_id, product_name, sku, quantity, unit_price, total_price` | [invoices/invoice-details.html](file:///invoices/invoice-details.html) |
| | `sales_returns` | `id, return_no, sale_id, invoice_no, customer_name, refund_amount, reason, status` | [sales/sales-returns.html](file:///sales/sales-returns.html) |
| | `sales_return_items` | `id, return_id, product_id, product_name, quantity, unit_price, total_price` | [sales/sales-returns.html](file:///sales/sales-returns.html) |
| **Procurement & Stock** | `suppliers` | `id, name, email, phone, address, status` | [suppliers/suppliers.html](file:///suppliers/suppliers.html) |
| | `purchases` | `id, po_number, supplier_id, supplier_name, total, status` | [purchases/purchases.html](file:///purchases/purchases.html) |
| | `purchase_items` | `id, purchase_id, product_id, product_name, sku, quantity, unit_cost, total_cost` | [purchases/add-purchase.html](file:///purchases/add-purchase.html) |
| | `stock_adjustments` | `id, product_id, product_name, type, quantity, reason, adjusted_by` | [inventory/stock-adjustment.html](file:///inventory/stock-adjustment.html) |
| **Accounting** | `expenses` | `id, category, amount, description, date, payment_method` | [expenses/expenses.html](file:///expenses/expenses.html) |
| | `payments` *(Planned)* | `id, reference_type, reference_id, amount, payment_method, transaction_ref, paid_at` | [sales/sales.html](file:///sales/sales.html), [purchases/purchases.html](file:///purchases/purchases.html) |

---

## 🏛️ System Architecture Workflow

```mermaid
flowchart TD
    subgraph Client ["Client Browser (Invenza UI)"]
        UI_Dash["Dashboard View"]
        UI_POS["POS Terminal"]
        UI_Inv["Product Catalog"]
        UI_Settings["Store Settings"]
        UI_Users["User & Role Matrix"]
        API_Client["assets/js/api.js (HTTP Client)"]
    end

    subgraph Server ["Express Application Server"]
        Router["Express Router (/api/*)"]
        AuthMid["Auth & RBAC Middleware"]
        Controller["Business Logic & Controllers"]
        TxMgr["ACID Transaction Manager"]
    end

    subgraph Database ["PostgreSQL Relational DB (16 Tables)"]
        T_Settings["store_settings"]
        T_Users["users & roles"]
        T_Prod["products, units, categories, brands"]
        T_Sales["sales, sale_items, sales_returns"]
        T_Supp["suppliers, purchases, purchase_items"]
        T_Stock["stock_adjustments & expenses"]
    end

    UI_POS -->|Checkout Sale| API_Client
    UI_Inv -->|Manage Inventory| API_Client
    UI_Dash -->|Fetch Analytics| API_Client
    UI_Settings -->|Update Company Branding| API_Client
    UI_Users -->|User Management| API_Client

    API_Client -->|REST Requests| Router
    Router --> AuthMid
    AuthMid --> Controller
    Controller --> TxMgr
    TxMgr -->|Atomic Write / Stock Deduction| Database
```

---

## 🧭 Milestone Roadmap

### Phase 1: Frontend Architecture & UI System (Completed ✅)
- [x] Responsive layout with dynamic sidebar navigation, dark/light persistence.
- [x] Client-side `DataTable` with multi-column sorting, pagination, and search.
- [x] Interactive Point of Sale (POS) interface with tax/discount calculation.
- [x] Modal confirmations and toast notification system.

### Phase 2: PostgreSQL Enterprise Schema & Seeder (Completed ✅)
- [x] Full 16-table relational schema ([server/schema.sql](file:///server/schema.sql)).
- [x] Auto-database creation script & seeder ([server/seed.js](file:///server/seed.js)).
- [x] Atomic transactions for sales checkout with real-time stock deduction.
- [x] Core Express REST API ([server/index.js](file:///server/index.js)) with offline fallback support.

### Phase 3: Authentication, Security & RBAC (Completed ✅)
- [x] Connect `pages/login.html` to `/api/auth/login` with demo account autofill.
- [x] Implement password hashing (`bcryptjs`) and JWT session verification.
- [x] RBAC enforcement (`Admin`, `Manager`, `Cashier`) in `assets/js/app.js`.
- [x] Team & Staff user management (`users/users.html` $\leftrightarrow$ `/api/users`).

### Phase 4: Full Module End-to-End Wiring & Optimization (Completed ✅)
- [x] **Customers, Suppliers, Expenses & Sales List**: Full CRUD & live database rendering in `customers/customers.html`, `suppliers/suppliers.html`, `expenses/expenses.html`, and `sales/sales.html`.
- [x] **Catalog Taxonomy & Product Details**: Categories, Brands, and Units wired to `/api/categories`, `/api/brands`, and `/api/units`; single product view wired in `inventory/product-details.html`.
- [x] **Stock Adjustments & Returns**: Wired `inventory/stock-adjustment.html` (`/api/stock-adjustments`), `sales/sales-returns.html` (`/api/sales-returns`), and `purchases/purchase-returns.html` (`/api/purchase-returns`).
- [x] **Purchases & Invoices**: Wired `purchases/purchases.html`, `purchases/add-purchase.html` (`/api/purchases` with atomic PO stock increment), `invoices/invoices.html`, and `invoices/invoice-details.html`.
- [x] **Store Settings & All 6 Reports**: Wired `settings/general.html` (`/api/settings`) and `reports/*.html` (`profit-loss`, `sales-report`, `inventory-report`, `customer-report`, `purchase-report`, `supplier-report`).
- [x] **Live Dashboard & Global Search**: All KPI cards, MTD/YTD date filtering, CSV Export, Recent Sales, Low Stock table, and live DB global search in `assets/js/app.js` & `assets/js/dashboard.js`.
- [x] **Grocery Inventory Seeder**: Added `server/seed-grocery.js` (`npm run db:seed-grocery`) with 12 grocery SKUs and local SVG images in `assets/img/products/grocery/`.
- [x] **PostgreSQL Optimization**: Tuned connection pool & slow-query logging in `server/db.js`, added 16 performance indexes in `server/schema.sql`, and parallelized dashboard queries.

### Phase 5: Dynamic Multi-Currency Support (Next Priority 🟡)
- [ ] **Global Currency Formatter (`formatMoney`)**: Replace hardcoded `$` across Dashboard, POS, Products, Invoices, Purchases, Expenses, and Reports with dynamic formatting (`USD $`, `INR ₹`, `AED DH`, `EUR €`, `GBP £`) synced from `store_settings`.
- [ ] **Exchange Rates Table (`currencies` / `exchange_rates`)**: Support base currency + secondary checkout currencies with configurable exchange rates and `currency` / `exchange_rate` snapshots on `sales` and `purchases`.

### Phase 6: Multi-Language & RTL Localization (Next Priority 🟡)
- [ ] **i18n Engine (`assets/js/i18n.js`)**: Lightweight JSON translation dictionaries (`en`, `hi`, `ar`) with `data-i18n` attributes across sidebar, headers, buttons, and table labels.
- [ ] **Language Switcher & Arabic RTL**: Header language selector + automatic `<html dir="rtl">` layout mirroring for Arabic (`AED` / GCC market).

### Phase 7: Multi-Location / Multi-Branch Architecture (Planned 📋)
- [ ] **Locations & Per-Branch Stock (`locations`, `product_stocks`)**: Add `locations` table (stores/warehouses with per-branch currency & timezone) and `product_stocks` (`product_id, location_id, stock, min_stock`).
- [ ] **Branch-Scoped Operations**: Add `location_id` to `users`, `sales`, `purchases`, `stock_adjustments`, and `expenses`, plus a **Branch Switcher** in the header.
- [ ] **Inter-Branch Stock Transfers (`stock_transfers`)**: Transfer inventory between warehouses/retail outlets with atomic stock deduction at source and addition at destination.

### Phase 8: Payments Ledger & Gateway Integration (Planned 📋)
- [ ] **Payments Ledger (`payments` table)**: Add `payments` table in `server/schema.sql` and `/api/payments` routes to track partial/installment payments for both customer invoices (`sales`) and vendor purchase orders (`purchases`).
- [ ] **Due Collection & Balance Tracking**: Allow recording due payments from `sales/sales.html`, `customers/customers.html`, and `purchases/purchases.html`, automatically updating invoice status (`Pending` / `Partial` $\rightarrow$ `Paid`).
- [ ] **UPI QR & Online Gateway**: Dynamic UPI QR code generation and Razorpay / Stripe checkout option in the POS terminal (`sales/add-sale.html`).
- [ ] **Payment Settings**: Wire `settings/sales.html` and `settings/purchases.html` to configure accepted payment methods, tax defaults, and UPI ID.

### Phase 9: Thermal Printing, Receipts & Reports Engine (Planned 📋)
- [ ] **Thermal Receipt Output**: 80mm / 58mm POS receipt layout for direct billing counter thermal printers.
- [ ] **Full-page PDF Invoices**: Downloadable standard tax invoices with store logo and GST/VAT details.
- [ ] **Excel / CSV Export**: Catalog and sales history export using `xlsx`.
- [ ] **Automated Low-Stock Email Alerts**: Daily automated alerts to store managers for items below minimum threshold.

### Phase 10: Barcode Scanning & Hardware Integration (Planned 📋)
- [ ] Camera-based barcode/QR scanning via HTML5 video stream.
- [ ] Hardware USB/Bluetooth handheld barcode scanner listener on POS terminal.
- [ ] Barcode label generator for printing product shelf tags.

### Phase 11: Deployment, Containerization & Backups (Planned 📋)
- [ ] Single-click Docker setup (`Dockerfile` & `docker-compose.yml` bundling Invenza + PostgreSQL).
- [ ] Automated daily database backup utility (`pg_dump` to Google Drive or local storage).
- [ ] Rate-limiting and security hardening for commercial cloud deployment.
