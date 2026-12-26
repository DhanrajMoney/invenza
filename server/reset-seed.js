const fs = require('fs');
const path = require('path');
const { pool, testConnection } = require('./db');
const { GROCERY_PRODUCTS } = require('./seed-grocery');
require('dotenv').config();

async function resetAndSeed() {
  const conn = await testConnection();
  if (!conn.connected) {
    console.error('❌ Cannot connect to PostgreSQL:', conn.error);
    process.exit(1);
  }

  console.log(`✅ Connected to PostgreSQL: ${conn.database}`);

  const client = await pool.connect();
  try {
    // Ensure schema is up to date
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
    await client.query(schemaSql);

    await client.query('BEGIN');

    console.log('🧹 Clearing all existing dummy data...');
    await client.query(`
      TRUNCATE TABLE
        sales_return_items,
        sales_returns,
        sale_items,
        sales,
        purchase_items,
        purchases,
        stock_adjustments,
        expenses,
        products,
        categories,
        brands,
        units,
        customers,
        suppliers,
        users,
        store_settings
      RESTART IDENTITY CASCADE
    `);

    // 1. Store Settings
    await client.query(`
      INSERT INTO store_settings (company_name, tax_number, email, phone, address, currency, currency_symbol, invoice_prefix, timezone)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    `, [
      'Invenza Fresh Mart',
      'GST-27AABCU9603R1ZM',
      'billing@invenzamart.com',
      '+1 (555) 234-8900',
      '240 Market Street, Suite 12, San Francisco, CA',
      'USD',
      '$',
      'INV-',
      'UTC'
    ]);

    // 2. Users (Admin, Manager, Cashier)
    const users = [
      { name: 'John Smith', email: 'admin@invenza.com', password_hash: 'admin123', role: 'admin', phone: '+1 555-0101', avatar: 'assets/img/avator/1.jpg' },
      { name: 'Sarah Wilson', email: 'manager@invenza.com', password_hash: 'manager123', role: 'manager', phone: '+1 555-0102', avatar: 'assets/img/avator/2.jpg' },
      { name: 'Michael Brown', email: 'cashier@invenza.com', password_hash: 'cashier123', role: 'cashier', phone: '+1 555-0103', avatar: 'assets/img/avator/3.jpg' },
    ];
    for (const u of users) {
      await client.query(
        'INSERT INTO users (name, email, password_hash, role, phone, avatar) VALUES ($1, $2, $3, $4, $5, $6)',
        [u.name, u.email, u.password_hash, u.role, u.phone, u.avatar]
      );
    }

    // 3. Units
    const units = [
      { name: 'Piece', short_code: 'pcs' },
      { name: 'Box', short_code: 'box' },
      { name: 'Pack', short_code: 'pk' },
      { name: 'Kilogram', short_code: 'kg' },
      { name: 'Liter', short_code: 'ltr' },
      { name: 'Dozen', short_code: 'dz' },
    ];
    for (const un of units) {
      await client.query('INSERT INTO units (name, short_code) VALUES ($1, $2)', [un.name, un.short_code]);
    }

    // 4. Categories (Grocery)
    const categories = [
      { name: 'Grains & Pulses', slug: 'grains-pulses', description: 'Rice, lentils, flour, and dry staples' },
      { name: 'Dairy & Eggs', slug: 'dairy-eggs', description: 'Milk, butter, cheese, and farm eggs' },
      { name: 'Cooking Oil & Spices', slug: 'cooking-oil-spices', description: 'Oils, sugar, salt, and condiments' },
      { name: 'Beverages', slug: 'beverages', description: 'Coffee, tea, and packaged drinks' },
      { name: 'Fresh Produce', slug: 'fresh-produce', description: 'Fresh fruits and vegetables' },
      { name: 'Bakery & Snacks', slug: 'bakery-snacks', description: 'Bread, pasta, and everyday snacks' },
    ];
    for (const c of categories) {
      await client.query('INSERT INTO categories (name, slug, description) VALUES ($1, $2, $3)', [c.name, c.slug, c.description]);
    }

    // 5. Brands (Grocery)
    const brands = ['Organic Harvest', 'FarmFresh', 'Golden Grain', 'Natures Brew', 'PureValley'];
    for (const b of brands) {
      await client.query('INSERT INTO brands (name, slug) VALUES ($1, $2)', [b, b.toLowerCase().replace(/[^a-z0-9]+/g, '-')]);
    }

    // 6. Products (12 Grocery Products with local SVG images)
    const prodMap = {};
    for (const p of GROCERY_PRODUCTS) {
      const res = await client.query(
        `INSERT INTO products (name, sku, category, brand, unit, stock, min_stock, purchase_price, selling_price, barcode, image, description)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *`,
        [p.name, p.sku, p.category, p.brand, p.unit, p.stock, p.min_stock, p.purchase_price, p.selling_price, p.barcode, p.image, p.description]
      );
      prodMap[p.sku] = res.rows[0];
    }

    // 7. Suppliers
    const suppliers = [
      { name: 'Golden Valley Wholesale', email: 'orders@goldenvalley.com', phone: '+1 800-555-0201', address: '120 Agro Park, Fresno, CA' },
      { name: 'FreshFarms Dairy & Produce', email: 'supply@freshfarms.com', phone: '+1 800-555-0202', address: '88 Dairy Lane, Petaluma, CA' },
      { name: 'Metro Beverage & Pantry', email: 'sales@metropantry.com', phone: '+1 800-555-0203', address: '450 Distribution Way, Oakland, CA' },
    ];
    const supMap = {};
    for (const s of suppliers) {
      const res = await client.query(
        'INSERT INTO suppliers (name, email, phone, address) VALUES ($1, $2, $3, $4) RETURNING id, name',
        [s.name, s.email, s.phone, s.address]
      );
      supMap[s.name] = res.rows[0].id;
    }

    // 8. Customers (total_spent will be calculated from exact sales below)
    const customers = [
      { name: 'Alice Johnson', email: 'alice.j@email.com', phone: '+1 555-0301', address: '12 Pine St, San Francisco, CA' },
      { name: 'Rahul Verma', email: 'rahul.v@email.com', phone: '+1 555-0302', address: '45 Cedar Ave, San Jose, CA' },
      { name: 'Fatima Al-Mansoor', email: 'fatima.m@email.com', phone: '+1 555-0303', address: '78 Bay Rd, Oakland, CA' },
      { name: 'David Miller', email: 'david.m@email.com', phone: '+1 555-0304', address: '90 Oak Blvd, Berkeley, CA' },
      { name: 'Walk-in Customer', email: 'walkin@invenzamart.com', phone: 'N/A', address: 'Counter Sale' },
    ];
    const custMap = {};
    for (const c of customers) {
      const res = await client.query(
        'INSERT INTO customers (name, email, phone, address, total_spent) VALUES ($1, $2, $3, $4, 0) RETURNING id, name',
        [c.name, c.email, c.phone, c.address]
      );
      custMap[c.name] = res.rows[0].id;
    }

    // 9. Purchases & Purchase Items (exact totals)
    const purchaseOrders = [
      {
        po_number: 'PO-00101',
        supplier_name: 'Golden Valley Wholesale',
        status: 'Received',
        items: [
          { sku: 'GRC-001', qty: 60 }, // 60 * 9.50 = 570.00
          { sku: 'GRC-012', qty: 64 }, // 64 * 1.80 = 115.20
          { sku: 'GRC-007', qty: 55 }, // 55 * 2.20 = 121.00
        ]
      },
      {
        po_number: 'PO-00102',
        supplier_name: 'FreshFarms Dairy & Produce',
        status: 'Received',
        items: [
          { sku: 'GRC-002', qty: 48 }, // 48 * 1.40 = 67.20
          { sku: 'GRC-005', qty: 40 }, // 40 * 2.10 = 84.00
          { sku: 'GRC-008', qty: 36 }, // 36 * 2.40 = 86.40
          { sku: 'GRC-011', qty: 20 }, // 20 * 2.30 = 46.00
        ]
      },
      {
        po_number: 'PO-00103',
        supplier_name: 'Metro Beverage & Pantry',
        status: 'Received',
        items: [
          { sku: 'GRC-003', qty: 32 }, // 32 * 7.50 = 240.00
          { sku: 'GRC-004', qty: 28 }, // 28 * 5.80 = 162.40
          { sku: 'GRC-010', qty: 44 }, // 44 * 3.00 = 132.00
        ]
      },
    ];

    for (const po of purchaseOrders) {
      let poTotal = 0;
      for (const it of po.items) {
        const p = prodMap[it.sku];
        poTotal += it.qty * parseFloat(p.purchase_price);
      }
      const poRes = await client.query(
        'INSERT INTO purchases (po_number, supplier_id, supplier_name, total, status) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [po.po_number, supMap[po.supplier_name], po.supplier_name, poTotal.toFixed(2), po.status]
      );
      for (const it of po.items) {
        const p = prodMap[it.sku];
        const cost = parseFloat(p.purchase_price);
        await client.query(
          'INSERT INTO purchase_items (purchase_id, product_id, product_name, sku, quantity, unit_cost, total_cost) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [poRes.rows[0].id, p.id, p.name, p.sku, it.qty, cost, (it.qty * cost).toFixed(2)]
        );
      }
    }

    // 10. Sales & Sale Items (exact math: total = subtotal + tax - discount)
    const salesOrders = [
      {
        invoice_no: 'INV-000101',
        customer_name: 'Alice Johnson',
        payment_method: 'Credit Card',
        status: 'Paid',
        taxRate: 0.05,
        discount: 0,
        items: [
          { sku: 'GRC-001', qty: 4 },
          { sku: 'GRC-003', qty: 2 },
          { sku: 'GRC-004', qty: 2 },
        ]
      },
      {
        invoice_no: 'INV-000102',
        customer_name: 'Rahul Verma',
        payment_method: 'Cash',
        status: 'Paid',
        taxRate: 0.05,
        discount: 2.00,
        items: [
          { sku: 'GRC-001', qty: 2 },
          { sku: 'GRC-012', qty: 5 },
          { sku: 'GRC-007', qty: 3 },
        ]
      },
      {
        invoice_no: 'INV-000103',
        customer_name: 'Fatima Al-Mansoor',
        payment_method: 'Bank Transfer',
        status: 'Paid',
        taxRate: 0.05,
        discount: 0,
        items: [
          { sku: 'GRC-003', qty: 5 },
          { sku: 'GRC-010', qty: 6 },
          { sku: 'GRC-008', qty: 4 },
        ]
      },
      {
        invoice_no: 'INV-000104',
        customer_name: 'David Miller',
        payment_method: 'Credit Card',
        status: 'Pending',
        taxRate: 0.05,
        discount: 0,
        items: [
          { sku: 'GRC-004', qty: 4 },
          { sku: 'GRC-005', qty: 6 },
          { sku: 'GRC-009', qty: 8 },
        ]
      },
      {
        invoice_no: 'INV-000105',
        customer_name: 'Walk-in Customer',
        payment_method: 'Cash',
        status: 'Paid',
        taxRate: 0.05,
        discount: 0,
        items: [
          { sku: 'GRC-002', qty: 6 },
          { sku: 'GRC-006', qty: 4 },
          { sku: 'GRC-011', qty: 3 },
        ]
      },
      {
        invoice_no: 'INV-000106',
        customer_name: 'Alice Johnson',
        payment_method: 'Cash',
        status: 'Paid',
        taxRate: 0.05,
        discount: 5.00,
        items: [
          { sku: 'GRC-001', qty: 10 },
          { sku: 'GRC-003', qty: 4 },
          { sku: 'GRC-010', qty: 5 },
        ]
      },
    ];

    for (const s of salesOrders) {
      let subtotal = 0;
      for (const it of s.items) {
        const p = prodMap[it.sku];
        subtotal += it.qty * parseFloat(p.selling_price);
      }
      const tax = +(subtotal * s.taxRate).toFixed(2);
      const discount = +Number(s.discount || 0).toFixed(2);
      const total = +(subtotal + tax - discount).toFixed(2);

      const saleRes = await client.query(
        `INSERT INTO sales (invoice_no, customer_id, customer_name, subtotal, tax, discount, total, payment_method, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [s.invoice_no, custMap[s.customer_name], s.customer_name, subtotal.toFixed(2), tax, discount, total, s.payment_method, s.status]
      );

      for (const it of s.items) {
        const p = prodMap[it.sku];
        const unitPrice = parseFloat(p.selling_price);
        await client.query(
          `INSERT INTO sale_items (sale_id, product_id, product_name, sku, quantity, unit_price, total_price)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [saleRes.rows[0].id, p.id, p.name, p.sku, it.qty, unitPrice, (it.qty * unitPrice).toFixed(2)]
        );
      }

      // Update customer total_spent accurately
      await client.query(
        'UPDATE customers SET total_spent = total_spent + $1 WHERE id = $2',
        [total, custMap[s.customer_name]]
      );
    }

    // 11. Expenses (clean operating expenses)
    const expenses = [
      { category: 'Warehouse Rent & Facility', amount: 650.00, description: 'Monthly Grocery Storefront & Storage Rent', payment_method: 'Bank Transfer' },
      { category: 'Utilities & Bills', amount: 185.00, description: 'Electricity & Dairy Cold-Storage Refrigeration', payment_method: 'Credit Card' },
      { category: 'Packaging & Freight', amount: 75.00, description: 'Paper Carry Bags & Produce Crates', payment_method: 'Petty Cash' },
      { category: 'Software & IT', amount: 45.00, description: 'Cloud Backup & POS Internet', payment_method: 'Credit Card' },
    ];
    for (const ex of expenses) {
      await client.query(
        'INSERT INTO expenses (category, amount, description, payment_method, date) VALUES ($1, $2, $3, $4, CURRENT_DATE)',
        [ex.category, ex.amount, ex.description, ex.payment_method]
      );
    }

    // 12. Sales Return & Stock Adjustment (clean audit records)
    await client.query(
      `INSERT INTO sales_returns (return_no, sale_id, invoice_no, customer_name, refund_amount, reason, status)
       VALUES ('SRET-0001', 2, 'INV-000102', 'Rahul Verma', 3.79, 'Damaged outer sugar pack', 'Approved')`
    );
    await client.query(
      `INSERT INTO stock_adjustments (product_id, product_name, type, quantity, reason, adjusted_by)
       VALUES ($1, $2, 'damage', 2, 'Expired dairy pack write-off', 'Sarah Wilson')`,
      [prodMap['GRC-011'].id, prodMap['GRC-011'].name]
    );

    await client.query('COMMIT');
    await client.query('ANALYZE');
    console.log('✅ All dummy data wiped and clean, consistent grocery dataset seeded!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Error resetting & seeding database:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

resetAndSeed();
