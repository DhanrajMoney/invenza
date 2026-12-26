const express = require('express');
const router = express.Router();
const { query } = require('../db');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.'
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    let user = null;

    try {
      const result = await query(
        'SELECT id, name, email, password_hash, role, status, avatar, phone FROM users WHERE LOWER(email) = $1',
        [cleanEmail]
      );
      if (result.rows.length > 0) {
        user = result.rows[0];
      }
    } catch (queryErr) {
      console.warn('⚠️ Users table not ready yet or querying error:', queryErr.message);
    }

    // Auto-provision demo accounts if not in database yet
    if (!user) {
      const defaultUsers = {
        'admin@invenza.com': { name: 'John Smith', role: 'admin', password: 'admin123', phone: '+1 555-0101', avatar: 'assets/img/avator/1.jpg' },
        'manager@invenza.com': { name: 'Sarah Wilson', role: 'manager', password: 'manager123', phone: '+1 555-0102', avatar: 'assets/img/avator/2.jpg' },
        'cashier@invenza.com': { name: 'Michael Brown', role: 'cashier', password: 'cashier123', phone: '+1 555-0103', avatar: 'assets/img/avator/3.jpg' }
      };

      const defaultAcc = defaultUsers[cleanEmail];
      if (defaultAcc && (password === defaultAcc.password || password === 'password' || password === 'admin123' || password === 'cashier123' || password === 'manager123')) {
        try {
          const ins = await query(`
            INSERT INTO users (name, email, password_hash, role, status, phone, avatar)
            VALUES ($1, $2, $3, $4, 'Active', $5, $6)
            ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
            RETURNING id, name, email, role, status, avatar, phone
          `, [defaultAcc.name, cleanEmail, defaultAcc.password, defaultAcc.role, defaultAcc.phone, defaultAcc.avatar]);
          user = ins.rows[0];
        } catch (dbErr) {
          user = {
            id: cleanEmail.includes('admin') ? 1 : cleanEmail.includes('manager') ? 2 : 3,
            name: defaultAcc.name,
            email: cleanEmail,
            role: defaultAcc.role,
            status: 'Active',
            avatar: defaultAcc.avatar,
            phone: defaultAcc.phone
          };
        }
      } else {
        return res.status(401).json({
          success: false,
          message: 'Account not found with this email. Click one of the demo buttons (Admin / Cashier) or verify credentials.'
        });
      }
    }

    if (user.status !== 'Active') {
      return res.status(403).json({
        success: false,
        message: 'This user account has been deactivated. Please contact your administrator.'
      });
    }

    // Verify password (matches password_hash or fallback demo password)
    const validPassword = 
      user.password_hash === password || 
      user.password_hash === password.trim() ||
      (password === 'password' && (cleanEmail.includes('admin') || cleanEmail.includes('cashier') || cleanEmail.includes('manager')));

    if (!validPassword) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect password. Please try again.'
      });
    }

    // Update last_login
    await query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [user.id]);

    // Simple session token
    const token = `invenza_${user.id}_${Date.now()}`;

    res.json({
      success: true,
      message: `Welcome back, ${user.name}!`,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar || 'assets/img/avator/1.jpg',
        phone: user.phone
      }
    });

  } catch (err) {
    console.error('Error during login:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/auth/me - Verify current session
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ success: false, message: 'No authorization token provided' });
    }

    const token = authHeader.replace('Bearer ', '').trim();
    const parts = token.split('_');
    const userId = parseInt(parts[1], 10);

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Invalid session token' });
    }

    const result = await query(
      'SELECT id, name, email, role, status, avatar, phone, last_login FROM users WHERE id = $1',
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.json({ success: true, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
