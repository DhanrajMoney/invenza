const express = require('express');
const router = express.Router();
const { query } = require('../db');

// GET /api/users - List all users
router.get('/', async (req, res) => {
  try {
    const result = await query(
      'SELECT id, name, email, role, status, avatar, phone, last_login, created_at FROM users ORDER BY id ASC'
    );
    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows.map(u => ({
        ...u,
        lastLogin: u.last_login ? new Date(u.last_login).toLocaleString() : 'Never',
        created: u.created_at ? new Date(u.created_at).toISOString().split('T')[0] : ''
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/users - Create new user
router.post('/', async (req, res) => {
  try {
    const { name, email, password = 'password123', role = 'cashier', phone, avatar } = req.body;

    if (!name || !email) {
      return res.status(400).json({ success: false, message: 'Name and email are required.' });
    }

    const check = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [email.trim()]);
    if (check.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'User with this email already exists.' });
    }

    const result = await query(
      `INSERT INTO users (name, email, password_hash, role, phone, avatar)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, role, status, avatar, phone, created_at`,
      [name.trim(), email.trim().toLowerCase(), password, role.toLowerCase(), phone || null, avatar || 'assets/img/avator/1.jpg']
    );

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: result.rows[0]
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/users/:id - Update user role or status
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role, status, phone } = req.body;

    const result = await query(
      `UPDATE users
       SET name = COALESCE($1, name),
           email = COALESCE($2, email),
           role = COALESCE($3, role),
           status = COALESCE($4, status),
           phone = COALESCE($5, phone)
       WHERE id = $6
       RETURNING id, name, email, role, status, phone`,
      [name, email, role, status, phone, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({ success: true, message: 'User updated successfully', data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/users/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await query('DELETE FROM users WHERE id = $1 RETURNING id, name', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, message: `User "${result.rows[0].name}" deleted successfully` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
