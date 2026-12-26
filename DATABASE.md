# Invenza Database Integration Guide (PostgreSQL + Express)

This project has been upgraded from a static frontend template to a full-stack inventory application powered by **Node.js, Express, and PostgreSQL**.

---

## 🏗️ Architecture

```
┌────────────────────────────────────────────────────────┐
│             Invenza Frontend (HTML5 / Tailwind)        │
│  • Dashboard  • Products Catalog  • POS Checkout  ...  │
└─────────────────────────▲──────────────────────────────┘
                          │ fetch() via /assets/js/api.js
┌─────────────────────────▼──────────────────────────────┐
│             Express Backend (Node.js REST API)         │
│  • /api/products   • /api/sales     • /api/customers   │
│  • /api/suppliers  • /api/expenses  • /api/dashboard   │
└─────────────────────────▲──────────────────────────────┘
                          │ pg Pool & Transactions
┌─────────────────────────▼──────────────────────────────┐
│                    PostgreSQL Database                 │
│  • products    • sales    • sale_items    • customers  │
│  • suppliers   • expenses • categories    • brands     │
└────────────────────────────────────────────────────────┘
```

---

## ⚙️ Quick Start

### 1. Configure Database Connection

Open [.env](file:///.env) (created from [.env.example](file:///.env.example)) and update `DATABASE_URL` with your PostgreSQL connection string:

```env
PORT=3000
DATABASE_URL=postgresql://username:password@localhost:5432/invenza
```

#### Connection Examples:
* **Local PostgreSQL**:
  `postgresql://postgres:postgres@localhost:5432/invenza`
* **Docker Container**:
  `docker run --name invenza-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=invenza -p 5432:5432 -d postgres`
* **Cloud Database (Supabase / Neon / Railway / AWS RDS)**:
  `postgresql://user:password@ep-cool-sample.us-east-2.aws.neon.tech/neondb?sslmode=require`
  *(SSL is enabled automatically for cloud providers)*

---

### 2. Initialize Schema & Seed Demo Data

Run the database setup script:
```bash
npm run db:setup
```

This runs [server/schema.sql](file:///server/schema.sql) and seeds:
* ✅ 13+ Products with prices, stock levels, categories, and brands
* ✅ Customers & Suppliers
* ✅ Initial invoices with line items
* ✅ Category & Brand taxonomy
* ✅ Operating expenses

---

### 3. Start the Server

```bash
npm start
# or with auto-reload:
npm run dev
```

Open your browser at:
👉 **`http://localhost:3000/dashboard.html`**

---

## 📡 REST API Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Health check & PostgreSQL connection status |
| `/api/dashboard/stats` | `GET` | Aggregated dashboard KPI counters, recent sales, and chart data |
| `/api/products` | `GET` | Filter products (`?q=`, `?category=`, `?stock_status=`) |
| `/api/products/:id` | `GET` | Single product details |
| `/api/products` | `POST` | Add a new product to database |
| `/api/products/:id` | `PUT` | Update product details / stock |
| `/api/products/:id` | `DELETE` | Delete product from database |
| `/api/sales` | `GET` | List all sales & invoice records |
| `/api/sales/:id` | `GET` | Sale details with individual line items |
| `/api/sales` | `POST` | Create a new sale / POS order (automatically updates product stock in a Postgres transaction) |
| `/api/customers` | `GET` / `POST` | Manage customer records |
| `/api/suppliers` | `GET` / `POST` | Manage suppliers |
| `/api/expenses` | `GET` / `POST` | Manage expense entries |

---

## 🛡️ Graceful Offline / Fallback Mode

If the database is not configured or temporarily unreachable, the frontend seamlessly defaults to the embedded demo catalog without crashing, allowing full inspection of the UI components and navigation.
