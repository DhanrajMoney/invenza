const express = require('express');
const router = express.Router();
const { query } = require('../db');

// GET /api/reports/summary
router.get('/summary', async (req, res) => {
  try {
    const [salesAgg, purchAgg, expAgg, invAgg] = await Promise.all([
      query('SELECT COALESCE(SUM(total), 0)::numeric as revenue, COUNT(*)::int as orders FROM sales'),
      query('SELECT COALESCE(SUM(total), 0)::numeric as purchases_total, COUNT(*)::int as po_count FROM purchases'),
      query('SELECT COALESCE(SUM(amount), 0)::numeric as expenses_total, COUNT(*)::int as exp_count FROM expenses'),
      query('SELECT COUNT(*)::int as sku_count, COALESCE(SUM(stock), 0)::int as total_units, COALESCE(SUM(stock * selling_price), 0)::numeric as stock_value FROM products')
    ]);

    const revenue = parseFloat(salesAgg.rows[0].revenue);
    const purchasesTotal = parseFloat(purchAgg.rows[0].purchases_total);
    const expensesTotal = parseFloat(expAgg.rows[0].expenses_total);
    const netProfit = revenue - purchasesTotal - expensesTotal;

    res.json({
      success: true,
      data: {
        revenue,
        salesOrders: salesAgg.rows[0].orders,
        purchasesTotal,
        purchaseOrders: purchAgg.rows[0].po_count,
        expensesTotal,
        expenseCount: expAgg.rows[0].exp_count,
        netProfit,
        skuCount: invAgg.rows[0].sku_count,
        totalUnits: invAgg.rows[0].total_units,
        stockValue: parseFloat(invAgg.rows[0].stock_value)
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
