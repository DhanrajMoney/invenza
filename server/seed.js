const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config();

// Ensure the target database exists (creates it on 'postgres' default db if missing)
async function ensureDatabaseExists() {
  let dbUrl = process.env.DATABASE_URL ? process.env.DATABASE_URL.trim() : null;

  if (!dbUrl) {
    const user = (process.env.DB_USER || 'postgres').trim();
    const pass = (process.env.DB_PASSWORD || '').trim();
    const host = (process.env.DB_HOST || 'localhost').trim();
    const port = (process.env.DB_PORT || '5432').trim();
    const name = (process.env.DB_NAME || 'inventorydesk').trim();
    dbUrl = `postgresql://${user}:${encodeURIComponent(pass)}@${host}:${port}/${name}`;
  }

  try {
    const urlObj = new URL(dbUrl);
    const targetDb = urlObj.pathname.replace('/', '') || 'inventorydesk';
    if (targetDb === 'postgres') return;

    urlObj.pathname = '/postgres';
    const adminClient = new Client({ connectionString: urlObj.toString() });
    await adminClient.connect();

    const checkRes = await adminClient.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [targetDb]
    );

    if (checkRes.rows.length === 0) {
      console.log(`🔨 Database "${targetDb}" does not exist yet. Creating it automatically...`);
      await adminClient.query(`CREATE DATABASE "${targetDb}"`);
      console.log(`✅ Database "${targetDb}" created successfully!`);
    }
    await adminClient.end();
  } catch (err) {
    console.log(`ℹ️ Database check status: ${err.message}`);
  }
}

async function seed() {
  console.log('🔄 Checking database connection...');
  await ensureDatabaseExists();

  const { pool, testConnection } = require('./db');
  const connStatus = await testConnection();
  if (!connStatus.connected) {
    console.error('❌ Could not connect to PostgreSQL database:');
    console.error(`   ${connStatus.error}`);
    console.error('\n👉 Please check your DATABASE_URL in .env before running seed.');
    process.exit(1);
  }

  console.log(`✅ Connected to database: ${connStatus.database}`);

  try {
    // 1. Run Schema
    console.log('📦 Applying enterprise schema (server/schema.sql)...');
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
    await pool.query(schemaSql);
    console.log('✅ All 16 database tables verified/created successfully.');

    // 2. Truncate existing data so only fresh liquor store data remains
    console.log('🧹 Truncating existing data (RESTART IDENTITY CASCADE)...');
    await pool.query(`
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

    console.log('🍾 Seeding realistic liquor store demo data...');

    // 1. Store Settings
    await pool.query(`
      INSERT INTO store_settings (company_name, tax_number, email, phone, address, currency, currency_symbol, invoice_prefix)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [
      'Invenza Spirits & Wine',
      'LIQ-US-8849201',
      'orders@invenzaspirits.com',
      '+1 (555) 390-4821',
      '420 Oak Barrel Blvd, Suite 100, Louisville, KY 40202',
      'USD',
      '$',
      'INV-'
    ]);

    // 2. Users (Preserved Admin, Manager, Cashier login accounts)
    const users = [
      { name: 'John Smith', email: 'admin@invenza.com', password_hash: 'admin123', role: 'admin', phone: '+1 555-0101', avatar: 'assets/img/avator/1.jpg' },
      { name: 'Sarah Wilson', email: 'manager@invenza.com', password_hash: 'manager123', role: 'manager', phone: '+1 555-0102', avatar: 'assets/img/avator/2.jpg' },
      { name: 'Michael Brown', email: 'cashier@invenza.com', password_hash: 'cashier123', role: 'cashier', phone: '+1 555-0103', avatar: 'assets/img/avator/3.jpg' },
    ];
    for (const u of users) {
      await pool.query(`
        INSERT INTO users (name, email, password_hash, role, phone, avatar)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [u.name, u.email, u.password_hash, u.role, u.phone, u.avatar]);
    }

    // 3. Units
    const units = [
      { name: 'Bottle 750ml', short_code: '750ml' },
      { name: 'Bottle 1L', short_code: '1L' },
      { name: 'Bottle 1.75L', short_code: '1.75L' },
      { name: 'Bottle 375ml', short_code: '375ml' },
      { name: '4-Pack', short_code: '4pk' },
      { name: '6-Pack', short_code: '6pk' },
      { name: 'Case 12x', short_code: 'cs12' },
      { name: 'Can 330ml', short_code: '330ml' },
    ];
    for (const un of units) {
      await pool.query(
        'INSERT INTO units (name, short_code) VALUES ($1, $2)',
        [un.name, un.short_code]
      );
    }

    // 4. Categories
    const categories = [
      { name: 'Whiskey', slug: 'whiskey', description: 'Scotch, Bourbon, Rye, and Tennessee whiskeys' },
      { name: 'Vodka', slug: 'vodka', description: 'Imported and craft distilled vodkas' },
      { name: 'Gin', slug: 'gin', description: 'London dry, botanical, and small-batch gins' },
      { name: 'Rum', slug: 'rum', description: 'White, spiced, and aged Caribbean rums' },
      { name: 'Tequila', slug: 'tequila', description: 'Blanco, reposado, and añejo agave spirits' },
      { name: 'Wine', slug: 'wine', description: 'Red, white, rosé, and sparkling Champagne' },
      { name: 'Beer', slug: 'beer', description: 'Craft lagers, IPAs, and imported multipacks' },
      { name: 'Craft Beer', slug: 'craft-beer', description: 'Small-batch IPAs, pale ales, stouts, and craft brews' },
      { name: 'Mixers & Garnishes', slug: 'mixers-garnishes', description: 'Tonic waters, ginger beer, bitters, and bar mixers' },
    ];
    for (const cat of categories) {
      await pool.query(
        'INSERT INTO categories (name, slug, description) VALUES ($1, $2, $3)',
        [cat.name, cat.slug, cat.description]
      );
    }

    // 5. Brands
    const brands = [
      'Johnnie Walker', 'Jack Daniel\'s', 'Maker\'s Mark', 'Grey Goose',
      'Tito\'s', 'Hendrick\'s', 'Bacardi', 'Patrón',
      'Moët & Chandon', 'Caymus', 'Heineken', 'Fever-Tree',
      'Sierra Nevada', 'Lagunitas', 'Stone Brewing', 'Founders'
    ];
    for (const b of brands) {
      await pool.query(
        'INSERT INTO brands (name, slug) VALUES ($1, $2)',
        [b, b.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')]
      );
    }

    // 6. Customers
    const customers = [
      { name: 'The Copper Tap Lounge', email: 'purchasing@coppertap.com', phone: '+1 555-2011', address: '118 Bourbon St, Louisville, KY', total_spent: 2450.00 },
      { name: 'Harborview Bistro', email: 'bar@harborviewbistro.com', phone: '+1 555-2044', address: '89 Waterfront Pier, Seattle, WA', total_spent: 1890.50 },
      { name: 'Oakwood Country Club', email: 'cellar@oakwoodcc.org', phone: '+1 555-2078', address: '500 Fairway Dr, Austin, TX', total_spent: 3120.00 },
      { name: 'Marcus Vance', email: 'marcus.vance@email.com', phone: '+1 555-2093', address: '742 Maple Ave, Denver, CO', total_spent: 425.00 },
      { name: 'Elena Rostova', email: 'elena.r@email.com', phone: '+1 555-2105', address: '310 Elm St, Chicago, IL', total_spent: 290.00 },
    ];
    const customerMap = {};
    for (const c of customers) {
      const res = await pool.query(
        'INSERT INTO customers (name, email, phone, address, total_spent) VALUES ($1, $2, $3, $4, $5) RETURNING id, name',
        [c.name, c.email, c.phone, c.address, c.total_spent]
      );
      customerMap[c.name] = res.rows[0].id;
    }

    // 7. Suppliers / Liquor Distributors
    const suppliers = [
      { name: 'Southern Glazer\'s Wine & Spirits', email: 'orders@southernglazers.example.com', phone: '+1 800-555-0140', address: '1600 Spirits Way, Miami, FL' },
      { name: 'Republic National Distributing', email: 'dispatch@rndc.example.com', phone: '+1 800-555-0141', address: '900 Vintage Pkwy, Dallas, TX' },
      { name: 'Breakthru Beverage Group', email: 'supply@breakthrubev.example.com', phone: '+1 800-555-0142', address: '350 Malt Rd, Chicago, IL' },
    ];
    const supplierMap = {};
    for (const s of suppliers) {
      const supRes = await pool.query(
        'INSERT INTO suppliers (name, email, phone, address) VALUES ($1, $2, $3, $4) RETURNING id, name',
        [s.name, s.email, s.phone, s.address]
      );
      supplierMap[s.name] = supRes.rows[0].id;
    }

    // 8. Products (15 realistic liquor products, including low-stock items)
    const products = [
      { name: 'Johnnie Walker Black Label 12Y', sku: 'WHK-JW-001', barcode: '5000267023656', category: 'Whiskey', brand: 'Johnnie Walker', unit: 'Bottle 750ml', stock: 28, min_stock: 10, purchase_price: 26.50, selling_price: 39.99, description: '12-year-old blended Scotch whisky with smoky vanilla notes', image: 'assets/img/products/whiskey-jw.jpg' },
      { name: 'Jack Daniel\'s Old No. 7', sku: 'WHK-JD-002', barcode: '082184090466', category: 'Whiskey', brand: 'Jack Daniel\'s', unit: 'Bottle 750ml', stock: 42, min_stock: 12, purchase_price: 18.00, selling_price: 27.99, description: 'Classic charcoal-mellowed Tennessee whiskey', image: 'assets/img/products/whiskey-jd.jpg' },
      { name: 'Maker\'s Mark Bourbon', sku: 'WHK-MM-003', barcode: '085246139431', category: 'Whiskey', brand: 'Maker\'s Mark', unit: 'Bottle 750ml', stock: 6, min_stock: 10, purchase_price: 21.00, selling_price: 32.99, description: 'Small-batch Kentucky straight bourbon with red winter wheat', image: 'assets/img/products/whiskey-mm.jpg' },
      { name: 'Grey Goose Original Vodka', sku: 'VOD-GG-004', barcode: '080480280024', category: 'Vodka', brand: 'Grey Goose', unit: 'Bottle 750ml', stock: 24, min_stock: 8, purchase_price: 24.00, selling_price: 36.99, description: 'French wheat vodka distilled in Picardie', image: 'assets/img/products/vodka-gg.jpg' },
      { name: 'Tito\'s Handmade Vodka', sku: 'VOD-TT-005', barcode: '619947000037', category: 'Vodka', brand: 'Tito\'s', unit: 'Bottle 1.75L', stock: 19, min_stock: 8, purchase_price: 25.00, selling_price: 38.99, description: 'Gluten-free corn-distilled Austin craft vodka', image: 'assets/img/products/vodka-titos.jpg' },
      { name: 'Hendrick\'s Gin', sku: 'GIN-HD-006', barcode: '083664868735', category: 'Gin', brand: 'Hendrick\'s', unit: 'Bottle 750ml', stock: 4, min_stock: 8, purchase_price: 27.00, selling_price: 41.99, description: 'Scottish gin infused with rose petal and cucumber', image: 'assets/img/products/gin-hendricks.jpg' },
      { name: 'Bacardi Superior White Rum', sku: 'RUM-BC-007', barcode: '080480015404', category: 'Rum', brand: 'Bacardi', unit: 'Bottle 1L', stock: 35, min_stock: 10, purchase_price: 14.50, selling_price: 22.99, description: 'Light, crisp white rum ideal for mojitos and daiquiris', image: 'assets/img/products/rum-bacardi.jpg' },
      { name: 'Patrón Silver Tequila', sku: 'TEQ-PT-008', barcode: '721733000012', category: 'Tequila', brand: 'Patrón', unit: 'Bottle 750ml', stock: 15, min_stock: 6, purchase_price: 36.00, selling_price: 52.99, description: '100% Weber Blue Agave ultra-premium silver tequila', image: 'assets/img/products/tequila-patron.jpg' },
      { name: 'Moët & Chandon Impérial Brut', sku: 'WIN-MC-009', barcode: '3185370001233', category: 'Wine', brand: 'Moët & Chandon', unit: 'Bottle 750ml', stock: 3, min_stock: 6, purchase_price: 42.00, selling_price: 59.99, description: 'Iconic French Champagne with vibrant orchard fruit notes', image: 'assets/img/products/wine-moet.jpg' },
      { name: 'Caymus Cabernet Sauvignon', sku: 'WIN-CY-010', barcode: '737024000011', category: 'Wine', brand: 'Caymus', unit: 'Bottle 750ml', stock: 11, min_stock: 5, purchase_price: 65.00, selling_price: 94.99, description: 'Rich Napa Valley Cabernet Sauvignon with cocoa and cassis', image: 'assets/img/products/wine-caymus.jpg' },
      { name: 'Heineken Lager 6-Pack', sku: 'BER-HK-011', barcode: '072890000163', category: 'Beer', brand: 'Heineken', unit: '6-Pack', stock: 54, min_stock: 15, purchase_price: 7.50, selling_price: 12.99, description: 'Crisp European pale lager 6x 330ml bottles', image: 'assets/img/products/beer-heineken6.jpg' },
      { name: 'Heineken Lager Case 12x', sku: 'BER-HK-012', barcode: '072890000125', category: 'Beer', brand: 'Heineken', unit: 'Case 12x', stock: 22, min_stock: 8, purchase_price: 14.00, selling_price: 22.99, description: '12-bottle case of European pale lager', image: 'assets/img/products/beer-heineken12.jpg' },
      { name: 'Fever-Tree Premium Indian Tonic', sku: 'MIX-FT-013', barcode: '5060108450010', category: 'Mixers & Garnishes', brand: 'Fever-Tree', unit: '6-Pack', stock: 40, min_stock: 12, purchase_price: 5.20, selling_price: 9.99, description: 'Natural quinine tonic water for gin & tonics', image: 'assets/img/products/mixer-tonic.jpg' },
      { name: 'Fever-Tree Ginger Beer', sku: 'MIX-FT-014', barcode: '5060108450027', category: 'Mixers & Garnishes', brand: 'Fever-Tree', unit: '6-Pack', stock: 5, min_stock: 10, purchase_price: 5.20, selling_price: 9.99, description: 'Fiery brewed ginger beer for Moscow Mules', image: 'assets/img/products/mixer-ginger.jpg' },
      { name: 'Jack Daniel\'s Gentleman Jack', sku: 'WHK-JD-015', barcode: '082184083444', category: 'Whiskey', brand: 'Jack Daniel\'s', unit: 'Bottle 750ml', stock: 16, min_stock: 6, purchase_price: 24.50, selling_price: 36.99, description: 'Double-mellowed Tennessee whiskey for smooth sipping', image: 'assets/img/products/whiskey-gj.jpg' },
      { name: 'Sierra Nevada Pale Ale 6-Pack', sku: 'CBR-SN-016', barcode: '083783375215', category: 'Craft Beer', brand: 'Sierra Nevada', unit: '6-Pack', stock: 30, min_stock: 10, purchase_price: 7.80, selling_price: 12.99, description: 'Iconic American Pale Ale brewed with whole-cone Cascade hops', image: 'assets/img/products/craft-sierranevada.jpg' },
      { name: 'Lagunitas IPA 6-Pack', sku: 'CBR-LG-017', barcode: '723830000060', category: 'Craft Beer', brand: 'Lagunitas', unit: '6-Pack', stock: 24, min_stock: 10, purchase_price: 8.20, selling_price: 13.49, description: 'Well-rounded California IPA with caramel malt and bright hops', image: 'assets/img/products/craft-lagunitas.jpg' },
      { name: 'Stone Hazy IPA 6-Pack', sku: 'CBR-ST-018', barcode: '636251806127', category: 'Craft Beer', brand: 'Stone Brewing', unit: '6-Pack', stock: 5, min_stock: 8, purchase_price: 8.50, selling_price: 13.99, description: 'Juicy unfiltered Hazy IPA with El Dorado and Azacca hops', image: 'assets/img/products/craft-stone.jpg' },
      { name: 'Founders Breakfast Stout 4-Pack', sku: 'CBR-FN-019', barcode: '601878106125', category: 'Craft Beer', brand: 'Founders', unit: '4-Pack', stock: 18, min_stock: 6, purchase_price: 9.50, selling_price: 14.99, description: 'Double chocolate coffee oatmeal stout brewed with Sumatra and Kona coffee', image: 'assets/img/products/craft-founders.jpg' },
    ];

    const productMap = {};
    for (const p of products) {
      const res = await pool.query(
        `INSERT INTO products (name, sku, barcode, category, brand, unit, stock, min_stock, purchase_price, selling_price, description, image)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING id, name, sku, selling_price`,
        [p.name, p.sku, p.barcode, p.category, p.brand, p.unit, p.stock, p.min_stock, p.purchase_price, p.selling_price, p.description, p.image]
      );
      productMap[p.sku] = res.rows[0];
    }

    // 9. Sales & Sale Items
    const sales = [
      {
        invoice_no: 'INV-000201',
        customer_name: 'The Copper Tap Lounge',
        subtotal: 769.80,
        tax: 61.58,
        discount: 0.00,
        total: 831.38,
        payment_method: 'Bank Transfer',
        status: 'Paid',
        items: [
          { sku: 'WHK-JW-001', name: 'Johnnie Walker Black Label 12Y', qty: 6, price: 39.99 },
          { sku: 'VOD-GG-004', name: 'Grey Goose Original Vodka', qty: 6, price: 36.99 },
          { sku: 'TEQ-PT-008', name: 'Patrón Silver Tequila', qty: 4, price: 52.99 },
          { sku: 'MIX-FT-013', name: 'Fever-Tree Premium Indian Tonic', qty: 10, price: 9.99 },
        ]
      },
      {
        invoice_no: 'INV-000202',
        customer_name: 'Oakwood Country Club',
        subtotal: 949.84,
        tax: 75.99,
        discount: 25.00,
        total: 1000.83,
        payment_method: 'Credit Card',
        status: 'Paid',
        items: [
          { sku: 'WIN-MC-009', name: 'Moët & Chandon Impérial Brut', qty: 6, price: 59.99 },
          { sku: 'WIN-CY-010', name: 'Caymus Cabernet Sauvignon', qty: 6, price: 94.99 },
          { sku: 'MIX-FT-014', name: 'Fever-Tree Ginger Beer', qty: 2, price: 9.99 },
        ]
      },
      {
        invoice_no: 'INV-000203',
        customer_name: 'Harborview Bistro',
        subtotal: 491.82,
        tax: 39.35,
        discount: 0.00,
        total: 531.17,
        payment_method: 'Bank Transfer',
        status: 'Pending',
        items: [
          { sku: 'GIN-HD-006', name: 'Hendrick\'s Gin', qty: 4, price: 41.99 },
          { sku: 'RUM-BC-007', name: 'Bacardi Superior White Rum', qty: 6, price: 22.99 },
          { sku: 'BER-HK-012', name: 'Heineken Lager Case 12x', qty: 8, price: 22.99 },
        ]
      },
      {
        invoice_no: 'INV-000204',
        customer_name: 'Marcus Vance',
        subtotal: 120.96,
        tax: 9.68,
        discount: 0.00,
        total: 130.64,
        payment_method: 'Cash',
        status: 'Paid',
        items: [
          { sku: 'WHK-JD-002', name: 'Jack Daniel\'s Old No. 7', qty: 2, price: 27.99 },
          { sku: 'BER-HK-011', name: 'Heineken Lager 6-Pack', qty: 5, price: 12.99 },
        ]
      }
    ];

    for (const s of sales) {
      const cId = customerMap[s.customer_name] || null;
      const saleRes = await pool.query(
        `INSERT INTO sales (invoice_no, customer_id, customer_name, subtotal, tax, discount, total, payment_method, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [s.invoice_no, cId, s.customer_name, s.subtotal, s.tax, s.discount, s.total, s.payment_method, s.status]
      );

      if (saleRes.rows[0]) {
        const saleId = saleRes.rows[0].id;
        for (const item of s.items) {
          const prod = productMap[item.sku];
          await pool.query(
            `INSERT INTO sale_items (sale_id, product_id, product_name, sku, quantity, unit_price, total_price)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [saleId, prod ? prod.id : null, item.name, item.sku, item.qty, item.price, Number((item.qty * item.price).toFixed(2))]
          );
        }
      }
    }

    // 10. Purchases & Purchase Items
    const po1 = await pool.query(`
      INSERT INTO purchases (po_number, supplier_id, supplier_name, total, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `, ['PO-2026-101', supplierMap['Southern Glazer\'s Wine & Spirits'] || null, 'Southern Glazer\'s Wine & Spirits', 1620.00, 'Received']);

    if (po1.rows[0]) {
      const poId = po1.rows[0].id;
      const p1 = productMap['WHK-JW-001'];
      const p2 = productMap['TEQ-PT-008'];
      if (p1) {
        await pool.query(
          'INSERT INTO purchase_items (purchase_id, product_id, product_name, sku, quantity, unit_cost, total_cost) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [poId, p1.id, p1.name, p1.sku, 36, 26.50, 954.00]
        );
      }
      if (p2) {
        await pool.query(
          'INSERT INTO purchase_items (purchase_id, product_id, product_name, sku, quantity, unit_cost, total_cost) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [poId, p2.id, p2.name, p2.sku, 18, 37.00, 666.00]
        );
      }
    }

    const po2 = await pool.query(`
      INSERT INTO purchases (po_number, supplier_id, supplier_name, total, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `, ['PO-2026-102', supplierMap['Breakthru Beverage Group'] || null, 'Breakthru Beverage Group', 710.00, 'Received']);

    if (po2.rows[0]) {
      const poId2 = po2.rows[0].id;
      const p3 = productMap['BER-HK-012'];
      if (p3) {
        await pool.query(
          'INSERT INTO purchase_items (purchase_id, product_id, product_name, sku, quantity, unit_cost, total_cost) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [poId2, p3.id, p3.name, p3.sku, 50, 14.20, 710.00]
        );
      }
    }

    // 11. Stock Adjustments (Breakage & Cellar Recount)
    if (productMap['WIN-MC-009']) {
      await pool.query(`
        INSERT INTO stock_adjustments (product_id, product_name, type, quantity, reason, adjusted_by)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [productMap['WIN-MC-009'].id, productMap['WIN-MC-009'].name, 'damage', -1, 'Bottle broken during cellar rack restocking', 'Sarah Wilson']);
    }
    if (productMap['WHK-JD-002']) {
      await pool.query(`
        INSERT INTO stock_adjustments (product_id, product_name, type, quantity, reason, adjusted_by)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [productMap['WHK-JD-002'].id, productMap['WHK-JD-002'].name, 'correction', 42, 'Monthly liquor cellar physical inventory recount', 'John Smith']);
    }

    // 12. Sales Returns
    const retRes = await pool.query(`
      INSERT INTO sales_returns (return_no, invoice_no, customer_name, refund_amount, reason, status)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id
    `, ['RET-2026-101', 'INV-000202', 'Oakwood Country Club', 94.99, 'Corked bottle reported by sommelier', 'Completed']);

    if (retRes.rows[0] && productMap['WIN-CY-010']) {
      await pool.query(`
        INSERT INTO sales_return_items (return_id, product_id, product_name, quantity, unit_price, total_price)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [retRes.rows[0].id, productMap['WIN-CY-010'].id, 'Caymus Cabernet Sauvignon', 1, 94.99, 94.99]);
    }

    // 13. Expenses
    const expenses = [
      { category: 'Cold Storage & Utilities', amount: 485.00, description: 'Walk-in beer & wine cooler refrigeration and store electricity', payment_method: 'Bank Transfer' },
      { category: 'Licensing & Compliance', amount: 350.00, description: 'Monthly state liquor retail license & excise compliance fee', payment_method: 'Bank Transfer' },
      { category: 'Packaging & Supplies', amount: 112.50, description: '6-bottle wine carriers, kraft bags, and thermal receipt rolls', payment_method: 'Credit Card' },
      { category: 'Delivery & Logistics', amount: 165.00, description: 'Local bar & restaurant delivery van fuel', payment_method: 'Cash' },
    ];
    for (const exp of expenses) {
      await pool.query(
        'INSERT INTO expenses (category, amount, description, payment_method) VALUES ($1, $2, $3, $4)',
        [exp.category, exp.amount, exp.description, exp.payment_method]
      );
    }

    console.log('✅ Complete liquor store demo data seeded successfully:');
    console.log(`   - 1 Store Settings profile (Invenza Spirits & Wine)`);
    console.log(`   - ${users.length} Users (Admin, Manager, Cashier)`);
    console.log(`   - ${units.length} Measurement Units`);
    console.log(`   - ${categories.length} Categories`);
    console.log(`   - ${brands.length} Brands`);
    console.log(`   - ${products.length} Liquor Products`);
    console.log(`   - ${customers.length} Customers`);
    console.log(`   - ${suppliers.length} Suppliers/Distributors`);
    console.log(`   - ${sales.length} Sales & Invoices`);
    console.log(`   - 2 Purchase Orders with Line Items`);
    console.log(`   - 2 Stock Adjustment Records`);
    console.log(`   - 1 Sales Return & Refund Record`);
    console.log(`   - ${expenses.length} Expenses`);
    console.log('\n🎉 Liquor store database setup and seeding done!');
    process.exit(0);

  } catch (err) {
    console.error('❌ Seeding failed:', err);
    process.exit(1);
  }
}

seed();
