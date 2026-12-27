# Invenza → Club, Nightlife & Lounge Management Roadmap

This document outlines a practical, phased engineering roadmap to evolve **Invenza** from a retail inventory and POS system into a **Club, Nightlife & Lounge Management Platform** while preserving its existing Express + PostgreSQL + Tailwind/Vanilla JS architecture.

---

## 1. Current Foundation & Gap Analysis

### Existing Architecture
- **Backend (`invenza/server/index.js`)**: Express 5 REST API serving static HTML/JS and `/api/*` route modules (`auth.js`, `users.js`, `products.js`, `sales.js`, `customers.js`, `suppliers.js`, `expenses.js`, `dashboard.js`, `inventoryMeta.js`, `purchases.js`, `settings.js`, `reports.js`, `returns.js`).
- **Database (`invenza/server/schema.sql`)**: 16 PostgreSQL tables (`store_settings`, `users`, `units`, `categories`, `brands`, `products`, `customers`, `suppliers`, `sales`, `sale_items`, `sales_returns`, `sales_return_items`, `purchases`, `purchase_items`, `stock_adjustments`, `expenses`).
- **Frontend (`invenza/`)**: Multi-page Tailwind CSS + Vanilla JS (`assets/js/api.js` client, `assets/js/pos.js` cart/POS logic, `assets/js/dashboard.js`, `assets/js/tables.js`, `assets/js/pdf-export.js`) with pages across `sales/`, `inventory/`, `customers/`, `invoices/`, `purchases/`, `expenses/`, `reports/`, `users/`, and `settings/`.

### Key Gaps for Nightlife & Club Operations
| Area | Current Invenza Behavior | Club / Nightlife Requirement |
| :--- | :--- | :--- |
| **Inventory Units** | `products.stock` and `sale_items.quantity` are `INTEGER` (whole units). | Fractional pours (oz/ml), kegs, and bottle-to-shot conversions (e.g., 1 × 750ml bottle = 25 × 30ml pours). |
| **Checkout Flow** | `POST /api/sales` immediately creates a `Paid` invoice and decrements stock. | Open **Bar Tabs** (card pre-auth or running tab), **split checks**, **voids/comps** with manager PIN, and deferred settlement. |
| **VIP & Seating** | No floorplan, table, or reservation model. | **VIP Tables / Booths**, bottle service packages, **minimum spend** tracking, deposits, and server assignment. |
| **Door & Capacity** | No entry/ticketing or capacity tracking. | **Door Cover Charges**, guestlist/VIP check-in, wristband/QR validation, and live headcount vs. fire-code capacity. |
| **Pricing & Promoters** | Static `products.selling_price`; no promoter attribution. | **Happy Hour / Time-based pricing**, surge/event pricing, **promoter codes**, and tiered commission payouts. |
| **Shifts & Cash Control** | `sales` has `cashier_id`, but no shift open/close or blind drop. | **Bartender/Cashier Shifts**, cash drawer counts, tip pooling, and **End-of-Night Z-Reports** (5 PM – 4 AM business day). |
| **RBAC Roles** | `users.role` supports `'admin'`, `'manager'`, `'cashier'`. | Add `'bartender'`, `'vip_host'`, `'door_staff'`, `'promoter'` with scoped permissions. |

---

## 2. Phased Feature Roadmap

### Phase 1: Bar Tabs, Fractional Pour / Keg Inventory & Fast-Bar POS
**Goal**: Make the core bar operation fast, accurate in low-light environments, and capable of tracking liquid/recipe inventory.

1. **Fractional & Recipe-Based Inventory (Pour Tracking)**
   - Convert `products.stock`, `products.min_stock`, and `sale_items.quantity` from `INTEGER` to `NUMERIC(12, 3)` so fractional units (liters, ml, oz) are supported natively.
   - Add `product_type` (`'retail'`, `'bottle'`, `'pour'`, `'keg'`, `'cocktail'`, `'package'`) and `pour_volume_ml` / `bottle_volume_ml`.
   - Introduce **`product_recipes`** (BOM) so selling 1 "Vodka Red Bull" automatically decrements `45 ml` of Vodka + `1` can of Red Bull from `products.stock`.
   - Support **Keg & Bottle Yield Variance** in `inventory/stock-adjustment.html` (e.g., `'spillage'`, `'comp'`, `'overpour'` alongside existing `'damage'`/`'lost'`).
2. **Open Bar Tabs & Split Tender**
   - Introduce `bar_tabs` linked to `sales` (or promoting a tab to a finalized `sales` row on close).
   - Support **Hold / Open Tab** (name, card last-4 / pre-auth reference, bartender `user_id`), **Add Rounds**, **Transfer Tab** (bar → VIP table or bartender → bartender), **Split Bill** (equal or by item), and **Tip** capture.
3. **Fast-Bar POS (`sales/add-sale.html` & `assets/js/pos.js`)**
   - High-contrast **Dark-Mode Quick-Tap Grid** with category tabs (Cocktails, Shots, Beers, Bottles, Mixers) and modifier prompts (Neat, Rocks, Double, Mixer).
   - Speed-rail favorites pinned to the top row; optional barcode/RFID wristband scan for tab lookup.
   - **Manager PIN Override** modal for comps, discounts > threshold, and post-send item voids.

---

### Phase 2: VIP Tables, Bottle Service & Minimum Spend
**Goal**: Manage high-margin VIP bookings, bottle presentations, and minimum-spend compliance.

1. **Floorplan & Table Management**
   - Define **Zones** (Main Room, Mezzanine, Patio, Backstage) and **Tables** (`vip_tables`) with `capacity`, `default_min_spend`, and `map_x` / `map_y` coordinates.
   - Live table status: `Available`, `Reserved`, `Seated`, `Min-Met`, `Settled`.
2. **Reservations & Bottle Service Packages**
   - `table_reservations` tracking guest (`customer_id`), party size, arrival time, deposit paid, `min_spend_required`, assigned `vip_host_id`, and `promoter_id`.
   - **Minimum Spend Progress Bar** on the VIP POS view: shows `current_spend / min_spend_required` (excluding tax/gratuity, configurable in `store_settings.preferences`).
   - **Bottle Service Workflow**: Selecting a bottle package prompts for mixers/chasers (0-cost included items linked via `product_recipes`) and triggers a **Bottle Runner / Kitchen-Bar Ticket** with table number and sparkler/presentation flag.
   - **Auto-Gratuity**: Configurable automatic service charge (e.g., 18–20%) applied to VIP table tabs.

---

### Phase 3: Door Entry, Cover Charges, Guestlist & Wristbands
**Goal**: Unify front-of-house entry revenue, capacity compliance, and VIP guestlist flow with the main POS and CRM.

1. **Events & Nightly Sessions**
   - `club_events` table for themed nights, DJ lineups, date/time window, `max_capacity`, and default cover tiers (GA, VIP, Ladies Free before 11 PM).
2. **Door Counter & Cover POS**
   - Mobile/tablet-friendly **Door Check-in View** (`door/checkin.html`) with live **In / Out Clicker** (`current_headcount / max_capacity` + fire-code alert at 90%/100%).
   - One-tap **Cover Charge** collection (Cash/Card/QR) that logs directly into `sales` under a `Cover Charge` category.
3. **Guestlist & Wristbands**
   - `guestlist_entries` linked to `club_events` and `promoter_id` (plus-ones allowed, free/reduced-cover cutoff time, check-in timestamp).
   - **Wristband / Pass Issuance**: Assign serialized wristband/QR codes at the door or VIP check-in (`wristband_code`) for fast re-entry and optional **Cashless Tab Linking**.

---

### Phase 4: Happy Hour / Dynamic Pricing, Promoter Commissions & Shift Z-Reports
**Goal**: Maximize off-peak margin, automate promoter payouts, and tighten end-of-night financial reconciliation.

1. **Dynamic & Happy Hour Pricing (`price_rules`)**
   - Time-window, day-of-week, and event-based pricing rules (e.g., *Thu–Fri 5 PM–8 PM: 50% off Well Drinks*, or *After 1 AM Bottle Surge*).
   - `pos.js` and `POST /api/sales` / `POST /api/tabs/:id/items` evaluate active `price_rules` server-side to prevent client tampering.
2. **Promoter Attribution & Commissions**
   - Track `promoter_id` on `guestlist_entries`, `table_reservations`, and `bar_tabs`.
   - Configurable commission rules (e.g., `$5/head` on guestlist check-ins, `10%` of net bottle spend) with a **Promoter Payout Report** (`reports/promoter-report.html`) and one-click conversion to an `expenses` payout record.
3. **Shift Management & Nightlife Z-Reports**
   - `shifts` table (`opened_by`, `opened_at`, `opening_cash`, `closed_at`, `closing_cash_counted`, `expected_cash`, `variance`, `tips_total`, `status`).
   - **Business-Day Cutoff**: Configurable rollover hour (e.g., `05:00` in `store_settings.preferences.business_day_cutoff`) so a Friday night shift ending Saturday at 3:30 AM rolls into Friday's nightlife report.
   - **Z-Report PDF Export** (extending `assets/js/pdf-export.js`): Gross sales, comps/voids, cover charges, bottle service, tax, tips, cash variance, and category breakdown.

---

## 3. Concrete PostgreSQL Schema Extensions

All changes below extend `invenza/server/schema.sql` cleanly without breaking existing retail queries.

### A. Alterations to Existing Tables

```sql
-- 1. Support fractional pours/kegs in products & sale_items
ALTER TABLE products
  ALTER COLUMN stock TYPE NUMERIC(12, 3) USING stock::NUMERIC(12, 3),
  ALTER COLUMN min_stock TYPE NUMERIC(12, 3) USING min_stock::NUMERIC(12, 3),
  ADD COLUMN IF NOT EXISTS product_type VARCHAR(30) DEFAULT 'retail', -- 'retail','bottle','pour','keg','cocktail','package'
  ADD COLUMN IF NOT EXISTS bottle_volume_ml NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS pour_volume_ml NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS bar_station VARCHAR(50) DEFAULT 'main_bar'; -- 'main_bar','vip_bar','door'

ALTER TABLE sale_items
  ALTER COLUMN quantity TYPE NUMERIC(12, 3) USING quantity::NUMERIC(12, 3),
  ADD COLUMN IF NOT EXISTS modifiers JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_comp BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS voided_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- 2. Extend sales for tabs, tips, shifts, events & promoters
ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS sale_type VARCHAR(30) DEFAULT 'pos', -- 'pos','bar_tab','vip_table','cover'
  ADD COLUMN IF NOT EXISTS tip_amount NUMERIC(10, 2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS service_charge NUMERIC(10, 2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS shift_id INTEGER,
  ADD COLUMN IF NOT EXISTS event_id INTEGER,
  ADD COLUMN IF NOT EXISTS promoter_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- 3. Extend users for club roles & quick-switch PINs
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS pin_hash VARCHAR(255), -- 4-6 digit fast bartender/manager PIN
  ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5, 2) DEFAULT 0.00;
```

### B. New Tables

```sql
-- 1. Product Recipes / Bill of Materials (Cocktails & Bottle Packages)
CREATE TABLE IF NOT EXISTS product_recipes (
  id SERIAL PRIMARY KEY,
  parent_product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  ingredient_product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity_deducted NUMERIC(12, 3) NOT NULL, -- e.g. 45.000 (ml) or 1.000 (can)
  unit VARCHAR(30) DEFAULT 'ml',
  UNIQUE (parent_product_id, ingredient_product_id)
);

-- 2. Shifts (Bartender / Door / Register Sessions)
CREATE TABLE IF NOT EXISTS shifts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  station VARCHAR(50) NOT NULL DEFAULT 'main_bar',
  opening_cash NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  closing_cash_counted NUMERIC(10, 2),
  expected_cash NUMERIC(10, 2),
  cash_variance NUMERIC(10, 2),
  total_tips NUMERIC(10, 2) DEFAULT 0.00,
  status VARCHAR(20) DEFAULT 'Open', -- 'Open', 'Closed'
  opened_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  closed_at TIMESTAMP WITH TIME ZONE,
  notes TEXT
);

-- 3. Club Events (Nightly Sessions & Capacity)
CREATE TABLE IF NOT EXISTS club_events (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  event_date DATE NOT NULL,
  starts_at TIMESTAMP WITH TIME ZONE NOT NULL,
  ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
  max_capacity INTEGER NOT NULL DEFAULT 300,
  current_headcount INTEGER NOT NULL DEFAULT 0,
  ga_cover_price NUMERIC(10, 2) DEFAULT 20.00,
  vip_cover_price NUMERIC(10, 2) DEFAULT 50.00,
  status VARCHAR(30) DEFAULT 'Scheduled', -- 'Scheduled','Live','Ended'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. VIP Tables & Floorplan
CREATE TABLE IF NOT EXISTS vip_tables (
  id SERIAL PRIMARY KEY,
  table_code VARCHAR(30) NOT NULL UNIQUE, -- e.g. 'VIP-1', 'BOOTH-A'
  zone VARCHAR(80) NOT NULL DEFAULT 'Main Room',
  capacity INTEGER NOT NULL DEFAULT 6,
  default_min_spend NUMERIC(10, 2) NOT NULL DEFAULT 500.00,
  map_x INTEGER DEFAULT 0,
  map_y INTEGER DEFAULT 0,
  status VARCHAR(30) DEFAULT 'Available' -- 'Available','Reserved','Seated','Maintenance'
);

-- 5. VIP Table Reservations
CREATE TABLE IF NOT EXISTS table_reservations (
  id SERIAL PRIMARY KEY,
  event_id INTEGER REFERENCES club_events(id) ON DELETE SET NULL,
  table_id INTEGER NOT NULL REFERENCES vip_tables(id) ON DELETE RESTRICT,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  guest_name VARCHAR(150) NOT NULL,
  guest_phone VARCHAR(50),
  party_size INTEGER NOT NULL DEFAULT 4,
  min_spend_required NUMERIC(10, 2) NOT NULL DEFAULT 500.00,
  deposit_paid NUMERIC(10, 2) DEFAULT 0.00,
  vip_host_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  promoter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(30) DEFAULT 'Confirmed', -- 'Confirmed','Seated','Completed','No-Show','Cancelled'
  reserved_for TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Open Bar & VIP Tabs
CREATE TABLE IF NOT EXISTS bar_tabs (
  id SERIAL PRIMARY KEY,
  tab_number VARCHAR(50) NOT NULL UNIQUE,
  tab_name VARCHAR(150) NOT NULL, -- Guest name or 'VIP-1'
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  table_id INTEGER REFERENCES vip_tables(id) ON DELETE SET NULL,
  reservation_id INTEGER REFERENCES table_reservations(id) ON DELETE SET NULL,
  event_id INTEGER REFERENCES club_events(id) ON DELETE SET NULL,
  opened_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  promoter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  card_last4 VARCHAR(4),
  preauth_ref VARCHAR(100),
  min_spend NUMERIC(10, 2) DEFAULT 0.00,
  subtotal NUMERIC(10, 2) DEFAULT 0.00,
  tax NUMERIC(10, 2) DEFAULT 0.00,
  service_charge NUMERIC(10, 2) DEFAULT 0.00,
  discount NUMERIC(10, 2) DEFAULT 0.00,
  tip_amount NUMERIC(10, 2) DEFAULT 0.00,
  total NUMERIC(10, 2) DEFAULT 0.00,
  status VARCHAR(30) DEFAULT 'Open', -- 'Open','Closed','Voided'
  sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
  opened_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  closed_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS bar_tab_items (
  id SERIAL PRIMARY KEY,
  tab_id INTEGER NOT NULL REFERENCES bar_tabs(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name VARCHAR(255) NOT NULL,
  quantity NUMERIC(12, 3) NOT NULL DEFAULT 1,
  unit_price NUMERIC(10, 2) NOT NULL,
  total_price NUMERIC(10, 2) NOT NULL,
  modifiers JSONB DEFAULT '[]'::jsonb,
  is_comp BOOLEAN DEFAULT FALSE,
  added_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Guestlist & Wristbands
CREATE TABLE IF NOT EXISTS guestlist_entries (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES club_events(id) ON DELETE CASCADE,
  guest_name VARCHAR(150) NOT NULL,
  guest_phone VARCHAR(50),
  plus_ones INTEGER DEFAULT 0,
  checked_in_count INTEGER DEFAULT 0,
  cover_type VARCHAR(30) DEFAULT 'Free', -- 'Free','Reduced','VIP'
  cutoff_time TIME,
  promoter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  wristband_code VARCHAR(80),
  checked_in_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Happy Hour & Dynamic Pricing Rules
CREATE TABLE IF NOT EXISTS price_rules (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  rule_type VARCHAR(30) NOT NULL, -- 'happy_hour','surge','vip_discount'
  category VARCHAR(100), -- NULL = all categories
  product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
  discount_percent NUMERIC(5, 2) DEFAULT 0.00,
  fixed_price NUMERIC(10, 2),
  days_of_week INTEGER[] DEFAULT '{0,1,2,3,4,5,6}', -- 0=Sun..6=Sat
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Recommended Indexes
CREATE INDEX IF NOT EXISTS idx_bar_tabs_status ON bar_tabs(status);
CREATE INDEX IF NOT EXISTS idx_bar_tabs_table_id ON bar_tabs(table_id);
CREATE INDEX IF NOT EXISTS idx_bar_tab_items_tab_id ON bar_tab_items(tab_id);
CREATE INDEX IF NOT EXISTS idx_table_res_event_date ON table_reservations(event_id, reserved_for);
CREATE INDEX IF NOT EXISTS idx_guestlist_event_name ON guestlist_entries(event_id, guest_name);
CREATE INDEX IF NOT EXISTS idx_shifts_user_status ON shifts(user_id, status);
```

---

## 4. New API Endpoints

Mount new route modules in `invenza/server/index.js` and add corresponding methods to `invenza/assets/js/api.js`:

### `server/routes/tabs.js` → `/api/tabs`
- `GET /api/tabs?status=Open` — List open/closed bar & VIP tabs with item counts and min-spend progress.
- `POST /api/tabs` — Open a new bar tab (optional `table_id`, `card_last4`, `preauth_ref`, `promoter_id`).
- `POST /api/tabs/:id/items` — Add round/items to an open tab, apply active `price_rules`, and decrement inventory (including `product_recipes` ingredients).
- `PATCH /api/tabs/:id/transfer` — Transfer tab to another `table_id` or `opened_by` bartender.
- `POST /api/tabs/:id/split` — Split selected `bar_tab_items` into a new tab or partial payment.
- `POST /api/tabs/:id/close` — Finalize payment (`payment_method`, `tip_amount`, `service_charge`), create a `sales` + `sale_items` record, update `customers.total_spent`, and mark tab `Closed`.

### `server/routes/vip.js` → `/api/vip`
- `GET /api/vip/tables` — Floorplan list with live status and active tab/reservation join.
- `POST /api/vip/tables` / `PATCH /api/vip/tables/:id` — Create/update table layout, zone, capacity, `default_min_spend`.
- `GET /api/vip/reservations?event_id=...` — List reservations for an event/night.
- `POST /api/vip/reservations` — Book table + record deposit.
- `POST /api/vip/reservations/:id/seat` — Mark `Seated`, update `vip_tables.status`, and auto-open a linked `bar_tabs` record with `min_spend`.

### `server/routes/door.js` → `/api/door`
- `GET /api/door/events` & `POST /api/door/events` — Manage `club_events` and capacity limits.
- `POST /api/door/events/:id/headcount` — Increment/decrement `current_headcount` (`+1` / `-1`).
- `POST /api/door/cover` — Quick-sell GA/VIP cover charge (creates `sales` row with `sale_type='cover'`, optional `wristband_code`).
- `GET /api/door/guestlist?event_id=...&q=...` & `POST /api/door/guestlist` — Search/add guestlist entries.
- `POST /api/door/guestlist/:id/checkin` — Check in guest + plus-ones, increment headcount, and assign `wristband_code`.

### `server/routes/shifts.js` → `/api/shifts`
- `POST /api/shifts/open` — Start a bartender/door shift with `opening_cash` (supports PIN login).
- `GET /api/shifts/current` — Get active shift totals.
- `POST /api/shifts/:id/close` — Submit `closing_cash_counted`, calculate `expected_cash` & `cash_variance`, and generate Z-Report summary.

### `server/routes/pricing.js` & `server/routes/reports.js`
- `GET / POST / PATCH /api/pricing/rules` — Manage `price_rules` and evaluate active prices (`GET /api/pricing/active`).
- `GET /api/reports/z-report?shift_id=...` — Nightly Z-Report data (sales by `sale_type`, comps, voids, tips, cash variance).
- `GET /api/reports/promoters?from=...&to=...` — Guestlist check-ins + VIP spend + calculated commissions per `promoter_id`.

---

## 5. UI/UX Additions

Follow Invenza's existing static HTML + Tailwind + `assets/js/app.js` sidebar pattern:

| Area | File(s) | Key UI/UX Changes |
| :--- | :--- | :--- |
| **Fast-Bar & Tab POS** | `sales/add-sale.html`, `assets/js/pos.js` | Add **Open Tabs Drawer** (left/top strip), **Hold Tab / Close Tab** buttons, **Split Bill** & **Tip** modals, **Modifiers** popup, and a **Dark/Night Mode** toggle for low-light bar screens. |
| **VIP Floorplan** | `vip/floorplan.html` *(new)* | Interactive zone grid showing table cards with capacity, guest name, live **Min-Spend Progress Bar**, and one-click **Open Table Tab**. |
| **VIP Reservations** | `vip/reservations.html` *(new)* | Nightly reservation calendar/table, deposit status, host & promoter assignment, and **Seat Party** action. |
| **Door & Guestlist** | `door/checkin.html` *(new)* | Large touch-friendly **+1 / -1 Capacity Gauge**, one-tap **GA / VIP Cover** buttons, live **Guestlist Search & Check-in**, and wristband scanner input. |
| **Recipes & Kegs** | `inventory/add-product.html`, `inventory/stock-adjustment.html` | Add `product_type`, `bottle_volume_ml`, `pour_volume_ml`, a **Recipe Ingredients** repeater, and `spillage`/`comp` adjustment types. |
| **Promoters & Z-Reports** | `reports/promoter-report.html`, `reports/z-report.html` *(new)* | Promoter commission leaderboard + "Record Payout Expense" button; Shift Z-Report viewer with `pdf-export.js` print support. |
| **Dashboard & Roles** | `dashboard.html`, `assets/js/dashboard.js`, `users/roles.html`, `settings/sales.html` | Add live **Capacity**, **Open Tabs Value**, **VIP Min-Spend %**, and **Bar Pour Cost %** KPIs; add `'bartender'`, `'vip_host'`, `'door_staff'`, `'promoter'` roles and `business_day_cutoff` / `auto_gratuity_percent` settings. |

---

## 6. Recommended Implementation Order

1. **Database Migration**: Apply the `schema.sql` alterations and new tables (`product_recipes`, `shifts`, `club_events`, `vip_tables`, `table_reservations`, `bar_tabs`, `bar_tab_items`, `guestlist_entries`, `price_rules`).
2. **Backend Core**: Implement `shifts.js` + `tabs.js` + recipe-aware stock deduction in `sales.js`/`tabs.js`, and wire them into `server/index.js` and `assets/js/api.js`.
3. **Bar POS Upgrade**: Update `sales/add-sale.html` and `assets/js/pos.js` for open tabs, modifiers, tips, and manager PIN overrides.
4. **VIP & Door Modules**: Build `vip.js` + `vip/floorplan.html` + `vip/reservations.html`, followed by `door.js` + `door/checkin.html`.
5. **Pricing, Promoters & Z-Reports**: Add `pricing.js`, promoter attribution, `reports/z-report.html`, and `reports/promoter-report.html`.

---

## 7. Git Branching Strategy

- **`master` (Upstream Retail POS Core)**: Remains the clean, general-purpose retail POS & inventory branch (shops, malls, standard stock/sales/purchases).
- **`pos-bar` (Dedicated Bar / Club POS Branch)**: Long-lived feature branch where all nightlife, bar tab, VIP, door, and pour-inventory capabilities live.
- **One-Way Sync (`master` → `pos-bar`)**: Pull shared core improvements and bug fixes from `master` into `pos-bar` via `git merge master`. Never merge `pos-bar` back into `master` so the retail core stays lean.
- **Conflict Minimization**: Keep bar/club-specific backend routes (`server/routes/tabs.js`, `vip.js`, `door.js`, `shifts.js`, `pricing.js`), SQL migrations (separate migration files rather than rewriting core `schema.sql` lines), and UI pages (`vip/*.html`, `door/*.html`, `reports/z-report.html`) in separate files.

