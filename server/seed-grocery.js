const fs = require('fs');
const path = require('path');
const { pool, testConnection } = require('./db');
require('dotenv').config();

const GROCERY_IMAGES = [
  { file: 'basmati-rice.svg', bg1: '#FEF3C7', bg2: '#FDE68A', accent: '#D97706', label: 'RICE', icon: '🌾' },
  { file: 'fresh-milk.svg', bg1: '#E0F2FE', bg2: '#BAE6FD', accent: '#0284C7', label: 'MILK', icon: '🥛' },
  { file: 'olive-oil.svg', bg1: '#ECFCCB', bg2: '#D9F99D', accent: '#65A30D', label: 'OIL', icon: '🫒' },
  { file: 'arabica-coffee.svg', bg1: '#F3E8FF', bg2: '#E9D5FF', accent: '#7E22CE', label: 'COFFEE', icon: '☕' },
  { file: 'red-apples.svg', bg1: '#FEE2E2', bg2: '#FECACA', accent: '#DC2626', label: 'APPLES', icon: '🍎' },
  { file: 'whole-wheat-bread.svg', bg1: '#FFEDD5', bg2: '#FED7AA', accent: '#EA580C', label: 'BREAD', icon: '🍞' },
  { file: 'organic-sugar.svg', bg1: '#F1F5F9', bg2: '#E2E8F0', accent: '#475569', label: 'SUGAR', icon: '🧂' },
  { file: 'farm-eggs.svg', bg1: '#FEF9C3', bg2: '#FEF08A', accent: '#CA8A04', label: 'EGGS', icon: '🥚' },
  { file: 'pasta-penne.svg', bg1: '#FEF3C7', bg2: '#FCD34D', accent: '#B45309', label: 'PASTA', icon: '🍝' },
  { file: 'green-tea.svg', bg1: '#DCFCE7', bg2: '#BBF7D0', accent: '#16A34A', label: 'TEA', icon: '🍵' },
  { file: 'salted-butter.svg', bg1: '#FEF9C3', bg2: '#FDE047', accent: '#A16207', label: 'BUTTER', icon: '🧈' },
  { file: 'red-lentils.svg', bg1: '#FFE4E6', bg2: '#FECDD3', accent: '#E11D48', label: 'LENTILS', icon: '🫘' }
];

function ensureGroceryImages() {
  const dir = path.join(__dirname, '..', 'assets', 'img', 'products', 'grocery');
  fs.mkdirSync(dir, { recursive: true });
  for (const item of GROCERY_IMAGES) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${item.bg1}"/>
      <stop offset="100%" stop-color="${item.bg2}"/>
    </linearGradient>
  </defs>
  <rect width="300" height="300" rx="24" fill="url(#g)"/>
  <circle cx="150" cy="125" r="64" fill="#ffffff" fill-opacity="0.75"/>
  <text x="150" y="145" font-size="64" text-anchor="middle" font-family="Segoe UI Emoji, Apple Color Emoji, sans-serif">${item.icon}</text>
  <rect x="65" y="212" width="170" height="36" rx="18" fill="${item.accent}"/>
  <text x="150" y="236" font-size="15" font-weight="700" letter-spacing="1.5" fill="#ffffff" text-anchor="middle" font-family="Inter, Arial, sans-serif">${item.label}</text>
</svg>
`;
    fs.writeFileSync(path.join(dir, item.file), svg, 'utf8');
  }
  console.log(`🖼️ Generated ${GROCERY_IMAGES.length} grocery product images in assets/img/products/grocery/`);
}

const GROCERY_CATEGORIES = [
  { name: 'Grains & Pulses', slug: 'grains-pulses', description: 'Rice, lentils, flour, and dry staples' },
  { name: 'Dairy & Eggs', slug: 'dairy-eggs', description: 'Milk, butter, cheese, and farm eggs' },
  { name: 'Cooking Oil & Spices', slug: 'cooking-oil-spices', description: 'Oils, sugar, salt, and condiments' },
  { name: 'Beverages', slug: 'beverages', description: 'Coffee, tea, and packaged drinks' },
  { name: 'Fresh Produce', slug: 'fresh-produce', description: 'Fresh fruits and vegetables' },
  { name: 'Bakery & Snacks', slug: 'bakery-snacks', description: 'Bread, pasta, and everyday snacks' },
];

const GROCERY_BRANDS = [
  'Organic Harvest',
  'FarmFresh',
  'Golden Grain',
  'Natures Brew',
  'PureValley',
];

const GROCERY_PRODUCTS = [
  {
    name: 'Premium Basmati Rice (5kg)',
    sku: 'GRC-001',
    category: 'Grains & Pulses',
    brand: 'Golden Grain',
    unit: 'Pack',
    stock: 60,
    min_stock: 15,
    purchase_price: 9.50,
    selling_price: 14.99,
    barcode: '890100000101',
    image: 'assets/img/products/grocery/basmati-rice.svg',
    description: 'Aged long-grain aromatic basmati rice'
  },
  {
    name: 'Fresh Whole Milk (1L)',
    sku: 'GRC-002',
    category: 'Dairy & Eggs',
    brand: 'FarmFresh',
    unit: 'Liter',
    stock: 48,
    min_stock: 12,
    purchase_price: 1.40,
    selling_price: 2.49,
    barcode: '890100000102',
    image: 'assets/img/products/grocery/fresh-milk.svg',
    description: 'Pasteurized farm-fresh whole milk'
  },
  {
    name: 'Extra Virgin Olive Oil (1L)',
    sku: 'GRC-003',
    category: 'Cooking Oil & Spices',
    brand: 'PureValley',
    unit: 'Liter',
    stock: 32,
    min_stock: 8,
    purchase_price: 7.50,
    selling_price: 12.99,
    barcode: '890100000103',
    image: 'assets/img/products/grocery/olive-oil.svg',
    description: 'Cold-pressed extra virgin olive oil'
  },
  {
    name: 'Roasted Arabica Coffee (500g)',
    sku: 'GRC-004',
    category: 'Beverages',
    brand: 'Natures Brew',
    unit: 'Pack',
    stock: 28,
    min_stock: 10,
    purchase_price: 5.80,
    selling_price: 9.99,
    barcode: '890100000104',
    image: 'assets/img/products/grocery/arabica-coffee.svg',
    description: '100% medium-roast Arabica coffee beans'
  },
  {
    name: 'Fresh Red Apples (1kg)',
    sku: 'GRC-005',
    category: 'Fresh Produce',
    brand: 'Organic Harvest',
    unit: 'Kilogram',
    stock: 40,
    min_stock: 10,
    purchase_price: 2.10,
    selling_price: 3.99,
    barcode: '890100000105',
    image: 'assets/img/products/grocery/red-apples.svg',
    description: 'Crisp organic red apples'
  },
  {
    name: 'Whole Wheat Bread Loaf',
    sku: 'GRC-006',
    category: 'Bakery & Snacks',
    brand: 'Golden Grain',
    unit: 'Piece',
    stock: 25,
    min_stock: 8,
    purchase_price: 1.20,
    selling_price: 2.29,
    barcode: '890100000106',
    image: 'assets/img/products/grocery/whole-wheat-bread.svg',
    description: 'Soft 100% whole wheat sandwich loaf'
  },
  {
    name: 'Organic Cane Sugar (2kg)',
    sku: 'GRC-007',
    category: 'Cooking Oil & Spices',
    brand: 'Organic Harvest',
    unit: 'Pack',
    stock: 55,
    min_stock: 15,
    purchase_price: 2.20,
    selling_price: 3.79,
    barcode: '890100000107',
    image: 'assets/img/products/grocery/organic-sugar.svg',
    description: 'Unrefined natural cane sugar'
  },
  {
    name: 'Farm Brown Eggs (Dozen)',
    sku: 'GRC-008',
    category: 'Dairy & Eggs',
    brand: 'FarmFresh',
    unit: 'Dozen',
    stock: 36,
    min_stock: 10,
    purchase_price: 2.40,
    selling_price: 4.19,
    barcode: '890100000108',
    image: 'assets/img/products/grocery/farm-eggs.svg',
    description: 'Free-range grade-A brown eggs'
  },
  {
    name: 'Durum Wheat Penne Pasta (500g)',
    sku: 'GRC-009',
    category: 'Bakery & Snacks',
    brand: 'PureValley',
    unit: 'Pack',
    stock: 70,
    min_stock: 20,
    purchase_price: 1.10,
    selling_price: 2.19,
    barcode: '890100000109',
    image: 'assets/img/products/grocery/pasta-penne.svg',
    description: 'Italian-style durum wheat penne pasta'
  },
  {
    name: 'Organic Green Tea (100 Bags)',
    sku: 'GRC-010',
    category: 'Beverages',
    brand: 'Natures Brew',
    unit: 'Box',
    stock: 44,
    min_stock: 10,
    purchase_price: 3.00,
    selling_price: 5.49,
    barcode: '890100000110',
    image: 'assets/img/products/grocery/green-tea.svg',
    description: 'Antioxidant-rich organic green tea bags'
  },
  {
    name: 'Salted Creamery Butter (250g)',
    sku: 'GRC-011',
    category: 'Dairy & Eggs',
    brand: 'FarmFresh',
    unit: 'Pack',
    stock: 9,
    min_stock: 12,
    purchase_price: 2.30,
    selling_price: 3.99,
    barcode: '890100000111',
    image: 'assets/img/products/grocery/salted-butter.svg',
    description: 'Rich pasteurized salted butter'
  },
  {
    name: 'Organic Red Lentils (1kg)',
    sku: 'GRC-012',
    category: 'Grains & Pulses',
    brand: 'Organic Harvest',
    unit: 'Kilogram',
    stock: 64,
    min_stock: 15,
    purchase_price: 1.80,
    selling_price: 3.29,
    barcode: '890100000112',
    image: 'assets/img/products/grocery/red-lentils.svg',
    description: 'Cleaned & sorted protein-rich red lentils'
  },
];

async function seedGrocery() {
  ensureGroceryImages();
  const conn = await testConnection();
  if (!conn.connected) {
    console.error('❌ Cannot connect to PostgreSQL:', conn.error);
    process.exit(1);
  }

  try {
    console.log('🛒 Seeding grocery categories, brands & products with images...');

    await pool.query(`
      ALTER TABLE products
      ADD COLUMN IF NOT EXISTS unit VARCHAR(50) DEFAULT 'Piece',
      ADD COLUMN IF NOT EXISTS barcode VARCHAR(100),
      ADD COLUMN IF NOT EXISTS description TEXT
    `);

    for (const cat of GROCERY_CATEGORIES) {
      await pool.query(
        'INSERT INTO categories (name, slug, description) VALUES ($1, $2, $3) ON CONFLICT (name) DO NOTHING',
        [cat.name, cat.slug, cat.description]
      );
    }

    for (const b of GROCERY_BRANDS) {
      await pool.query(
        'INSERT INTO brands (name, slug) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING',
        [b, b.toLowerCase().replace(/[^a-z0-9]+/g, '-')]
      );
    }

    for (const p of GROCERY_PRODUCTS) {
      await pool.query(
        `INSERT INTO products (name, sku, category, brand, unit, stock, min_stock, purchase_price, selling_price, barcode, image, description)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (sku) DO UPDATE SET
           name = EXCLUDED.name,
           category = EXCLUDED.category,
           brand = EXCLUDED.brand,
           unit = EXCLUDED.unit,
           purchase_price = EXCLUDED.purchase_price,
           selling_price = EXCLUDED.selling_price,
           barcode = EXCLUDED.barcode,
           image = EXCLUDED.image,
           description = EXCLUDED.description`,
        [p.name, p.sku, p.category, p.brand, p.unit, p.stock, p.min_stock, p.purchase_price, p.selling_price, p.barcode, p.image, p.description]
      );
    }

    console.log(`✅ Successfully seeded ${GROCERY_PRODUCTS.length} grocery products with images into PostgreSQL!`);
  } catch (err) {
    console.error('❌ Error seeding grocery inventory:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  seedGrocery();
}

module.exports = { seedGrocery, GROCERY_PRODUCTS };
