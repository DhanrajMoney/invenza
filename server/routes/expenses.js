const express = require('express');
const router = express.Router();
const { query } = require('../db');

// GET /api/expenses
router.get('/', async (req, res) => {
  try {
    const result = await query('SELECT * FROM expenses ORDER BY date DESC, id DESC');
    res.json({
      success: true,
      data: result.rows.map(r => ({
        ...r,
        amount: parseFloat(r.amount)
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/expenses
router.post('/', async (req, res) => {
  try {
    const { category, amount, description, payment_method = 'Cash', date } = req.body;
    if (!category || !amount) {
      return res.status(400).json({ success: false, message: 'Category and amount are required' });
    }

    const result = await query(
      `INSERT INTO expenses (category, amount, description, payment_method, date)
       VALUES ($1, $2, $3, $4, COALESCE($5, CURRENT_DATE))
       RETURNING *`,
      [category, amount, description || '', payment_method, date || null]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query('DELETE FROM expenses WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Expense not found' });
    }
    res.json({ success: true, message: 'Expense deleted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
