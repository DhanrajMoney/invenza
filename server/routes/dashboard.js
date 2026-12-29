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

    // Execute consolidated KPI query + 3 list/chart queries concurrently (4 queries instead of 11)
    const [
      kpiRes,
      recentSales,
      lowStockItems,
      monthlySales
    ] = await Promise.all([
      query(`
        SELECT
          (SELECT COUNT(*)::int FROM sales ${dateFilterCreated}) AS total_sales,
          (SELECT COALESCE(SUM(total), 0)::numeric FROM sales ${dateFilterCreated}) AS total_revenue,
          (SELECT COUNT(*)::int FROM products) AS total_products,
          (SELECT COALESCE(SUM(stock), 0)::int FROM products) AS total_stock_qty,
          (SELECT COUNT(*)::int FROM products WHERE stock <= min_stock) AS low_stock_count,
          (SELECT COUNT(*)::int FROM products WHERE stock = 0) AS out_of_stock_count,
          (SELECT COUNT(*)::int FROM customers) AS total_customers,
          (SELECT COUNT(*)::int FROM suppliers) AS total_suppliers,
          (SELECT COUNT(*)::int FROM categories) AS total_categories,
          (SELECT COUNT(*)::int FROM purchases ${dateFilterCreated}) AS total_purchases,
          (SELECT COALESCE(SUM(total), 0)::numeric FROM purchases ${dateFilterCreated}) AS purchase_cost,
          (SELECT COUNT(*)::int FROM purchases ${dateFilterCreated ? `${dateFilterCreated} AND status != 'Received'` : "WHERE status != 'Received'"}) AS pending_purchases,
          (SELECT COALESCE(SUM(amount), 0)::numeric FROM expenses ${dateFilterDate}) AS total_expenses,
          (SELECT COUNT(*)::int FROM sales_returns ${dateFilterCreated}) AS total_returns
      `),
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

    const kpi = kpiRes.rows[0];
    const totalRevenue = parseFloat(kpi.total_revenue);
    const purchaseCost = parseFloat(kpi.purchase_cost);
    const totalExpenses = parseFloat(kpi.total_expenses);
    const totalCost = purchaseCost + totalExpenses;
    const totalProfit = totalRevenue - totalCost;

    res.json({
      success: true,
      stats: {
        totalSales: kpi.total_sales,
        totalRevenue,
        totalCost,
        totalProfit,
        totalProducts: kpi.total_products,
        totalStockQty: kpi.total_stock_qty,
        lowStockCount: kpi.low_stock_count,
        outOfStockCount: kpi.out_of_stock_count,
        totalCustomers: kpi.total_customers,
        totalSuppliers: kpi.total_suppliers,
        totalCategories: kpi.total_categories,
        totalPurchases: kpi.total_purchases,
        purchaseCost,
        pendingPurchases: kpi.pending_purchases,
        totalReturns: kpi.total_returns,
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
