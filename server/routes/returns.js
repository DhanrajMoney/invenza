const express = require('express');
const router = express.Router();
const { query, withTransaction, nextSequence } = require('../db');

// Ensure purchase_returns table exists at most once per process (also in schema.sql)
let purchaseReturnsReady = false;
async function ensurePurchaseReturnsTable() {
  if (purchaseReturnsReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS purchase_returns (
      id SERIAL PRIMARY KEY,
      return_no VARCHAR(100) NOT NULL UNIQUE,
      po_number VARCHAR(100),
      supplier_name VARCHAR(150),
      product_name VARCHAR(255),
      quantity INTEGER NOT NULL DEFAULT 1,
      refund_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
      reason TEXT,
      status VARCHAR(50) DEFAULT 'Completed',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  purchaseReturnsReady = true;
}

// GET /api/sales-returns
router.get('/sales-returns', async (req, res) => {
  try {
    const result = await query('SELECT * FROM sales_returns ORDER BY id DESC');
    res.json({
      success: true,
      data: result.rows.map(r => ({
        ...r,
        refund_amount: parseFloat(r.refund_amount || 0),
        date: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : ''
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/sales-returns
router.post('/sales-returns', async (req, res) => {
  try {
    const { sale_id, invoice_no, customer_name = 'Walk-in Customer', refund_amount = 0, reason = '', status = 'Approved', restock = true, items = [] } = req.body;

    const created = await withTransaction(async (client) => {
      const return_no = req.body.return_no || `SRET-${String(await nextSequence(client, 'seq_sales_return_no', 'sales_returns', 1)).padStart(4, '0')}`;

      const retRes = await client.query(
        `INSERT INTO sales_returns (return_no, sale_id, invoice_no, customer_name, refund_amount, reason, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [return_no, sale_id || null, invoice_no || '', customer_name, refund_amount, reason, status]
      );
      const createdRet = retRes.rows[0];

      if (items.length > 0) {
        const prodIds = [];
        const prodNames = [];
        const qtys = [];
        const unitPrices = [];
        const totalPrices = [];
        const restockById = new Map();

        for (const item of items) {
          const qty = parseInt(item.quantity || 1, 10);
          const price = parseFloat(item.unit_price || 0);
          const prodId = item.product_id || null;
          prodIds.push(prodId);
          prodNames.push(item.product_name || 'Item');
          qtys.push(qty);
          unitPrices.push(price);
          totalPrices.push(qty * price);

          if (restock && prodId) {
            restockById.set(prodId, (restockById.get(prodId) || 0) + qty);
          }
        }

        await client.query(
          `INSERT INTO sales_return_items (return_id, product_id, product_name, quantity, unit_price, total_price)
           SELECT $1, t.product_id, t.product_name, t.quantity, t.unit_price, t.total_price
           FROM UNNEST($2::int[], $3::text[], $4::int[], $5::numeric[], $6::numeric[])
             AS t(product_id, product_name, quantity, unit_price, total_price)`,
          [createdRet.id, prodIds, prodNames, qtys, unitPrices, totalPrices]
        );

        if (restockById.size > 0) {
          await client.query(
            `UPDATE products p
             SET stock = p.stock + v.qty
             FROM UNNEST($1::int[], $2::int[]) AS v(id, qty)
             WHERE p.id = v.id`,
            [Array.from(restockById.keys()), Array.from(restockById.values())]
          );
        }
      }

      return createdRet;
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/purchase-returns
router.get('/purchase-returns', async (req, res) => {
  try {
    await ensurePurchaseReturnsTable();
    const result = await query('SELECT * FROM purchase_returns ORDER BY id DESC');
    res.json({
      success: true,
      data: result.rows.map(r => ({
        ...r,
        refund_amount: parseFloat(r.refund_amount || 0),
        date: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : ''
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/purchase-returns
router.post('/purchase-returns', async (req, res) => {
  try {
    await ensurePurchaseReturnsTable();
    const { po_number = '', supplier_name = 'Supplier', product_name = '', quantity = 1, refund_amount = 0, reason = '', status = 'Completed' } = req.body;
    const return_no = req.body.return_no || `PRET-${String(await nextSequence({ query }, 'seq_purchase_return_no', 'purchase_returns', 1)).padStart(4, '0')}`;

    const result = await query(
      `INSERT INTO purchase_returns (return_no, po_number, supplier_name, product_name, quantity, refund_amount, reason, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [return_no, po_number, supplier_name, product_name, parseInt(quantity, 10) || 1, parseFloat(refund_amount) || 0, reason, status]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
