/* ============================================
   Invenza — API Client System
   Connects UI to Node.js / PostgreSQL Backend
   ============================================ */

'use strict';

(function(window) {
  const API_BASE = window.API_BASE_URL || '/api';

  async function request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const token = localStorage.getItem('invenza_token');

    const defaultHeaders = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };

    if (token) {
      defaultHeaders['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          ...defaultHeaders,
          ...options.headers,
        },
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || data.error || `HTTP error ${response.status}`);
      }

      return data;
    } catch (err) {
      console.warn(`[InvenzaAPI] Request to ${url} failed:`, err.message);
      throw err;
    }
  }

  function toQueryString(params = {}) {
    const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
    if (entries.length === 0) return '';
    return '?' + new URLSearchParams(entries).toString();
  }

  function syncCurrencyConfig(res) {
    if (res && res.success && res.data) {
      const cfg = {
        currency: res.data.currency || 'USD',
        symbol: res.data.currency_symbol || '$',
        position: res.data.currency_position || 'before',
      };
      try { localStorage.setItem('invenza_currency', JSON.stringify(cfg)); } catch (e) {}
      if (typeof window.setCurrencyConfig === 'function') window.setCurrencyConfig(cfg);
    }
    return res;
  }

  let _pendingSettingsPromise = null;

  const InvenzaAPI = {
    // Health / Connection Check
    async checkHealth() {
      return request('/health');
    },

    // Authentication & Session
    async login(email, password) {
      const res = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (res && res.success && res.user) {
        localStorage.setItem('invenza_token', res.token);
        localStorage.setItem('invenza_user', JSON.stringify(res.user));
      }
      return res;
    },

    logout() {
      localStorage.removeItem('invenza_token');
      localStorage.removeItem('invenza_user');
      window.location.href = (window.BASE_PATH || './') + 'pages/login.html';
    },

    getCurrentUser() {
      try {
        const u = localStorage.getItem('invenza_user');
        return u ? JSON.parse(u) : null;
      } catch (e) {
        return null;
      }
    },

    isAuthenticated() {
      return !!localStorage.getItem('invenza_token');
    },

    // Users Management
    async getUsers() {
      return request('/users');
    },

    async createUser(userData) {
      return request('/users', {
        method: 'POST',
        body: JSON.stringify(userData),
      });
    },

    async updateUser(id, userData) {
      return request(`/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(userData),
      });
    },

    async deleteUser(id) {
      return request(`/users/${id}`, {
        method: 'DELETE',
      });
    },

    // Products
    async getProducts(params = {}) {
      const query = new URLSearchParams(params).toString();
      return request(`/products${query ? '?' + query : ''}`);
    },

    async getProduct(id) {
      return request(`/products/${id}`);
    },

    async createProduct(productData) {
      return request('/products', {
        method: 'POST',
        body: JSON.stringify(productData),
      });
    },

    async updateProduct(id, productData) {
      return request(`/products/${id}`, {
        method: 'PUT',
        body: JSON.stringify(productData),
      });
    },

    async deleteProduct(id) {
      return request(`/products/${id}`, {
        method: 'DELETE',
      });
    },

    // Sales & POS
    async getSales() {
      return request('/sales');
    },

    async getSale(id) {
      return request(`/sales/${id}`);
    },

    async createSale(saleData) {
      return request('/sales', {
        method: 'POST',
        body: JSON.stringify(saleData),
      });
    },

    // Customers
    async getCustomers() {
      return request('/customers');
    },

    async createCustomer(customerData) {
      return request('/customers', {
        method: 'POST',
        body: JSON.stringify(customerData),
      });
    },

    async updateCustomer(id, customerData) {
      return request(`/customers/${id}`, {
        method: 'PUT',
        body: JSON.stringify(customerData),
      });
    },

    async deleteCustomer(id) {
      return request(`/customers/${id}`, {
        method: 'DELETE',
      });
    },

    // Suppliers
    async getSuppliers() {
      return request('/suppliers');
    },

    async createSupplier(supplierData) {
      return request('/suppliers', {
        method: 'POST',
        body: JSON.stringify(supplierData),
      });
    },

    async updateSupplier(id, supplierData) {
      return request(`/suppliers/${id}`, {
        method: 'PUT',
        body: JSON.stringify(supplierData),
      });
    },

    async deleteSupplier(id) {
      return request(`/suppliers/${id}`, {
        method: 'DELETE',
      });
    },

    // Expenses
    async getExpenses() {
      return request('/expenses');
    },

    async createExpense(expenseData) {
      return request('/expenses', {
        method: 'POST',
        body: JSON.stringify(expenseData),
      });
    },

    async deleteExpense(id) {
      return request(`/expenses/${id}`, {
        method: 'DELETE',
      });
    },

    // Dashboard Live Stats
    async getDashboardStats(period = '') {
      return request(`/dashboard/stats${period ? '?period=' + encodeURIComponent(period) : ''}`);
    },

    // Categories, Brands, Units & Stock Adjustments
    async getCategories() { return request('/categories'); },
    async createCategory(data) { return request('/categories', { method: 'POST', body: JSON.stringify(data) }); },
    async deleteCategory(id) { return request(`/categories/${id}`, { method: 'DELETE' }); },

    async getBrands() { return request('/brands'); },
    async createBrand(data) { return request('/brands', { method: 'POST', body: JSON.stringify(data) }); },
    async deleteBrand(id) { return request(`/brands/${id}`, { method: 'DELETE' }); },

    async getUnits() { return request('/units'); },
    async createUnit(data) { return request('/units', { method: 'POST', body: JSON.stringify(data) }); },
    async deleteUnit(id) { return request(`/units/${id}`, { method: 'DELETE' }); },

    async getStockAdjustments() { return request('/stock-adjustments'); },
    async createStockAdjustment(data) { return request('/stock-adjustments', { method: 'POST', body: JSON.stringify(data) }); },

    // Purchases
    async getPurchases() { return request('/purchases'); },
    async getPurchase(id) { return request(`/purchases/${id}`); },
    async createPurchase(data) { return request('/purchases', { method: 'POST', body: JSON.stringify(data) }); },
    async receivePurchase(id) { return request(`/purchases/${id}/receive`, { method: 'PUT' }); },

    // Store Settings
    async getSettings() {
      if (_pendingSettingsPromise) return _pendingSettingsPromise;
      _pendingSettingsPromise = request('/settings')
        .then(syncCurrencyConfig)
        .finally(() => { _pendingSettingsPromise = null; });
      return _pendingSettingsPromise;
    },
    async updateSettings(data) {
      const res = await request('/settings', { method: 'PUT', body: JSON.stringify(data) });
      return syncCurrencyConfig(res);
    },

    // Reports
    async getReportsSummary(params = {}) { return request(`/reports/summary${toQueryString(params)}`); },
    async getSalesReport(params = {}) { return request(`/reports/sales${toQueryString(params)}`); },
    async getInventoryReport() { return request('/reports/inventory'); },
    async getCustomersReport(params = {}) { return request(`/reports/customers${toQueryString(params)}`); },
    async getPurchasesReport(params = {}) { return request(`/reports/purchases${toQueryString(params)}`); },
    async getSuppliersReport(params = {}) { return request(`/reports/suppliers${toQueryString(params)}`); },
    async getProfitLossReport(params = {}) { return request(`/reports/profit-loss${toQueryString(params)}`); },

    // Sales & Purchase Returns
    async getSalesReturns() { return request('/sales-returns'); },
    async createSalesReturn(data) { return request('/sales-returns', { method: 'POST', body: JSON.stringify(data) }); },
    async getPurchaseReturns() { return request('/purchase-returns'); },
    async createPurchaseReturn(data) { return request('/purchase-returns', { method: 'POST', body: JSON.stringify(data) }); },
  };

  window.InvenzaAPI = InvenzaAPI;
})(window);
