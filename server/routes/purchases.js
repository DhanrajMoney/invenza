const express = require('express');
const router = express.Router();
const { query, getClient } = require('../db');

// GET /api/purchases
router.get('/', async (req, res) => {
  try {
    const result = await query(`
      SELECT p.*, COUNT(pi.id)::int as item_count
      FROM purchases p
      LEFT JOIN purchase_items pi ON p.id = pi.purchase_id
      GROUP BY p.id
      ORDER BY p.id DESC
    `);
    res.json({
      success: true,
      data: result.rows.map(r => ({
        ...r,
        total: parseFloat(r.total || 0),
        date: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : ''
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/purchases/:id
router.get('/:id', async (req, res) => {
  try {
    const purchaseResult = await query('SELECT * FROM purchases WHERE id = $1', [req.params.id]);
    if (purchaseResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Purchase order not found' });
    }

    const itemsResult = await query(
      `SELECT product_name, sku, quantity, unit_cost, total_cost
       FROM purchase_items
       WHERE purchase_id = $1
       ORDER BY id ASC`,
      [req.params.id]
    );

    res.json({
      success: true,
      data: {
        ...purchaseResult.rows[0],
        total: parseFloat(purchaseResult.rows[0].total || 0),
        date: purchaseResult.rows[0].created_at
          ? new Date(purchaseResult.rows[0].created_at).toISOString().split('T')[0]
          : '',
        items: itemsResult.rows.map(item => ({
          ...item,
          quantity: parseInt(item.quantity || 0, 10),
          unit_cost: parseFloat(item.unit_cost || 0),
          total_cost: parseFloat(item.total_cost || 0)
        }))
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/purchases
router.post('/', async (req, res) => {
  const client = await getClient();
  try {
    const {
      supplier_id,
      supplier_name = 'General Supplier',
      status = 'Received',
      discount = 0,
      tax = 0,
      shipping = 0,
      items = []
    } = req.body;
    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Purchase must include at least one item' });
    }

    await client.query('BEGIN');

    let itemsSubtotal = 0;
    for (const item of items) {
      const qty = parseInt(item.quantity || 1, 10);
      const cost = parseFloat(item.unit_cost || 0);
      itemsSubtotal += qty * cost;
    }

    const total = Math.max(0, itemsSubtotal - parseFloat(discount || 0) + parseFloat(tax || 0) + parseFloat(shipping || 0));

    const [maxRes, settingsRes] = await Promise.all([
      client.query('SELECT COALESCE(MAX(id), 0)::int AS max_id FROM purchases'),
      client.query('SELECT preferences FROM store_settings ORDER BY id ASC LIMIT 1')
    ]);
    const seq = maxRes.rows[0].max_id + 101;
    const prefix = settingsRes.rows[0]?.preferences?.purchases?.po_prefix || 'PO-';
    const po_number = req.body.po_number || `${prefix}${String(seq).padStart(5, '0')}`;

    const poRes = await client.query(
      `INSERT INTO purchases (po_number, supplier_id, supplier_name, total, status)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [po_number, supplier_id || null, supplier_name, total, status]
    );
    const purchase = poRes.rows[0];

    for (const item of items) {
      const qty = parseInt(item.quantity || 1, 10);
      const unitCost = parseFloat(item.unit_cost || 0);
      const totalCost = qty * unitCost;
      await client.query(
        `INSERT INTO purchase_items (purchase_id, product_id, product_name, sku, quantity, unit_cost, total_cost)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [purchase.id, item.product_id || null, item.product_name, item.sku || '', qty, unitCost, totalCost]
      );

      // Increment stock if PO is Received
      if (status === 'Received' && item.product_id) {
        await client.query(
          `UPDATE products SET stock = stock + $1, purchase_price = CASE WHEN $2 > 0 THEN $2 ELSE purchase_price END WHERE id = $3`,
          [qty, unitCost, item.product_id]
        );
      }
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: purchase });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
});

// PUT /api/purchases/:id/receive - Mark an Ordered/Pending PO as Received and increment stock
router.put('/:id/receive', async (req, res) => {
  const client = await getClient();
  try {
    const { id } = req.params;
    await client.query('BEGIN');

    const poRes = await client.query('SELECT * FROM purchases WHERE id = $1 FOR UPDATE', [id]);
    if (poRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Purchase order not found' });
    }
    if (poRes.rows[0].status === 'Received') {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Purchase order is already marked Received' });
    }

    const itemsRes = await client.query('SELECT * FROM purchase_items WHERE purchase_id = $1', [id]);
    for (const item of itemsRes.rows) {
      if (item.product_id) {
        await client.query(
          `UPDATE products SET stock = stock + $1, purchase_price = CASE WHEN $2 > 0 THEN $2 ELSE purchase_price END WHERE id = $3`,
          [item.quantity, item.unit_cost, item.product_id]
        );
      }
    }

    const updated = await client.query(`UPDATE purchases SET status = 'Received' WHERE id = $1 RETURNING *`, [id]);
    await client.query('COMMIT');
    res.json({ success: true, data: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;
