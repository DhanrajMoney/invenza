const express = require('express');
const router = express.Router();
const { query, getClient } = require('../db');

// ---------------- CATEGORIES ----------------
router.get('/categories', async (req, res) => {
  try {
    const result = await query('SELECT * FROM categories ORDER BY id ASC');
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/categories', async (req, res) => {
  try {
    const { name, description = '' } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Category name is required' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const result = await query(
      `INSERT INTO categories (name, slug, description) VALUES ($1, $2, $3) RETURNING *`,
      [name, slug, description]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/categories/:id', async (req, res) => {
  try {
    const result = await query('DELETE FROM categories WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Category not found' });
    res.json({ success: true, message: 'Category deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ---------------- BRANDS ----------------
router.get('/brands', async (req, res) => {
  try {
    const result = await query('SELECT * FROM brands ORDER BY id ASC');
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/brands', async (req, res) => {
  try {
    const { name, logo = '' } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Brand name is required' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const result = await query(
      `INSERT INTO brands (name, slug, logo) VALUES ($1, $2, $3) RETURNING *`,
      [name, slug, logo]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/brands/:id', async (req, res) => {
  try {
    const result = await query('DELETE FROM brands WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Brand not found' });
    res.json({ success: true, message: 'Brand deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ---------------- UNITS ----------------
router.get('/units', async (req, res) => {
  try {
    const result = await query('SELECT * FROM units ORDER BY id ASC');
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/units', async (req, res) => {
  try {
    const { name, short_code, status = 'Active' } = req.body;
    if (!name || !short_code) {
      return res.status(400).json({ success: false, message: 'Unit name and short code are required' });
    }
    const result = await query(
      `INSERT INTO units (name, short_code, status) VALUES ($1, $2, $3) RETURNING *`,
      [name, short_code, status]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/units/:id', async (req, res) => {
  try {
    const result = await query('DELETE FROM units WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Unit not found' });
    res.json({ success: true, message: 'Unit deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ---------------- STOCK ADJUSTMENTS ----------------
router.get('/stock-adjustments', async (req, res) => {
  try {
    const result = await query('SELECT * FROM stock_adjustments ORDER BY created_at DESC, id DESC');
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/stock-adjustments', async (req, res) => {
  const client = await getClient();
  try {
    const { product_id, product_name, type, quantity, reason = '', adjusted_by = 'Admin' } = req.body;
    const qty = parseInt(quantity, 10);
    if (!product_name || !type || !qty || qty <= 0) {
      return res.status(400).json({ success: false, message: 'Product, adjustment type, and positive quantity are required' });
    }

    await client.query('BEGIN');

    const adjRes = await client.query(
      `INSERT INTO stock_adjustments (product_id, product_name, type, quantity, reason, adjusted_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [product_id || null, product_name, type, qty, reason, adjusted_by]
    );

    if (product_id) {
      const delta = type === 'addition' ? qty : -qty;
      await client.query(
        `UPDATE products SET stock = GREATEST(0, stock + $1) WHERE id = $2`,
        [delta, product_id]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: adjRes.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;
