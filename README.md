# InventoryDesk — Inventory Management System & Admin Dashboard

Invenza is a modern, responsive, full-stack inventory management system and admin dashboard. Built with a clean **Tailwind CSS** frontend and powered by a **Node.js, Express, and PostgreSQL** backend, it provides complete control over your stock, sales, procurement, and billing.

---

## 🌟 Key Features

* **Real-time Analytics Dashboard**: Live sales KPI cards, revenue metrics, low-stock warnings, and Chart.js trend graphs.
* **Point of Sale (POS) Terminal**: Interactive checkout interface with instant search, category filtering, tax/discount calculation, and atomic inventory stock deduction.
* **Inventory Catalog**: Product CRUD management with SKU generation, category & brand taxonomy, stock threshold alerts, and stock adjustment logging.
* **Procurement & Purchases**: Purchase order workflows, supplier directories, and return management.
* **Billing & Invoicing**: Automated invoice generation, payment method tracking, and customer balance updates.
* **CRM Modules**: Dedicated customer and supplier management directories with purchase histories.
* **Expense Tracking**: Daily operating expenses categorized by department and payment method.
* **Dark / Light Theme**: Dynamic, persistent theme toggling with zero-flash rendering and automatic chart palette syncing.
* **Modular Architecture**: Component-injected layouts with graceful offline/demo fallbacks.

---

## 🛠️ Technology Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Frontend UI** | HTML5, Tailwind CSS v3.4.17 | Custom design tokens, responsive CSS grid, animations |
| **Frontend Scripting** | Vanilla JavaScript (ES6+) | No heavy UI framework overhead; high performance |
| **Charts** | Chart.js | Dynamic theming with dark/light mode support |
| **Backend Runtime** | Node.js (v18+ / v24+) | Fast, asynchronous event-driven server |
| **Web Framework** | Express v5 | RESTful API routing, JSON parser, CORS middleware |
| **Database** | PostgreSQL | Relational schema with foreign keys and ACID transactions |
| **DB Driver** | `pg` (node-postgres) | Connection pooling with auto-SSL support for cloud hosts |

---

## 📁 Project Directory Structure

```
invenza/
├── assets/
│   ├── css/
│   │   ├── app.css              # Custom component CSS variables & animations
│   │   └── tailwind.css         # Compiled Tailwind CSS bundle
│   ├── js/
│   │   ├── api.js               # Client API connector (InvenzaAPI)
│   │   ├── app.js               # Layout injection, dark mode, toast & modal engines
│   │   ├── chart.min.js         # Chart.js library
│   │   ├── dashboard.js         # Dashboard statistics & chart controllers
│   │   ├── pos.js               # POS cart logic & checkout transaction flow
│   │   ├── products.js          # Product table bindings & catalog operations
│   │   └── tables.js            # Reusable DataTable engine (search/sort/paginate)
│   └── img/
│       ├── avator/              # Profile images
│       ├── brands/              # Brand SVG logos
│       └── products/            # Product catalog images
│
├── server/                      # Node.js / Express Backend
│   ├── routes/
│   │   ├── customers.js         # Customer CRUD endpoints
│   │   ├── dashboard.js         # Aggregated metrics & chart data
│   │   ├── expenses.js          # Operating expenses endpoints
│   │   ├── products.js          # Product catalog & stock endpoints
│   │   ├── sales.js             # Sales creation & inventory deduction
│   │   └── suppliers.js         # Supplier directory endpoints
│   ├── db.js                    # PostgreSQL connection pool with cloud SSL
│   ├── index.js                 # Server entry point & static file server
│   ├── schema.sql               # PostgreSQL DDL table definitions & indexes
│   └── seed.js                  # Database seeder with demo catalog data
│
├── inventory/                   # Inventory HTML views
│   ├── add-product.html         # Product creation form
│   ├── brands.html              # Brand management
│   ├── categories.html          # Category hierarchy
│   ├── product-details.html     # Single product drilldown
│   ├── products.html            # Products list with DataTable
│   ├── stock-adjustment.html    # Stock count reconciliations
│   └── units.html               # Measurement units (pcs, kg, box)
│
├── sales/                       # Sales & POS views
│   ├── add-sale.html            # POS Terminal interface
│   ├── sales-returns.html       # Return authorizations
│   └── sales.html               # Orders & sales list
│
├── purchases/                   # Vendor Procurement
│   ├── add-purchase.html        # Create purchase order
│   ├── purchase-returns.html    # Vendor return processing
│   └── purchases.html           # Purchase orders list
│
├── invoices/                    # Billing
│   ├── invoice-details.html     # Printable invoice template
│   └── invoices.html            # Invoice directory & statuses
│
├── customers/                   # Customer CRM directory
│   └── customers.html
├── suppliers/                   # Supplier directory
│   └── suppliers.html
├── expenses/                    # Operational expense tracker
│   └── expenses.html
├── reports/                     # Analytics & business reports
│   ├── customer-report.html
│   ├── inventory-report.html
│   ├── profit-loss.html
│   ├── purchase-report.html
│   ├── sales-report.html
│   └── supplier-report.html
├── settings/                    # Application preferences
│   ├── general.html
│   ├── inventory.html
│   ├── notifications.html
│   ├── purchases.html
│   └── sales.html
├── users/                       # User management & roles
│   ├── roles.html
│   └── users.html
├── pages/                       # Auth & static views
│   ├── 404.html
│   ├── forgot-password.html
│   ├── login.html
│   ├── profile.html
│   ├── register.html
│   └── reset-password.html
│
├── dashboard.html               # Main admin dashboard
├── index.html                   # Application entry redirector
├── DATABASE.md                  # Database integration guide
├── plan.md                      # Development and feature roadmap
├── package.json                 # Project manifest & npm scripts
├── tailwind.config.js           # Tailwind configuration
└── .env.example                 # Environment variables template
```

---

## 🚀 Getting Started

### 1. Prerequisites
* **Node.js**: Version 18 or higher (Node 24 tested)
* **PostgreSQL**: Local instance, Docker container, or cloud host (Supabase, Neon, Railway, AWS RDS)

### 2. Installation
Clone or navigate to the project directory and install dependencies:
```bash
npm install
```

### 3. Database Configuration
Create a `.env` file from the provided template:
```bash
cp .env.example .env
```
Open `.env` and set your PostgreSQL connection URL:
```env
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/invenza
```

### 4. Initialize & Seed Database
Run the automated schema and seeding script:
```bash
npm run db:setup
```
*This creates the database tables and seeds them with realistic sample products, customers, suppliers, expenses, and invoices.*

### 5. Launch the Application
Start the server:
```bash
# Production mode:
npm start

# Development mode (with live watch):
npm run dev
```

Open your browser to:
👉 **`http://localhost:3000/dashboard.html`**

---

## 💻 NPM Scripts

| Command | Description |
| :--- | :--- |
| `npm start` | Starts the Express server serving API endpoints and static frontend pages |
| `npm run dev` | Runs the server using Node's native file watcher (`--watch`) |
| `npm run db:setup` | Executes `server/seed.js` to create tables and insert seed data |
| `npm run build` | Compiles and minifies Tailwind CSS (`src/input.css` -> `assets/css/tailwind.css`) |
| `npm run watch` | Watches for HTML/JS changes and re-compiles Tailwind CSS automatically |

---

## 📡 REST API Reference

All backend endpoints are prefixed with `/api`:

### Products (`/api/products`)
* `GET /api/products` — List products with filters (`?q=`, `?category=`, `?stock_status=`).
* `GET /api/products/:id` — Get single product details.
* `POST /api/products` — Add a new product to inventory.
* `PUT /api/products/:id` — Update existing product details or stock.
* `DELETE /api/products/:id` — Delete a product.

### Sales & Point of Sale (`/api/sales`)
* `GET /api/sales` — List all sales orders & invoices.
* `GET /api/sales/:id` — Fetch sale details with individual line items.
* `POST /api/sales` — Create a sale order; atomically decrements inventory stock in a PostgreSQL transaction.

### Dashboard Stats (`/api/dashboard/stats`)
* `GET /api/dashboard/stats` — Real-time summary counts (total sales, revenue, low stock count, product count, monthly sales trend).

### CRM & Accounting
* `GET /api/customers`, `POST /api/customers` — Customer directory.
* `GET /api/suppliers`, `POST /api/suppliers` — Supplier records.
* `GET /api/expenses`, `POST /api/expenses` — Expense ledger.
* `GET /api/health` — Check server health and PostgreSQL connection state.

---

## 📄 License

This project is licensed under the MIT License.
