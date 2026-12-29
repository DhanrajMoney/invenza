const express = require('express');
const router = express.Router();
const { query, withTransaction, nextSequence } = require('../db');

// GET /api/purchases
router.get('/', async (req, res) => {
  try {
    const result = await query(`
      SELECT p.*, COALESCE(pi.item_count, 0)::int AS item_count
      FROM purchases p
      LEFT JOIN (
        SELECT purchase_id, COUNT(*)::int AS item_count
        FROM purchase_items
        GROUP BY purchase_id
      ) pi ON p.id = pi.purchase_id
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
    const [purchaseResult, itemsResult] = await Promise.all([
      query('SELECT * FROM purchases WHERE id = $1', [req.params.id]),
      query(
        `SELECT product_name, sku, quantity, unit_cost, total_cost
         FROM purchase_items
         WHERE purchase_id = $1
         ORDER BY id ASC`,
        [req.params.id]
      )
    ]);

    if (purchaseResult.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Purchase order not found' });
    }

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

    const purchase = await withTransaction(async (client) => {
      let itemsSubtotal = 0;
      const prodIds = [];
      const prodNames = [];
      const skus = [];
      const qtys = [];
      const unitCosts = [];
      const totalCosts = [];
      const stockDeltaById = new Map();

      for (const item of items) {
        const qty = parseInt(item.quantity || 1, 10);
        const unitCost = parseFloat(item.unit_cost || 0);
        const totalCost = qty * unitCost;
        const prodId = item.product_id || null;

        itemsSubtotal += totalCost;
        prodIds.push(prodId);
        prodNames.push(item.product_name || 'Item');
        skus.push(item.sku || '');
        qtys.push(qty);
        unitCosts.push(unitCost);
        totalCosts.push(totalCost);

        if (status === 'Received' && prodId) {
          const prev = stockDeltaById.get(prodId) || { qty: 0, cost: 0 };
          stockDeltaById.set(prodId, {
            qty: prev.qty + qty,
            cost: unitCost > 0 ? unitCost : prev.cost
          });
        }
      }

      const total = Math.max(0, itemsSubtotal - parseFloat(discount || 0) + parseFloat(tax || 0) + parseFloat(shipping || 0));

      let po_number = req.body.po_number;
      if (!po_number) {
        const [seq, settingsRes] = await Promise.all([
          nextSequence(client, 'seq_po_number', 'purchases', 101),
          client.query('SELECT preferences FROM store_settings ORDER BY id ASC LIMIT 1')
        ]);
        const prefix = settingsRes.rows[0]?.preferences?.purchases?.po_prefix || 'PO-';
        po_number = `${prefix}${String(seq).padStart(5, '0')}`;
      }

      const poRes = await client.query(
        `INSERT INTO purchases (po_number, supplier_id, supplier_name, total, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [po_number, supplier_id || null, supplier_name, total, status]
      );
      const createdPo = poRes.rows[0];

      await client.query(
        `INSERT INTO purchase_items (purchase_id, product_id, product_name, sku, quantity, unit_cost, total_cost)
         SELECT $1, t.product_id, t.product_name, t.sku, t.quantity, t.unit_cost, t.total_cost
         FROM UNNEST($2::int[], $3::text[], $4::text[], $5::int[], $6::numeric[], $7::numeric[])
           AS t(product_id, product_name, sku, quantity, unit_cost, total_cost)`,
        [createdPo.id, prodIds, prodNames, skus, qtys, unitCosts, totalCosts]
      );

      if (stockDeltaById.size > 0) {
        const ids = Array.from(stockDeltaById.keys());
        const deltaQtys = Array.from(stockDeltaById.values()).map(v => v.qty);
        const costs = Array.from(stockDeltaById.values()).map(v => v.cost);
        await client.query(
          `UPDATE products p
           SET stock = p.stock + v.qty,
               purchase_price = CASE WHEN v.cost > 0 THEN v.cost ELSE p.purchase_price END
           FROM UNNEST($1::int[], $2::int[], $3::numeric[]) AS v(id, qty, cost)
           WHERE p.id = v.id`,
          [ids, deltaQtys, costs]
        );
      }

      return createdPo;
    });

    res.status(201).json({ success: true, data: purchase });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/purchases/:id/receive - Mark an Ordered/Pending PO as Received and increment stock
router.put('/:id/receive', async (req, res) => {
  try {
    const { id } = req.params;
    const outcome = await withTransaction(async (client) => {
      const poRes = await client.query('SELECT * FROM purchases WHERE id = $1 FOR UPDATE', [id]);
      if (poRes.rows.length === 0) {
        return { errorStatus: 404, message: 'Purchase order not found' };
      }
      if (poRes.rows[0].status === 'Received') {
        return { errorStatus: 400, message: 'Purchase order is already marked Received' };
      }

      await client.query(
        `UPDATE products p
         SET stock = p.stock + pi.qty,
             purchase_price = CASE WHEN pi.unit_cost > 0 THEN pi.unit_cost ELSE p.purchase_price END
         FROM (
           SELECT product_id, SUM(quantity)::int AS qty, MAX(unit_cost) AS unit_cost
           FROM purchase_items
           WHERE purchase_id = $1 AND product_id IS NOT NULL
           GROUP BY product_id
         ) pi
         WHERE p.id = pi.product_id`,
        [id]
      );

      const updated = await client.query(`UPDATE purchases SET status = 'Received' WHERE id = $1 RETURNING *`, [id]);
      return { data: updated.rows[0] };
    });

    if (outcome.errorStatus) {
      return res.status(outcome.errorStatus).json({ success: false, message: outcome.message });
    }
    res.json({ success: true, data: outcome.data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
