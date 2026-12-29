const express = require('express');
const router = express.Router();
const { query, withTransaction, nextSequence } = require('../db');

// GET /api/sales - List sales / invoices
router.get('/', async (req, res) => {
  try {
    const limit = req.query.limit ? Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 500) : null;
    const offset = req.query.offset ? Math.max(parseInt(req.query.offset, 10) || 0, 0) : 0;

    let sql = `
      SELECT s.*,
             COALESCE(si.item_count, 0)::int AS item_count
      FROM sales s
      LEFT JOIN (
        SELECT sale_id, COUNT(*)::int AS item_count
        FROM sale_items
        GROUP BY sale_id
      ) si ON s.id = si.sale_id
      ORDER BY s.id DESC
    `;
    const params = [];
    if (limit !== null) {
      params.push(limit, offset);
      sql += ` LIMIT $1 OFFSET $2`;
    }

    const result = await query(sql, params);
    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows.map(r => ({
        ...r,
        subtotal: parseFloat(r.subtotal),
        tax: parseFloat(r.tax),
        discount: parseFloat(r.discount),
        total: parseFloat(r.total),
        date: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : ''
      }))
    });
  } catch (err) {
    console.error('Error fetching sales:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/sales/:id - Single sale with item breakdown
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const [saleRes, itemsRes] = await Promise.all([
      query('SELECT * FROM sales WHERE id = $1', [id]),
      query('SELECT * FROM sale_items WHERE sale_id = $1 ORDER BY id ASC', [id])
    ]);
    if (saleRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Sale not found' });
    }
    const sale = saleRes.rows[0];

    res.json({
      success: true,
      data: {
        ...sale,
        subtotal: parseFloat(sale.subtotal),
        tax: parseFloat(sale.tax),
        discount: parseFloat(sale.discount),
        total: parseFloat(sale.total),
        items: itemsRes.rows.map(item => ({
          ...item,
          unit_price: parseFloat(item.unit_price),
          total_price: parseFloat(item.total_price),
        }))
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/sales - Create a new sale / checkout with inventory decrement
router.post('/', async (req, res) => {
  try {
    const {
      customer_id,
      customer_name = 'Walk-in Customer',
      payment_method = 'Cash',
      status = 'Paid',
      discount = 0,
      tax = 0,
      items = []
    } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'A sale must have at least one product item.'
      });
    }

    const result = await withTransaction(async (client) => {
      let subtotal = 0;
      const prodIds = [];
      const prodNames = [];
      const skus = [];
      const qtys = [];
      const unitPrices = [];
      const totalPrices = [];
      const qtyById = new Map();
      const qtyBySku = new Map();

      for (const item of items) {
        const qty = parseInt(item.quantity || item.qty || 1, 10);
        const unitPrice = parseFloat(item.unit_price || item.price || 0);
        const lineTotal = unitPrice * qty;
        const prodId = item.product_id || item.id || null;
        const sku = item.sku || '';

        subtotal += lineTotal;
        prodIds.push(prodId);
        prodNames.push(item.name || item.product_name || 'Item');
        skus.push(sku);
        qtys.push(qty);
        unitPrices.push(unitPrice);
        totalPrices.push(lineTotal);

        if (prodId) {
          qtyById.set(prodId, (qtyById.get(prodId) || 0) + qty);
        } else if (sku) {
          qtyBySku.set(sku, (qtyBySku.get(sku) || 0) + qty);
        }
      }

      const calculatedTax = parseFloat(tax) || 0;
      const calculatedDiscount = parseFloat(discount) || 0;
      const finalTotal = subtotal + calculatedTax - calculatedDiscount;

      // Generate unique Invoice Number atomically via sequence
      let invoice_no = req.body.invoice_no;
      if (!invoice_no) {
        const [seq, settingsRes] = await Promise.all([
          nextSequence(client, 'seq_invoice_no', 'sales', 126),
          client.query('SELECT invoice_prefix FROM store_settings ORDER BY id ASC LIMIT 1')
        ]);
        const prefix = (settingsRes.rows[0] && settingsRes.rows[0].invoice_prefix) || 'INV-';
        invoice_no = `${prefix}${String(seq).padStart(6, '0')}`;
      }

      // 1. Insert into sales
      const saleInsertRes = await client.query(
        `INSERT INTO sales (invoice_no, customer_id, customer_name, subtotal, tax, discount, total, payment_method, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [invoice_no, customer_id || null, customer_name, subtotal, calculatedTax, calculatedDiscount, finalTotal, payment_method, status]
      );
      const createdSale = saleInsertRes.rows[0];

      // 2. Batch insert all line items in a single query
      const itemsInsertRes = await client.query(
        `INSERT INTO sale_items (sale_id, product_id, product_name, sku, quantity, unit_price, total_price)
         SELECT $1, t.product_id, t.product_name, t.sku, t.quantity, t.unit_price, t.total_price
         FROM UNNEST($2::int[], $3::text[], $4::text[], $5::int[], $6::numeric[], $7::numeric[])
           AS t(product_id, product_name, sku, quantity, unit_price, total_price)
         RETURNING *`,
        [createdSale.id, prodIds, prodNames, skus, qtys, unitPrices, totalPrices]
      );

      // 3. Batch deduct product stock & update customer spend concurrently
      const postUpdates = [];
      if (qtyById.size > 0) {
        const ids = Array.from(qtyById.keys());
        const deductQtys = Array.from(qtyById.values());
        postUpdates.push(
          client.query(
            `UPDATE products p
             SET stock = GREATEST(0, p.stock - v.qty)
             FROM UNNEST($1::int[], $2::int[]) AS v(id, qty)
             WHERE p.id = v.id`,
            [ids, deductQtys]
          )
        );
      }
      if (qtyBySku.size > 0) {
        const skuKeys = Array.from(qtyBySku.keys());
        const skuQtys = Array.from(qtyBySku.values());
        postUpdates.push(
          client.query(
            `UPDATE products p
             SET stock = GREATEST(0, p.stock - v.qty)
             FROM UNNEST($1::text[], $2::int[]) AS v(sku, qty)
             WHERE p.sku = v.sku`,
            [skuKeys, skuQtys]
          )
        );
      }
      if (customer_id) {
        postUpdates.push(
          client.query(
            `UPDATE customers
             SET total_spent = COALESCE(total_spent, 0) + $1
             WHERE id = $2`,
            [finalTotal, customer_id]
          )
        );
      }
      if (postUpdates.length > 0) {
        await Promise.all(postUpdates);
      }

      return { createdSale, insertedItems: itemsInsertRes.rows };
    });

    res.status(201).json({
      success: true,
      message: 'Sale created successfully',
      data: {
        ...result.createdSale,
        subtotal: parseFloat(result.createdSale.subtotal),
        tax: parseFloat(result.createdSale.tax),
        discount: parseFloat(result.createdSale.discount),
        total: parseFloat(result.createdSale.total),
        items: result.insertedItems
      }
    });

  } catch (err) {
    console.error('Error creating sale:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
