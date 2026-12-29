/* ============================================
   Invenza — Dashboard JavaScript
   Charts and Dashboard Interactions
   ============================================ */

'use strict';

/* ============================================
   Dark Mode Chart Helpers
   ============================================ */
function isDark() {
  return document.documentElement.classList.contains('dark');
}

function chartColors() {
  const dark = isDark();
  return {
    grid:    dark ? 'rgba(51,65,85,0.8)'   : 'rgba(232,237,241,0.8)',
    tick:    dark ? '#94A3B8'               : '#6B7280',
    tooltip: dark ? 'rgba(30,41,59,0.97)'  : 'rgba(23,33,43,0.95)',
  };
}

/* ============================================
   Demo Data
   ============================================ */
const salesData = {
  monthly: [42500, 38900, 51200, 47300, 56800, 62100, 67347, 58400, 53200, 61800, 72000, 68500],
  weekly:  [12400, 15200, 11800, 14600, 13900, 16200, 18400, 14100],
  daily:   [2100, 1850, 2400, 2200, 2800, 3100, 2650],
  labels: {
    monthly: ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'],
    weekly:  ['Mon','Tue','Wed','Thu','Fri','Sat','Sun','Mon'],
    daily:   ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
  }
};

const customerData = {
  monthly: [120, 98, 145, 132, 178, 165, 203, 189, 142, 198, 221, 187],
  weekly:  [28, 35, 22, 41, 38, 52, 45],
  labels: {
    monthly: ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'],
    weekly:  ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
  }
};

/* ============================================
   Sales Statistics Chart
   ============================================ */
let salesChart = null;

function initSalesChart(period = 'monthly') {
  const ctx = document.getElementById('salesChart');
  if (!ctx) return;

  const labels = salesData.labels[period];
  const data   = salesData[period];
  const peakIdx = data.indexOf(Math.max(...data));

  if (salesChart) salesChart.destroy();

  salesChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Sales',
        data,
        borderColor: '#22B573',
        borderWidth: 2.5,
        tension: 0.4,
        fill: true,
        backgroundColor: (ctx) => {
          const chart = ctx.chart;
          const { ctx: c, chartArea } = chart;
          if (!chartArea) return 'transparent';
          const grad = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          grad.addColorStop(0, 'rgba(34,181,115,0.18)');
          grad.addColorStop(1, 'rgba(34,181,115,0.01)');
          return grad;
        },
        pointBackgroundColor: data.map((_, i) => i === peakIdx ? '#22B573' : 'transparent'),
        pointBorderColor: data.map((_, i) => i === peakIdx ? '#fff' : 'transparent'),
        pointBorderWidth: data.map((_, i) => i === peakIdx ? 3 : 0),
        pointRadius: data.map((_, i) => i === peakIdx ? 8 : 3),
        pointHoverRadius: 6,
        pointHoverBackgroundColor: '#22B573',
        pointHoverBorderColor: '#fff',
        pointHoverBorderWidth: 2,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: chartColors().tooltip,
          padding: 12,
          cornerRadius: 10,
          titleFont: { size: 12, weight: '600' },
          bodyFont: { size: 13 },
          callbacks: {
            label: (ctx) => ` $${ctx.parsed.y.toLocaleString()}`,
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: chartColors().tick,
            font: { size: 11, weight: '500' },
          }
        },
        y: {
          grid: {
            color: chartColors().grid,
            drawBorder: false,
          },
          border: { display: false, dash: [4, 4] },
          ticks: {
            color: chartColors().tick,
            font: { size: 11 },
            callback: (v) => '$' + (v >= 1000 ? (v/1000).toFixed(0) + 'k' : v),
          }
        }
      }
    }
  });
}

/* ============================================
   Customer Statistics Chart
   ============================================ */
let customerChart = null;

function initCustomerChart(period = 'monthly') {
  const ctx = document.getElementById('customerChart');
  if (!ctx) return;

  const labels = customerData.labels[period];
  const data   = customerData[period];
  const peakIdx = data.indexOf(Math.max(...data));

  if (customerChart) customerChart.destroy();

  customerChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Customers',
        data,
        backgroundColor: data.map((_, i) => i === peakIdx ? '#22B573' : 'rgba(34,181,115,0.18)'),
        borderColor: data.map((_, i) => i === peakIdx ? '#22B573' : 'transparent'),
        borderWidth: 0,
        borderRadius: 6,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: chartColors().tooltip,
          padding: 12,
          cornerRadius: 10,
          callbacks: {
            label: (ctx) => ` ${ctx.parsed.y} customers`,
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: chartColors().tick, font: { size: 11, weight: '500' } }
        },
        y: {
          grid: { color: chartColors().grid },
          border: { display: false },
          ticks: {
            color: chartColors().tick,
            font: { size: 11 },
            callback: (v) => v >= 1000 ? (v/1000).toFixed(1) + 'k' : v,
          }
        }
      }
    }
  });
}

/* ============================================
   Chart Period Switcher
   ============================================ */
function initChartFilters() {
  // Sales chart filter
  document.querySelectorAll('[data-sales-period]').forEach(btn => {
    btn.addEventListener('click', function() {
      document.querySelectorAll('[data-sales-period]').forEach(b => {
        b.classList.remove('btn-primary');
        b.classList.add('btn-secondary');
      });
      this.classList.remove('btn-secondary');
      this.classList.add('btn-primary');
      _currentSalesPeriod = this.dataset.salesPeriod;
      initSalesChart(_currentSalesPeriod);
    });
  });

  // Customer chart filter
  document.querySelectorAll('[data-customer-period]').forEach(btn => {
    btn.addEventListener('click', function() {
      document.querySelectorAll('[data-customer-period]').forEach(b => {
        b.classList.remove('btn-primary');
        b.classList.add('btn-secondary');
      });
      this.classList.remove('btn-secondary');
      this.classList.add('btn-primary');
      _currentCustomerPeriod = this.dataset.customerPeriod;
      initCustomerChart(_currentCustomerPeriod);
    });
  });
}

/* ============================================
   Date Filter
   ============================================ */
let _lastDashboardData = null;
let _activeDateFilter = '';

function initDateFilter() {
  document.querySelectorAll('[data-date-filter]').forEach(btn => {
    btn.addEventListener('click', function() {
      const period = this.dataset.dateFilter;
      const wasActive = this.classList.contains('active');

      document.querySelectorAll('[data-date-filter]').forEach(b => {
        b.classList.remove('active');
        b.style.background = '';
        b.style.color = '';
        b.style.borderColor = '';
      });

      if (wasActive) {
        _activeDateFilter = '';
        syncDashboardWithDB('');
        Toast.info('Showing All Time data', 'Date Filter');
      } else {
        this.classList.add('active');
        this.style.background = 'rgba(255,255,255,0.95)';
        this.style.color = 'var(--primary)';
        this.style.borderColor = 'rgba(255,255,255,0.95)';
        _activeDateFilter = period;
        syncDashboardWithDB(period);
        Toast.info(`Filtered: ${this.textContent.trim()}`, 'Date Filter');
      }
    });
  });
}

function exportDashboardCSV() {
  const rows = [];
  rows.push(['Invenza Dashboard Report', new Date().toISOString().split('T')[0], _activeDateFilter ? _activeDateFilter.toUpperCase() : 'ALL TIME']);
  rows.push([]);
  if (_lastDashboardData && _lastDashboardData.stats) {
    const s = _lastDashboardData.stats;
    rows.push(['Metric', 'Value']);
    rows.push(['Total Sales', s.totalSales]);
    rows.push(['Total Revenue', s.totalRevenue.toFixed(2)]);
    rows.push(['Total Cost', s.totalCost.toFixed(2)]);
    rows.push(['Net Profit', s.totalProfit.toFixed(2)]);
    rows.push(['Total Products', s.totalProducts]);
    rows.push(['Qty in Hand', s.totalStockQty]);
    rows.push(['Low Stock Items', s.lowStockCount]);
    rows.push(['Total Customers', s.totalCustomers]);
    rows.push(['Total Suppliers', s.totalSuppliers]);
    rows.push([]);
    if (Array.isArray(_lastDashboardData.recentSales) && _lastDashboardData.recentSales.length) {
      rows.push(['Recent Sales']);
      rows.push(['Invoice #', 'Customer', 'Date', 'Total', 'Payment Method', 'Status']);
      _lastDashboardData.recentSales.forEach(sale => {
        rows.push([sale.invoice_no, sale.customer_name || 'Walk-in', sale.date || '', Number(sale.total || 0).toFixed(2), sale.payment_method || '', sale.status || '']);
      });
    }
  } else {
    rows.push(['No live database metrics loaded yet.']);
  }

  const filename = `invenza-dashboard-${_activeDateFilter || 'all'}-${new Date().toISOString().split('T')[0]}.csv`;
  if (window.downloadCSV) {
    downloadCSV(filename, rows);
  }
  if (window.Toast) Toast.success('Dashboard CSV exported!', 'Export Complete');
}
window.exportDashboardCSV = exportDashboardCSV;

/* ============================================
   Dashboard Init
   ============================================ */
let _currentSalesPeriod   = 'monthly';
let _currentCustomerPeriod = 'monthly';

async function syncDashboardWithDB(period = '') {
  if (!window.InvenzaAPI) return;
  try {
    const res = await InvenzaAPI.getDashboardStats(period);
    if (res && res.success && res.stats) {
      _lastDashboardData = res;
      const s = res.stats;
      const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

      const user = (typeof getAuthUser === 'function') ? getAuthUser() : null;
      if (user && user.name) setText('welcome-title', `Welcome back, ${user.name.split(' ')[0]}!`);
      setText('welcome-low-count', `${s.lowStockCount || 0} items`);

      const salesCountEl = document.querySelector('.dash-stat-value[data-count]');
      if (salesCountEl && s.totalSales !== undefined) {
        salesCountEl.dataset.count = s.totalSales;
      }

      const revEl = document.querySelector('.dash-stat-value span[data-count]');
      if (revEl && s.totalRevenue !== undefined) {
        revEl.dataset.count = Math.round(s.totalRevenue);
      }

      const costEl = document.getElementById('dash-cost-val');
      if (costEl && s.totalCost !== undefined) {
        costEl.dataset.count = Math.round(s.totalCost);
      }

      const profitEl = document.getElementById('dash-profit-val');
      if (profitEl && s.totalProfit !== undefined) {
        profitEl.dataset.count = Math.round(s.totalProfit);
      }

      // Headline & Revenue Breakdown
      const fmtInt = (v) => (typeof formatCurrency === 'function' ? formatCurrency(v, { decimals: 0, locale: true }) : `$${Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
      setText('dash-chart-total', typeof formatCurrency === 'function' ? formatCurrency(s.totalRevenue || 0, { decimals: 2, locale: true }) : `$ ${Number(s.totalRevenue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      setText('rev-sales-count', `${s.totalSales || 0} transactions`);
      setText('rev-sales-amt', fmtInt(s.totalRevenue || 0));
      setText('rev-net-amt', fmtInt(s.totalRevenue || 0));
      setText('rev-cost-amt', fmtInt(s.totalCost || 0));
      setText('rev-profit-amt', fmtInt(s.totalProfit || 0));

      // Inventory, Users, Stock & Purchase Overviews
      setText('inv-qty-hand', String(s.totalStockQty ?? 0));
      setText('inv-will-receive', String(s.pendingPurchases ?? 0));
      setText('users-cust-count', String(s.totalCustomers ?? 0));
      setText('users-sup-count', String(s.totalSuppliers ?? 0));
      setText('stock-low-count', String(s.lowStockCount ?? 0).padStart(2, '0'));
      setText('stock-groups-count', String(s.totalCategories ?? 0));
      setText('stock-items-count', String(s.totalProducts ?? 0));
      setText('po-count-val', String(s.totalPurchases ?? 0));
      setText('po-cost-val', fmtInt(s.purchaseCost || 0));
      setText('po-returns-val', String(s.totalReturns ?? 0).padStart(2, '0'));

      // Monthly Chart
      if (res.monthlyChart && res.monthlyChart.length > 0) {
        salesData.monthly = res.monthlyChart.map(m => m.total);
        salesData.labels.monthly = res.monthlyChart.map(m => m.month);
        initSalesChart(_currentSalesPeriod);
      }

      // Recent Sales Table
      const recentTbody = document.getElementById('recent-sales-tbody');
      if (recentTbody && Array.isArray(res.recentSales) && res.recentSales.length > 0) {
        recentTbody.innerHTML = res.recentSales.map((sale, idx) => {
          const avatarIdx = (idx % 3) + 1;
          const dateStr = sale.date ? new Date(sale.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
          const badge = sale.status === 'Paid' ? 'badge-success' : sale.status === 'Pending' ? 'badge-warning' : 'badge-info';
          return `
            <tr>
              <td><a href="invoices/invoice-details.html?id=${sale.id}" class="text-[13px] font-semibold text-[var(--primary)] no-underline">${sale.invoice_no}</a></td>
              <td>
                <div class="flex items-center gap-2">
                  <img src="assets/img/avator/${avatarIdx}.jpg" alt="${sale.customer_name || 'Walk-in'}" class="w-8 h-8 rounded-full object-cover">
                  <span class="text-[13px] font-medium text-[var(--text)]">${sale.customer_name || 'Walk-in Customer'}</span>
                </div>
              </td>
              <td class="text-[13px] text-[var(--muted)]">${dateStr}</td>
              <td class="text-[13px] font-semibold text-[var(--text)]">${typeof formatCurrency === 'function' ? formatCurrency(sale.total || 0) : `$${Number(sale.total || 0).toFixed(2)}`}</td>
              <td class="text-[13px] text-[var(--muted)]">${sale.payment_method || 'Cash'}</td>
              <td><span class="badge ${badge}">${sale.status || 'Paid'}</span></td>
              <td><a href="invoices/invoice-details.html?id=${sale.id}" class="btn btn-secondary btn-sm">View</a></td>
            </tr>
          `;
        }).join('');
      }

      // Low Stock Products Table
      const lowBadge = document.getElementById('low-stock-badge');
      if (lowBadge) lowBadge.textContent = `${s.lowStockCount || 0} items`;
      const lowTbody = document.getElementById('low-stock-tbody');
      if (lowTbody && Array.isArray(res.lowStockItems)) {
        if (res.lowStockItems.length === 0) {
          lowTbody.innerHTML = '<tr><td colspan="6" class="text-center text-sm text-[var(--muted)] py-6">All products are adequately stocked!</td></tr>';
        } else {
          lowTbody.innerHTML = res.lowStockItems.map(p => {
            const imgSrc = p.image || 'assets/img/products/mouse.jpg';
            const badge = p.stock <= 0 ? '<span class="badge badge-danger">Out of Stock</span>' : '<span class="badge badge-warning">Low Stock</span>';
            return `
              <tr>
                <td>
                  <div class="flex items-center gap-2.5">
                    <img src="${imgSrc}" alt="${p.name}" class="w-9 h-9 rounded-[10px] object-cover bg-slate-100">
                    <span class="text-[13px] font-semibold text-[var(--text)]">${p.name}</span>
                  </div>
                </td>
                <td class="text-xs text-[var(--muted)] font-mono">${p.sku}</td>
                <td class="text-sm font-bold ${p.stock <= 0 ? 'text-[var(--danger)]' : 'text-[var(--warning)]'}">${p.stock}</td>
                <td class="text-[13px] text-[var(--muted)]">${p.min_stock}</td>
                <td>${badge}</td>
                <td><a href="purchases/add-purchase.html" class="btn btn-outline btn-sm">Reorder</a></td>
              </tr>
            `;
          }).join('');
        }
      }

      animateCounters();
    }
  } catch (err) {
    // Gracefully keep demo figures
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Slight delay to allow layout injection
  setTimeout(() => {
    initSalesChart(_currentSalesPeriod);
    initCustomerChart(_currentCustomerPeriod);
    initChartFilters();
    initDateFilter();
    animateCounters();
    syncDashboardWithDB();
  }, 300);
});

// Re-draw charts when dark mode is toggled so grid/tick colors update
document.addEventListener('themechange', () => {
  if (document.getElementById('salesChart'))   initSalesChart(_currentSalesPeriod);
  if (document.getElementById('customerChart')) initCustomerChart(_currentCustomerPeriod);
});

/* ============================================
   Counter Animation
   ============================================ */
function animateCounters() {
  document.querySelectorAll('[data-count]').forEach(el => {
    const target = parseFloat(el.dataset.count);
    const prefix = el.dataset.prefix || '';
    const suffix = el.dataset.suffix || '';
    const isDecimal = String(target).includes('.');
    const duration = 1200;
    const start = performance.now();

    function update(ts) {
      const progress = Math.min((ts - start) / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      const value = target * ease;
      el.textContent = prefix + (isDecimal ? value.toFixed(1) : Math.round(value).toLocaleString()) + suffix;
      if (progress < 1) requestAnimationFrame(update);
    }

    requestAnimationFrame(update);
  });
}
