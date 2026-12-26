const express = require('express');
const router = express.Router();
const { query } = require('../db');

// GET /api/dashboard/stats - Aggregated metrics for dashboard cards and charts
router.get('/stats', async (req, res) => {
  try {
    const period = req.query.period || 'all';
    const dateFilterCreated = period === 'mtd'
      ? "WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE)"
      : period === 'ytd'
        ? "WHERE created_at >= DATE_TRUNC('year', CURRENT_DATE)"
        : '';
    const dateFilterDate = period === 'mtd'
      ? "WHERE date >= DATE_TRUNC('month', CURRENT_DATE)"
      : period === 'ytd'
        ? "WHERE date >= DATE_TRUNC('year', CURRENT_DATE)"
        : '';

    // Execute all dashboard aggregations concurrently
    const [
      salesAgg,
      prodAgg,
      custAgg,
      supAgg,
      catAgg,
      purchAgg,
      expAgg,
      retAgg,
      recentSales,
      lowStockItems,
      monthlySales
    ] = await Promise.all([
      query(`
        SELECT COUNT(*)::int as total_sales,
               COALESCE(SUM(total), 0)::numeric as total_revenue
        FROM sales
        ${dateFilterCreated}
      `),
      query(`
        SELECT COUNT(*)::int as total_products,
               COALESCE(SUM(stock), 0)::int as total_stock_qty,
               COUNT(CASE WHEN stock <= min_stock THEN 1 END)::int as low_stock_count,
               COUNT(CASE WHEN stock = 0 THEN 1 END)::int as out_of_stock_count
        FROM products
      `),
      query('SELECT COUNT(*)::int as total_customers FROM customers'),
      query('SELECT COUNT(*)::int as total_suppliers FROM suppliers'),
      query('SELECT COUNT(*)::int as total_categories FROM categories'),
      query(`SELECT COUNT(*)::int as total_purchases, COALESCE(SUM(total), 0)::numeric as purchase_cost, COUNT(CASE WHEN status != 'Received' THEN 1 END)::int as pending_purchases FROM purchases ${dateFilterCreated}`),
      query(`SELECT COALESCE(SUM(amount), 0)::numeric as total_expenses FROM expenses ${dateFilterDate}`),
      query(`SELECT COUNT(*)::int as total_returns FROM sales_returns ${dateFilterCreated}`),
      query(`
        SELECT id, invoice_no, customer_name, total, status, payment_method, created_at
        FROM sales
        ${dateFilterCreated}
        ORDER BY id DESC
        LIMIT 5
      `),
      query(`
        SELECT id, name, sku, stock, min_stock, category, image
        FROM products
        WHERE stock <= min_stock
        ORDER BY stock ASC
        LIMIT 5
      `),
      query(`
        SELECT TO_CHAR(created_at, 'Mon') as month_label,
               DATE_TRUNC('month', created_at) as m_date,
               SUM(total)::numeric as month_total
        FROM sales
        ${dateFilterCreated}
        GROUP BY m_date, month_label
        ORDER BY m_date ASC
        LIMIT 12
      `)
    ]);

    const totalRevenue = parseFloat(salesAgg.rows[0].total_revenue);
    const purchaseCost = parseFloat(purchAgg.rows[0].purchase_cost);
    const totalExpenses = parseFloat(expAgg.rows[0].total_expenses);
    const totalCost = purchaseCost + totalExpenses;
    const totalProfit = totalRevenue - totalCost;

    res.json({
      success: true,
      stats: {
        totalSales: salesAgg.rows[0].total_sales,
        totalRevenue,
        totalCost,
        totalProfit,
        totalProducts: prodAgg.rows[0].total_products,
        totalStockQty: prodAgg.rows[0].total_stock_qty,
        lowStockCount: prodAgg.rows[0].low_stock_count,
        outOfStockCount: prodAgg.rows[0].out_of_stock_count,
        totalCustomers: custAgg.rows[0].total_customers,
        totalSuppliers: supAgg.rows[0].total_suppliers,
        totalCategories: catAgg.rows[0].total_categories,
        totalPurchases: purchAgg.rows[0].total_purchases,
        purchaseCost,
        pendingPurchases: purchAgg.rows[0].pending_purchases,
        totalReturns: retAgg.rows[0].total_returns,
      },
      recentSales: recentSales.rows.map(r => ({
        ...r,
        total: parseFloat(r.total),
        date: r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : ''
      })),
      lowStockItems: lowStockItems.rows,
      monthlyChart: monthlySales.rows.map(r => ({
        month: r.month_label,
        total: parseFloat(r.month_total)
      }))
    });

  } catch (err) {
    console.error('Error fetching dashboard stats:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
