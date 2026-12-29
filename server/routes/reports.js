const express = require('express');
const router = express.Router();
const { query } = require('../db');

function round2(val) {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function formatLocalDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isValidDateInput(str) {
  if (!str || typeof str !== 'string') return false;
  const trimmed = str.trim();
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateMatch) {
    const y = Number(dateMatch[1]);
    const m = Number(dateMatch[2]);
    const day = Number(dateMatch[3]);
    const d = new Date(Date.UTC(y, m - 1, day));
    return d.getUTCFullYear() === y && d.getUTCMonth() + 1 === m && d.getUTCDate() === day;
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return false;
  const d = new Date(trimmed);
  return !Number.isNaN(d.getTime());
}

function validateDateQuery(req, res) {
  const { from, to } = req.query;
  if (from !== undefined && String(from).trim() !== '' && !isValidDateInput(String(from))) {
    res.status(400).json({ success: false, error: 'Invalid date format; expected YYYY-MM-DD' });
    return false;
  }
  if (to !== undefined && String(to).trim() !== '' && !isValidDateInput(String(to))) {
    res.status(400).json({ success: false, error: 'Invalid date format; expected YYYY-MM-DD' });
    return false;
  }
  return true;
}

function resolvePeriodRange(period, from, to) {
  if (isValidDateInput(from) || isValidDateInput(to)) {
    return {
      from: isValidDateInput(from) ? from.trim() : null,
      to: isValidDateInput(to) ? to.trim() : null,
    };
  }
  if (!period || period === 'all') return { from: null, to: null };

  const daysMap = {
    today: 0,
    week: 7,
    '7d': 7,
    month: 30,
    '30d': 30,
    quarter: 90,
    '90d': 90,
    year: 365,
    '365d': 365,
  };
  const days = daysMap[String(period).toLowerCase()];
  if (days === undefined) return { from: null, to: null };

  const now = new Date();
  const start = new Date(now);
  start.setDate(start.getDate() - days);
  return {
    from: formatLocalDate(start),
    to: formatLocalDate(now),
  };
}

function buildDateFilter(column, from, to, isDateOnly = false, startIdx = 1) {
  const conditions = [];
  const params = [];
  let idx = startIdx;

  if (isValidDateInput(from)) {
    params.push(from.trim());
    conditions.push(isDateOnly ? `${column} >= $${idx}::date` : `${column} >= $${idx}::timestamptz`);
    idx++;
  }
  if (isValidDateInput(to)) {
    const cleanTo = to.trim();
    params.push(cleanTo);
    if (isDateOnly) {
      conditions.push(`${column} <= $${idx}::date`);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(cleanTo)) {
      conditions.push(`${column} < ($${idx}::date + INTERVAL '1 day')`);
    } else {
      conditions.push(`${column} <= $${idx}::timestamptz`);
    }
    idx++;
  }

  return {
    clause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    andClause: conditions.length ? `AND ${conditions.join(' AND ')}` : '',
    params,
    nextIdx: idx,
  };
}

// GET /api/reports/summary
router.get('/summary', async (req, res) => {
  if (!validateDateQuery(req, res)) return;
  try {
    const { from, to } = req.query;
    const salesDf = buildDateFilter('s.created_at', from, to);
    const retDf = buildDateFilter('created_at', from, to);
    const purchDf = buildDateFilter('created_at', from, to);
    const expDf = buildDateFilter('date', from, to, true);

    const [kpiRes, cogsAgg, expAgg] = await Promise.all([
      query(
        `SELECT
          (SELECT COALESCE(SUM(s.total), 0)::numeric FROM sales s ${salesDf.clause}) AS revenue,
          (SELECT COUNT(*)::int FROM sales s ${salesDf.clause}) AS orders,
          (SELECT COALESCE(SUM(refund_amount), 0)::numeric FROM sales_returns ${retDf.clause}) AS returns_total,
          (SELECT COALESCE(SUM(total), 0)::numeric FROM purchases ${purchDf.clause}) AS purchases_total,
          (SELECT COUNT(*)::int FROM purchases ${purchDf.clause}) AS po_count,
          (SELECT COUNT(*)::int FROM products) AS sku_count,
          (SELECT COALESCE(SUM(stock), 0)::int FROM products) AS total_units,
          (SELECT COALESCE(SUM(stock * purchase_price), 0)::numeric FROM products) AS cost_value,
          (SELECT COALESCE(SUM(stock * selling_price), 0)::numeric FROM products) AS stock_value`,
        salesDf.params
      ),
      query(
        `SELECT COALESCE(SUM(si.quantity * COALESCE(p.purchase_price, 0)), 0)::numeric AS cogs
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id
         LEFT JOIN products p ON p.id = si.product_id
         ${salesDf.clause}`,
        salesDf.params
      ),
      query(
        `SELECT COALESCE(SUM(amount), 0)::numeric AS expenses_total, COUNT(*)::int AS exp_count FROM expenses ${expDf.clause}`,
        expDf.params
      ),
    ]);

    const k = kpiRes.rows[0];
    const revenue = round2(k.revenue);
    const returnsTotal = round2(k.returns_total);
    const netRevenue = round2(revenue - returnsTotal);
    const cogs = round2(cogsAgg.rows[0].cogs);
    const grossProfit = round2(netRevenue - cogs);
    const purchasesTotal = round2(k.purchases_total);
    const expensesTotal = round2(expAgg.rows[0].expenses_total);
    const netProfit = round2(grossProfit - expensesTotal);

    res.json({
      success: true,
      data: {
        revenue,
        returnsTotal,
        netRevenue,
        cogs,
        grossProfit,
        salesOrders: k.orders,
        purchasesTotal,
        purchaseOrders: k.po_count,
        expensesTotal,
        expenseCount: expAgg.rows[0].exp_count,
        netProfit,
        skuCount: k.sku_count,
        totalUnits: k.total_units,
        costValue: round2(k.cost_value),
        stockValue: round2(k.stock_value),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/reports/sales
router.get('/sales', async (req, res) => {
  if (!validateDateQuery(req, res)) return;
  try {
    const { period } = req.query;
    const { from, to } = resolvePeriodRange(period, req.query.from, req.query.to);
    const salesDf = buildDateFilter('s.created_at', from, to);
    const retDf = buildDateFilter('created_at', from, to);

    const [kpiRes, retRes, trendRes, payRes, topRes, recentRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total_orders,
                COALESCE(SUM(s.total), 0)::numeric AS total_revenue,
                COALESCE(SUM(s.subtotal), 0)::numeric AS total_subtotal,
                COALESCE(SUM(s.tax), 0)::numeric AS total_tax,
                COALESCE(SUM(s.discount), 0)::numeric AS total_discount,
                COALESCE(AVG(s.total), 0)::numeric AS avg_order_value
         FROM sales s ${salesDf.clause}`,
        salesDf.params
      ),
      query(`SELECT COALESCE(SUM(refund_amount), 0)::numeric AS returns_total FROM sales_returns ${retDf.clause}`, retDf.params),
      query(
        `SELECT TO_CHAR(DATE_TRUNC('day', s.created_at), 'YYYY-MM-DD') AS date,
                TO_CHAR(DATE_TRUNC('day', s.created_at), 'Mon DD') AS label,
                COUNT(*)::int AS orders,
                COALESCE(SUM(s.total), 0)::numeric AS revenue
         FROM sales s ${salesDf.clause}
         GROUP BY DATE_TRUNC('day', s.created_at)
         ORDER BY DATE_TRUNC('day', s.created_at) ASC`,
        salesDf.params
      ),
      query(
        `SELECT COALESCE(NULLIF(TRIM(s.payment_method), ''), 'Cash') AS method,
                COUNT(*)::int AS orders,
                COALESCE(SUM(s.total), 0)::numeric AS total
         FROM sales s ${salesDf.clause}
         GROUP BY COALESCE(NULLIF(TRIM(s.payment_method), ''), 'Cash')
         ORDER BY total DESC`,
        salesDf.params
      ),
      query(
        `SELECT si.product_id,
                COALESCE(p.name, si.product_name) AS name,
                COALESCE(p.sku, si.sku, '') AS sku,
                COALESCE(p.category, 'Uncategorized') AS category,
                COALESCE(SUM(si.quantity), 0)::int AS qty_sold,
                COALESCE(SUM(si.total_price), 0)::numeric AS revenue
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id
         LEFT JOIN products p ON p.id = si.product_id
         ${salesDf.clause}
         GROUP BY si.product_id, COALESCE(p.name, si.product_name), COALESCE(p.sku, si.sku, ''), COALESCE(p.category, 'Uncategorized')
         ORDER BY revenue DESC, qty_sold DESC
         LIMIT 10`,
        salesDf.params
      ),
      query(
        `SELECT s.id, s.invoice_no, s.customer_name, s.total, s.payment_method, s.status, s.created_at
         FROM sales s ${salesDf.clause}
         ORDER BY s.created_at DESC
         LIMIT 20`,
        salesDf.params
      ),
    ]);

    const k = kpiRes.rows[0];
    const totalRevenue = round2(k.total_revenue);
    const returnsTotal = round2(retRes.rows[0].returns_total);

    res.json({
      success: true,
      data: {
        filters: { period: period || 'all', from, to },
        kpis: {
          totalRevenue,
          returnsTotal,
          netRevenue: round2(totalRevenue - returnsTotal),
          totalOrders: k.total_orders,
          avgOrderValue: round2(k.avg_order_value),
          totalTax: round2(k.total_tax),
          totalDiscount: round2(k.total_discount),
        },
        trend: trendRes.rows.map((r) => ({
          date: r.date,
          label: r.label,
          orders: r.orders,
          revenue: round2(r.revenue),
        })),
        paymentMethods: payRes.rows.map((r) => ({
          method: r.method,
          orders: r.orders,
          total: round2(r.total),
        })),
        topProducts: topRes.rows.map((r) => ({
          product_id: r.product_id,
          name: r.name,
          sku: r.sku,
          category: r.category,
          qty_sold: r.qty_sold,
          revenue: round2(r.revenue),
        })),
        recentSales: recentRes.rows.map((r) => ({
          ...r,
          total: round2(r.total),
        })),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/reports/inventory
router.get('/inventory', async (req, res) => {
  try {
    const [kpiRes, catRes, prodRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS sku_count,
                COALESCE(SUM(stock), 0)::int AS total_units,
                COALESCE(SUM(stock * purchase_price), 0)::numeric AS cost_valuation,
                COALESCE(SUM(stock * selling_price), 0)::numeric AS retail_valuation,
                COUNT(*) FILTER (WHERE stock > 0 AND stock <= min_stock)::int AS low_stock_count,
                COUNT(*) FILTER (WHERE stock <= 0)::int AS out_of_stock_count,
                COUNT(*) FILTER (WHERE stock > min_stock)::int AS healthy_stock_count
         FROM products`
      ),
      query(
        `SELECT category,
                COUNT(*)::int AS sku_count,
                COALESCE(SUM(stock), 0)::int AS total_units,
                COALESCE(SUM(stock * purchase_price), 0)::numeric AS cost_value,
                COALESCE(SUM(stock * selling_price), 0)::numeric AS retail_value
         FROM products
         GROUP BY category
         ORDER BY cost_value DESC, category ASC`
      ),
      query(
        `SELECT id, name, sku, category, brand, unit, stock, min_stock,
                purchase_price, selling_price,
                (stock * purchase_price)::numeric AS cost_value,
                (stock * selling_price)::numeric AS retail_value,
                status
         FROM products
         ORDER BY stock ASC, name ASC`
      ),
    ]);

    const k = kpiRes.rows[0];
    const costValuation = round2(k.cost_valuation);
    const retailValuation = round2(k.retail_valuation);

    res.json({
      success: true,
      data: {
        kpis: {
          skuCount: k.sku_count,
          totalUnits: k.total_units,
          costValuation,
          retailValuation,
          potentialProfit: round2(retailValuation - costValuation),
          lowStockCount: k.low_stock_count,
          outOfStockCount: k.out_of_stock_count,
          healthyStockCount: k.healthy_stock_count,
        },
        stockHealth: {
          healthy: k.healthy_stock_count,
          lowStock: k.low_stock_count,
          outOfStock: k.out_of_stock_count,
        },
        categoryValuation: catRes.rows.map((r) => ({
          category: r.category,
          sku_count: r.sku_count,
          total_units: r.total_units,
          cost_value: round2(r.cost_value),
          retail_value: round2(r.retail_value),
        })),
        products: prodRes.rows.map((r) => ({
          ...r,
          purchase_price: round2(r.purchase_price),
          selling_price: round2(r.selling_price),
          cost_value: round2(r.cost_value),
          retail_value: round2(r.retail_value),
        })),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/reports/customers
router.get('/customers', async (req, res) => {
  if (!validateDateQuery(req, res)) return;
  try {
    const { from, to } = req.query;
    const salesDf = buildDateFilter('s.created_at', from, to);
    const custDf = buildDateFilter('created_at', from, to);

    const [custRes, growthRes] = await Promise.all([
      query(
        `SELECT c.id, c.name, c.email, c.phone, c.address, c.status, c.total_spent AS recorded_spent, c.created_at,
                COUNT(s.id)::int AS orders_count,
                COALESCE(SUM(s.total), 0)::numeric AS sales_spent,
                MAX(s.created_at) AS last_order_date
         FROM customers c
         LEFT JOIN sales s ON s.customer_id = c.id ${salesDf.andClause}
         GROUP BY c.id
         ORDER BY COALESCE(SUM(s.total), c.total_spent, 0) DESC, c.name ASC`,
        salesDf.params
      ),
      query(
        `SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS month,
                TO_CHAR(DATE_TRUNC('month', created_at), 'Mon YYYY') AS label,
                COUNT(*)::int AS new_customers
         FROM customers ${custDf.clause}
         GROUP BY DATE_TRUNC('month', created_at)
         ORDER BY DATE_TRUNC('month', created_at) ASC`,
        custDf.params
      ),
    ]);

    const customers = custRes.rows.map((r) => {
      const salesSpent = round2(r.sales_spent);
      const effectiveSpent = salesSpent > 0 ? salesSpent : round2(r.recorded_spent);
      const ordersCount = r.orders_count;
      const tier = effectiveSpent >= 1500 ? 'VIP' : effectiveSpent >= 400 ? 'Regular' : 'New';
      return {
        id: r.id,
        name: r.name,
        email: r.email,
        phone: r.phone,
        status: r.status,
        orders_count: ordersCount,
        total_spent: effectiveSpent,
        avg_order_value: ordersCount > 0 ? round2(salesSpent / ordersCount) : 0,
        last_order_date: r.last_order_date,
        tier,
      };
    });

    const totalCustomers = customers.length;
    const activeCustomers = customers.filter((c) => (c.status || '').toLowerCase() === 'active').length;
    const repeatCustomers = customers.filter((c) => c.orders_count >= 2).length;
    const totalSpend = round2(customers.reduce((acc, c) => acc + c.total_spent, 0));

    const tierMap = { VIP: { count: 0, total_spend: 0 }, Regular: { count: 0, total_spend: 0 }, New: { count: 0, total_spend: 0 } };
    for (const c of customers) {
      tierMap[c.tier].count += 1;
      tierMap[c.tier].total_spend = round2(tierMap[c.tier].total_spend + c.total_spent);
    }

    res.json({
      success: true,
      data: {
        filters: { from: from || null, to: to || null },
        kpis: {
          totalCustomers,
          activeCustomers,
          repeatCustomers,
          totalSpend,
          avgSpendPerCustomer: totalCustomers > 0 ? round2(totalSpend / totalCustomers) : 0,
        },
        tiers: Object.entries(tierMap).map(([tier, val]) => ({ tier, ...val })),
        growth: growthRes.rows,
        customers,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/reports/purchases
router.get('/purchases', async (req, res) => {
  if (!validateDateQuery(req, res)) return;
  try {
    const { from, to } = req.query;
    const purchDf = buildDateFilter('p.created_at', from, to);

    const [kpiRes, monthlyRes, shareRes, rowsRes] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total_orders,
                COALESCE(SUM(p.total), 0)::numeric AS total_spend,
                COALESCE(AVG(p.total), 0)::numeric AS avg_order_value,
                COUNT(*) FILTER (WHERE LOWER(COALESCE(p.status, '')) = 'received')::int AS received_orders,
                COUNT(*) FILTER (WHERE LOWER(COALESCE(p.status, '')) <> 'received')::int AS pending_orders
         FROM purchases p ${purchDf.clause}`,
        purchDf.params
      ),
      query(
        `SELECT TO_CHAR(DATE_TRUNC('month', p.created_at), 'YYYY-MM') AS month,
                TO_CHAR(DATE_TRUNC('month', p.created_at), 'Mon YYYY') AS label,
                COUNT(*)::int AS orders,
                COALESCE(SUM(p.total), 0)::numeric AS total
         FROM purchases p ${purchDf.clause}
         GROUP BY DATE_TRUNC('month', p.created_at)
         ORDER BY DATE_TRUNC('month', p.created_at) ASC`,
        purchDf.params
      ),
      query(
        `SELECT COALESCE(sup.name, p.supplier_name, 'Unknown Supplier') AS supplier_name,
                COUNT(*)::int AS orders,
                COALESCE(SUM(p.total), 0)::numeric AS total
         FROM purchases p
         LEFT JOIN suppliers sup ON sup.id = p.supplier_id
         ${purchDf.clause}
         GROUP BY COALESCE(sup.name, p.supplier_name, 'Unknown Supplier')
         ORDER BY total DESC`,
        purchDf.params
      ),
      query(
        `SELECT p.id, p.po_number, p.supplier_id,
                COALESCE(sup.name, p.supplier_name, 'Unknown Supplier') AS supplier_name,
                p.total, p.status, p.created_at,
                COALESCE(SUM(pi.quantity), 0)::int AS total_qty,
                COUNT(pi.id)::int AS item_count
         FROM purchases p
         LEFT JOIN suppliers sup ON sup.id = p.supplier_id
         LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
         ${purchDf.clause}
         GROUP BY p.id, sup.name
         ORDER BY p.created_at DESC`,
        purchDf.params
      ),
    ]);

    const k = kpiRes.rows[0];
    const totalItemsQty = rowsRes.rows.reduce((acc, r) => acc + r.total_qty, 0);

    res.json({
      success: true,
      data: {
        filters: { from: from || null, to: to || null },
        kpis: {
          totalSpend: round2(k.total_spend),
          totalOrders: k.total_orders,
          receivedOrders: k.received_orders,
          pendingOrders: k.pending_orders,
          avgOrderValue: round2(k.avg_order_value),
          totalItemsQty,
        },
        monthlySpend: monthlyRes.rows.map((r) => ({
          month: r.month,
          label: r.label,
          orders: r.orders,
          total: round2(r.total),
        })),
        supplierShare: shareRes.rows.map((r) => ({
          supplier_name: r.supplier_name,
          orders: r.orders,
          total: round2(r.total),
        })),
        purchases: rowsRes.rows.map((r) => ({
          ...r,
          total: round2(r.total),
        })),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/reports/suppliers
router.get('/suppliers', async (req, res) => {
  if (!validateDateQuery(req, res)) return;
  try {
    const { from, to } = req.query;
    const purchDf = buildDateFilter('p.created_at', from, to);

    const [supRes, prodCountRes] = await Promise.all([
      query(
        `SELECT s.id, s.name, s.email, s.phone, s.address, s.status, s.created_at,
                COUNT(p.id)::int AS orders_count,
                COUNT(p.id) FILTER (WHERE LOWER(COALESCE(p.status, '')) = 'received')::int AS received_count,
                COALESCE(SUM(p.total), 0)::numeric AS total_spend,
                MAX(p.created_at) AS last_order_date
         FROM suppliers s
         LEFT JOIN purchases p ON p.supplier_id = s.id ${purchDf.andClause}
         GROUP BY s.id
         ORDER BY COALESCE(SUM(p.total), 0) DESC, s.name ASC`,
        purchDf.params
      ),
      query('SELECT COUNT(*)::int AS active_products FROM products'),
    ]);

    const suppliers = supRes.rows.map((r) => ({
      ...r,
      total_spend: round2(r.total_spend),
    }));

    const totalSuppliers = suppliers.length;
    const activeSuppliers = suppliers.filter((s) => (s.status || '').toLowerCase() === 'active').length;
    const totalPurchaseOrders = suppliers.reduce((acc, s) => acc + s.orders_count, 0);
    const totalSpend = round2(suppliers.reduce((acc, s) => acc + s.total_spend, 0));

    res.json({
      success: true,
      data: {
        filters: { from: from || null, to: to || null },
        kpis: {
          totalSuppliers,
          activeSuppliers,
          totalPurchaseOrders,
          totalSpend,
          avgOrderValue: totalPurchaseOrders > 0 ? round2(totalSpend / totalPurchaseOrders) : 0,
          activeProducts: prodCountRes.rows[0].active_products,
        },
        spendBySupplier: suppliers.map((s) => ({
          supplier_name: s.name,
          orders_count: s.orders_count,
          total_spend: s.total_spend,
        })),
        suppliers,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/reports/profit-loss
router.get('/profit-loss', async (req, res) => {
  if (!validateDateQuery(req, res)) return;
  try {
    const hasRange = isValidDateInput(req.query.from) || isValidDateInput(req.query.to);
    const parsedYear = parseInt(req.query.year, 10);
    const year = !hasRange ? (Number.isFinite(parsedYear) ? parsedYear : new Date().getFullYear()) : null;

    let salesClause = '';
    let retClause = '';
    let expClause = '';
    let params = [];

    if (hasRange) {
      const salesDf = buildDateFilter('s.created_at', req.query.from, req.query.to);
      salesClause = salesDf.clause;
      retClause = buildDateFilter('created_at', req.query.from, req.query.to).clause;
      expClause = buildDateFilter('date', req.query.from, req.query.to, true).clause;
      params = salesDf.params;
    } else {
      salesClause = 'WHERE s.created_at >= make_date($1, 1, 1)::timestamptz AND s.created_at < make_date($1 + 1, 1, 1)::timestamptz';
      retClause = 'WHERE created_at >= make_date($1, 1, 1)::timestamptz AND created_at < make_date($1 + 1, 1, 1)::timestamptz';
      expClause = 'WHERE date >= make_date($1, 1, 1) AND date < make_date($1 + 1, 1, 1)';
      params = [year];
    }

    const [salesMonthly, cogsMonthly, retMonthly, expMonthly, expCatRes] = await Promise.all([
      query(
        `SELECT TO_CHAR(DATE_TRUNC('month', s.created_at), 'YYYY-MM') AS ym,
                EXTRACT(YEAR FROM s.created_at)::int AS yr,
                EXTRACT(MONTH FROM s.created_at)::int AS month_num,
                COALESCE(SUM(s.total), 0)::numeric AS revenue
         FROM sales s ${salesClause}
         GROUP BY DATE_TRUNC('month', s.created_at), EXTRACT(YEAR FROM s.created_at), EXTRACT(MONTH FROM s.created_at)
         ORDER BY ym ASC`,
        params
      ),
      query(
        `SELECT TO_CHAR(DATE_TRUNC('month', s.created_at), 'YYYY-MM') AS ym,
                EXTRACT(YEAR FROM s.created_at)::int AS yr,
                EXTRACT(MONTH FROM s.created_at)::int AS month_num,
                COALESCE(SUM(si.quantity * COALESCE(p.purchase_price, 0)), 0)::numeric AS cogs
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id
         LEFT JOIN products p ON p.id = si.product_id
         ${salesClause}
         GROUP BY DATE_TRUNC('month', s.created_at), EXTRACT(YEAR FROM s.created_at), EXTRACT(MONTH FROM s.created_at)
         ORDER BY ym ASC`,
        params
      ),
      query(
        `SELECT TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS ym,
                EXTRACT(YEAR FROM created_at)::int AS yr,
                EXTRACT(MONTH FROM created_at)::int AS month_num,
                COALESCE(SUM(refund_amount), 0)::numeric AS returns_total
         FROM sales_returns ${retClause}
         GROUP BY DATE_TRUNC('month', created_at), EXTRACT(YEAR FROM created_at), EXTRACT(MONTH FROM created_at)
         ORDER BY ym ASC`,
        params
      ),
      query(
        `SELECT TO_CHAR(DATE_TRUNC('month', date), 'YYYY-MM') AS ym,
                EXTRACT(YEAR FROM date)::int AS yr,
                EXTRACT(MONTH FROM date)::int AS month_num,
                COALESCE(SUM(amount), 0)::numeric AS expenses
         FROM expenses ${expClause}
         GROUP BY DATE_TRUNC('month', date), EXTRACT(YEAR FROM date), EXTRACT(MONTH FROM date)
         ORDER BY ym ASC`,
        params
      ),
      query(
        `SELECT category,
                COUNT(*)::int AS count,
                COALESCE(SUM(amount), 0)::numeric AS amount
         FROM expenses ${expClause}
         GROUP BY category
         ORDER BY amount DESC`,
        params
      ),
    ]);

    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let monthly = [];
    let quarterly = [];

    if (hasRange) {
      const revByYm = Object.fromEntries(salesMonthly.rows.map((r) => [r.ym, round2(r.revenue)]));
      const cogsByYm = Object.fromEntries(cogsMonthly.rows.map((r) => [r.ym, round2(r.cogs)]));
      const retByYm = Object.fromEntries(retMonthly.rows.map((r) => [r.ym, round2(r.returns_total)]));
      const expByYm = Object.fromEntries(expMonthly.rows.map((r) => [r.ym, round2(r.expenses)]));
      const allYms = Array.from(new Set([
        ...Object.keys(revByYm),
        ...Object.keys(cogsByYm),
        ...Object.keys(retByYm),
        ...Object.keys(expByYm),
      ])).sort();

      monthly = allYms.map((ym) => {
        const [yrStr, mStr] = ym.split('-');
        const mNum = parseInt(mStr, 10);
        const yrNum = parseInt(yrStr, 10);
        const revenue = revByYm[ym] || 0;
        const returns = retByYm[ym] || 0;
        const netRevenue = round2(revenue - returns);
        const cogs = cogsByYm[ym] || 0;
        const grossProfit = round2(netRevenue - cogs);
        const expenses = expByYm[ym] || 0;
        const netProfit = round2(grossProfit - expenses);
        return {
          ym,
          year: yrNum,
          month_num: mNum,
          label: `${monthLabels[mNum - 1]} ${yrNum}`,
          revenue,
          returns,
          netRevenue,
          cogs,
          grossProfit,
          expenses,
          netProfit,
        };
      });

      const qMap = new Map();
      for (const m of monthly) {
        const q = Math.ceil(m.month_num / 3);
        const key = `${m.year}-Q${q}`;
        if (!qMap.has(key)) {
          qMap.set(key, { quarter: q, year: m.year, label: `Q${q} ${m.year}`, revenue: 0, returns: 0, netRevenue: 0, cogs: 0, grossProfit: 0, expenses: 0, netProfit: 0 });
        }
        const cur = qMap.get(key);
        cur.revenue = round2(cur.revenue + m.revenue);
        cur.returns = round2(cur.returns + m.returns);
        cur.netRevenue = round2(cur.netRevenue + m.netRevenue);
        cur.cogs = round2(cur.cogs + m.cogs);
        cur.grossProfit = round2(cur.grossProfit + m.grossProfit);
        cur.expenses = round2(cur.expenses + m.expenses);
        cur.netProfit = round2(cur.netProfit + m.netProfit);
      }
      quarterly = Array.from(qMap.values());
    } else {
      const mapByMonth = (rows, field) => {
        const m = {};
        for (const r of rows) m[r.month_num] = round2(r[field]);
        return m;
      };

      const revMap = mapByMonth(salesMonthly.rows, 'revenue');
      const cogsMap = mapByMonth(cogsMonthly.rows, 'cogs');
      const retMap = mapByMonth(retMonthly.rows, 'returns_total');
      const expMap = mapByMonth(expMonthly.rows, 'expenses');

      monthly = monthLabels.map((label, idx) => {
        const mNum = idx + 1;
        const revenue = revMap[mNum] || 0;
        const returns = retMap[mNum] || 0;
        const netRevenue = round2(revenue - returns);
        const cogs = cogsMap[mNum] || 0;
        const grossProfit = round2(netRevenue - cogs);
        const expenses = expMap[mNum] || 0;
        const netProfit = round2(grossProfit - expenses);
        return { month_num: mNum, label, revenue, returns, netRevenue, cogs, grossProfit, expenses, netProfit };
      });

      quarterly = [0, 1, 2, 3].map((qIdx) => {
        const slice = monthly.slice(qIdx * 3, qIdx * 3 + 3);
        const revenue = round2(slice.reduce((a, b) => a + b.revenue, 0));
        const returns = round2(slice.reduce((a, b) => a + b.returns, 0));
        const netRevenue = round2(revenue - returns);
        const cogs = round2(slice.reduce((a, b) => a + b.cogs, 0));
        const grossProfit = round2(netRevenue - cogs);
        const expenses = round2(slice.reduce((a, b) => a + b.expenses, 0));
        const netProfit = round2(grossProfit - expenses);
        return {
          quarter: qIdx + 1,
          label: `Q${qIdx + 1}`,
          revenue,
          returns,
          netRevenue,
          cogs,
          grossProfit,
          expenses,
          netProfit,
        };
      });
    }

    const grossRevenue = round2(monthly.reduce((a, b) => a + b.revenue, 0));
    const returnsTotal = round2(monthly.reduce((a, b) => a + b.returns, 0));
    const netRevenue = round2(grossRevenue - returnsTotal);
    const cogs = round2(monthly.reduce((a, b) => a + b.cogs, 0));
    const grossProfit = round2(netRevenue - cogs);
    const expensesTotal = round2(monthly.reduce((a, b) => a + b.expenses, 0));
    const netProfit = round2(grossProfit - expensesTotal);

    res.json({
      success: true,
      data: {
        filters: { year, from: req.query.from || null, to: req.query.to || null },
        kpis: {
          grossRevenue,
          returnsTotal,
          netRevenue,
          cogs,
          grossProfit,
          grossMarginPct: netRevenue > 0 ? round2((grossProfit / netRevenue) * 100) : 0,
          expensesTotal,
          netProfit,
          netMarginPct: netRevenue > 0 ? round2((netProfit / netRevenue) * 100) : 0,
        },
        expensesByCategory: expCatRes.rows.map((r) => ({
          category: r.category,
          count: r.count,
          amount: round2(r.amount),
        })),
        monthly,
        quarterly,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
