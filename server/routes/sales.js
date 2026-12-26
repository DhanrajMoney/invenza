const express = require('express');
const router = express.Router();
const { query, getClient } = require('../db');

// GET /api/sales - List sales / invoices
router.get('/', async (req, res) => {
  try {
    const sql = `
      SELECT s.*, 
             COUNT(si.id)::int as item_count
      FROM sales s
      LEFT JOIN sale_items si ON s.id = si.sale_id
      GROUP BY s.id
      ORDER BY s.id DESC
    `;
    const result = await query(sql);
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
    const saleRes = await query('SELECT * FROM sales WHERE id = $1', [id]);
    if (saleRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Sale not found' });
    }
    const sale = saleRes.rows[0];

    const itemsRes = await query('SELECT * FROM sale_items WHERE sale_id = $1 ORDER BY id ASC', [id]);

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
  const client = await getClient();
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

    await client.query('BEGIN');

    // Calculate subtotal
    let subtotal = 0;
    for (const item of items) {
      const lineTotal = (item.unit_price || item.price) * (item.quantity || item.qty || 1);
      subtotal += lineTotal;
    }

    const calculatedTax = parseFloat(tax) || 0;
    const calculatedDiscount = parseFloat(discount) || 0;
    const finalTotal = subtotal + calculatedTax - calculatedDiscount;

    // Generate unique Invoice Number safely using MAX(id) and store prefix
    const [invMaxRes, settingsRes] = await Promise.all([
      client.query('SELECT COALESCE(MAX(id), 0)::int AS max_id FROM sales'),
      client.query('SELECT invoice_prefix FROM store_settings ORDER BY id ASC LIMIT 1')
    ]);
    const seq = invMaxRes.rows[0].max_id + 126;
    const prefix = (settingsRes.rows[0] && settingsRes.rows[0].invoice_prefix) || 'INV-';
    const invoice_no = req.body.invoice_no || `${prefix}${String(seq).padStart(6, '0')}`;

    // 1. Insert into sales
    const saleInsertRes = await client.query(
      `INSERT INTO sales (invoice_no, customer_id, customer_name, subtotal, tax, discount, total, payment_method, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [invoice_no, customer_id || null, customer_name, subtotal, calculatedTax, calculatedDiscount, finalTotal, payment_method, status]
    );
    const createdSale = saleInsertRes.rows[0];
    const saleId = createdSale.id;

    // 2. Insert line items & deduct stock
    const insertedItems = [];
    for (const item of items) {
      const qty = item.quantity || item.qty || 1;
      const unitPrice = item.unit_price || item.price || 0;
      const totalPrice = unitPrice * qty;
      const prodName = item.name || item.product_name;
      const sku = item.sku || '';

      const itemRes = await client.query(
        `INSERT INTO sale_items (sale_id, product_id, product_name, sku, quantity, unit_price, total_price)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [saleId, item.product_id || item.id || null, prodName, sku, qty, unitPrice, totalPrice]
      );
      insertedItems.push(itemRes.rows[0]);

      // Deduct stock in products table
      if (item.product_id || item.id) {
        await client.query(
          `UPDATE products 
           SET stock = GREATEST(0, stock - $1)
           WHERE id = $2`,
          [qty, item.product_id || item.id]
        );
      } else if (sku) {
        await client.query(
          `UPDATE products 
           SET stock = GREATEST(0, stock - $1)
           WHERE sku = $2`,
          [qty, sku]
        );
      }
    }

    // 3. Update customer total_spent if linked
    if (customer_id) {
      await client.query(
        `UPDATE customers
         SET total_spent = COALESCE(total_spent, 0) + $1
         WHERE id = $2`,
        [finalTotal, customer_id]
      );
    }

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Sale created successfully',
      data: {
        ...createdSale,
        subtotal: parseFloat(createdSale.subtotal),
        tax: parseFloat(createdSale.tax),
        discount: parseFloat(createdSale.discount),
        total: parseFloat(createdSale.total),
        items: insertedItems
      }
    });

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error creating sale:', err.message);
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
});

module.exports = router;
