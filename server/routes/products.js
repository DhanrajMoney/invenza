const express = require('express');
const router = express.Router();
const { query } = require('../db');

// GET /api/products - List products with optional search, category, and stock filters
router.get('/', async (req, res) => {
  try {
    const { q, category, stock_status } = req.query;
    let sql = 'SELECT * FROM products WHERE 1=1';
    const params = [];

    if (q) {
      params.push(`%${q.toLowerCase()}%`);
      sql += ` AND (LOWER(name) LIKE $${params.length} OR LOWER(sku) LIKE $${params.length} OR LOWER(brand) LIKE $${params.length})`;
    }

    if (category && category !== 'all') {
      params.push(category);
      sql += ` AND category = $${params.length}`;
    }

    if (stock_status === 'out_of_stock') {
      sql += ` AND stock = 0`;
    } else if (stock_status === 'low_stock') {
      sql += ` AND stock > 0 AND stock <= min_stock`;
    } else if (stock_status === 'in_stock') {
      sql += ` AND stock > min_stock`;
    }

    sql += ' ORDER BY id DESC';

    const result = await query(sql, params);
    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows.map(row => ({
        ...row,
        purchasePrice: parseFloat(row.purchase_price),
        sellingPrice: parseFloat(row.selling_price),
        minStock: row.min_stock,
        created: row.created_at ? new Date(row.created_at).toISOString().split('T')[0] : ''
      })),
    });
  } catch (err) {
    console.error('Error fetching products:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/products/:id - Single product
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query('SELECT * FROM products WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    const row = result.rows[0];
    res.json({
      success: true,
      data: {
        ...row,
        purchasePrice: parseFloat(row.purchase_price),
        sellingPrice: parseFloat(row.selling_price),
        minStock: row.min_stock,
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/products - Create a new product
router.post('/', async (req, res) => {
  try {
    const {
      name,
      sku,
      category,
      brand,
      unit = 'Piece',
      stock = 0,
      min_stock = 5,
      purchase_price = 0,
      selling_price = 0,
      image = 'assets/img/products/mouse.jpg',
      barcode = '',
      description = '',
      status = 'Active'
    } = req.body;

    if (!name || !sku || !category) {
      return res.status(400).json({
        success: false,
        message: 'Name, SKU, and Category are required.'
      });
    }

    const check = await query('SELECT id FROM products WHERE sku = $1', [sku]);
    if (check.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Product with SKU "${sku}" already exists.`
      });
    }

    const result = await query(
      `INSERT INTO products (name, sku, category, brand, unit, stock, min_stock, purchase_price, selling_price, image, barcode, description, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [name, sku, category, brand || '', unit, stock, min_stock, purchase_price, selling_price, image, barcode, description, status]
    );

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: result.rows[0]
    });
  } catch (err) {
    console.error('Error creating product:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/products/:id - Update product
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      sku,
      category,
      brand,
      stock,
      min_stock,
      purchase_price,
      selling_price,
      image,
      status
    } = req.body;

    const existing = await query('SELECT * FROM products WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const current = existing.rows[0];

    const result = await query(
      `UPDATE products
       SET name = $1, sku = $2, category = $3, brand = $4, stock = $5,
           min_stock = $6, purchase_price = $7, selling_price = $8, image = $9, status = $10
       WHERE id = $11
       RETURNING *`,
      [
        name ?? current.name,
        sku ?? current.sku,
        category ?? current.category,
        brand ?? current.brand,
        stock !== undefined ? stock : current.stock,
        min_stock !== undefined ? min_stock : current.min_stock,
        purchase_price !== undefined ? purchase_price : current.purchase_price,
        selling_price !== undefined ? selling_price : current.selling_price,
        image ?? current.image,
        status ?? current.status,
        id
      ]
    );

    res.json({
      success: true,
      message: 'Product updated successfully',
      data: result.rows[0]
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/products/:id - Delete product
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query('DELETE FROM products WHERE id = $1 RETURNING id, name', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    res.json({
      success: true,
      message: `Product "${result.rows[0].name}" deleted successfully`
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
