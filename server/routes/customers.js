const express = require('express');
const router = express.Router();
const { query } = require('../db');

// GET /api/customers
router.get('/', async (req, res) => {
  try {
    const result = await query(`
      SELECT c.*,
             COALESCE(s.total_orders, 0)::int AS total_orders
      FROM customers c
      LEFT JOIN (
        SELECT customer_id, COUNT(*)::int AS total_orders
        FROM sales
        WHERE customer_id IS NOT NULL
        GROUP BY customer_id
      ) s ON c.id = s.customer_id
      ORDER BY c.id ASC
    `);
    res.json({
      success: true,
      data: result.rows.map(r => ({
        ...r,
        total_spent: parseFloat(r.total_spent || 0)
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/customers
router.post('/', async (req, res) => {
  try {
    const { name, email, phone, address, status = 'Active' } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: 'Customer name is required' });
    }

    const result = await query(
      `INSERT INTO customers (name, email, phone, address, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [name, email || null, phone || null, address || null, status]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/customers/:id
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, address, status } = req.body;

    const result = await query(
      `UPDATE customers
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           phone = COALESCE($3, phone),
           address = COALESCE($4, address),
           status = COALESCE($5, status)
       WHERE id = $6
       RETURNING *`,
      [name || null, email === '' ? null : (email ?? null), phone ?? null, address ?? null, status ?? null, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/customers/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query('DELETE FROM customers WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    res.json({ success: true, message: 'Customer deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
