/* ============================================
   Invenza — POS / Add Sale JavaScript
   Cart Management System
   ============================================ */

'use strict';

/* ============================================
   Product Catalog
   ============================================ */
const POS_PRODUCTS = [
  { id: 1, name: 'Wireless Mouse', sku: 'WM-001', price: 29.99, stock: 45, category: 'Electronics', img: '../assets/img/products/mouse.jpg' },
  { id: 2, name: 'Mechanical Keyboard', sku: 'MK-002', price: 89.99, stock: 23, category: 'Electronics', img: '../assets/img/products/keyboard.jpg' },
  { id: 3, name: 'USB-C Hub', sku: 'UH-003', price: 49.99, stock: 18, category: 'Electronics', img: '../assets/img/products/usb.jpg' },
  { id: 4, name: 'Laptop Stand', sku: 'LS-004', price: 39.99, stock: 31, category: 'Accessories', img: '../assets/img/products/laptop-stand.jpg' },
  { id: 5, name: 'Bluetooth Speaker', sku: 'BS-005', price: 79.99, stock: 12, category: 'Electronics', img: '../assets/img/products/speeker.jpg' },
  { id: 6, name: 'Webcam HD', sku: 'WC-006', price: 69.99, stock: 8, category: 'Electronics', img: '../assets/img/products/webcam.jpg' },
  { id: 7, name: 'Power Bank', sku: 'PB-007', price: 44.99, stock: 27, category: 'Electronics', img: '../assets/img/products/powerbank.jpg' },
  { id: 8, name: 'HDMI Cable', sku: 'HC-008', price: 14.99, stock: 64, category: 'Accessories', img: '../assets/img/products/hdmi-cable.jpg' },
  { id: 9, name: 'Wireless Headphones', sku: 'WH-009', price: 149.99, stock: 5, category: 'Electronics', img: '../assets/img/products/headphone.jpg' },
  { id: 10, name: 'Office Chair', sku: 'OC-010', price: 299.99, stock: 4, category: 'Furniture', img: '../assets/img/products/chair.jpg' },
  { id: 11, name: 'Monitor Stand', sku: 'MS-011', price: 35.99, stock: 19, category: 'Accessories', img: '../assets/img/products/laptop-stand.jpg' },
  { id: 12, name: 'Desk Lamp', sku: 'DL-012', price: 24.99, stock: 33, category: 'Furniture', img: '../assets/img/products/webcam.jpg' },
];

/* ============================================
   Cart State
   ============================================ */
let cart = [];
let posDiscount = 0;
let posTax = 10; // %
let posCustomer = null;

/* ============================================
   POS Initialize
   ============================================ */
async function loadPOSCustomers(selectedId = null) {
  const sel = document.getElementById('pos-customer');
  if (!sel || !window.InvenzaAPI) return;
  try {
    const res = await InvenzaAPI.getCustomers();
    if (res && res.success && Array.isArray(res.data)) {
      sel.innerHTML = '<option value="">Walk-in Customer (Guest)</option>' +
        res.data.map(c => `<option value="${c.id}" data-name="${c.name}" ${String(c.id) === String(selectedId) ? 'selected' : ''}>${c.name}${c.phone && c.phone !== 'N/A' ? ' (' + c.phone + ')' : ''}</option>`).join('');
      const opt = sel.options[sel.selectedIndex];
      posCustomer = sel.value ? { id: parseInt(sel.value, 10), name: opt?.dataset?.name || opt?.text } : null;
      sel.onchange = () => {
        const o = sel.options[sel.selectedIndex];
        posCustomer = sel.value ? { id: parseInt(sel.value, 10), name: o?.dataset?.name || o?.text } : null;
      };
    }
  } catch (e) {}
}

function openQuickAddCustomerModal() {
  if (!window.Modal) return;
  Modal.show({
    title: 'Quick Add Customer',
    size: 'sm',
    body: `
      <div class="flex flex-col gap-3">
        <div>
          <label class="form-label">Full Name <span class="required">*</span></label>
          <input type="text" id="q-cust-name" class="form-input" placeholder="e.g. Priya Sharma" required>
        </div>
        <div>
          <label class="form-label">Phone Number</label>
          <input type="text" id="q-cust-phone" class="form-input" placeholder="+91 98765-43210">
        </div>
        <div>
          <label class="form-label">Email</label>
          <input type="email" id="q-cust-email" class="form-input" placeholder="priya@example.com">
        </div>
      </div>
    `,
    footer: `
      <button class="btn btn-secondary" onclick="this.closest('.modal-backdrop').remove()">Cancel</button>
      <button class="btn btn-primary" onclick="saveQuickCustomer()">Save &amp; Select</button>
    `
  });
}

async function saveQuickCustomer() {
  const name = document.getElementById('q-cust-name')?.value?.trim();
  const phone = document.getElementById('q-cust-phone')?.value?.trim();
  const email = document.getElementById('q-cust-email')?.value?.trim();
  if (!name) { Toast.warning('Customer name is required.', 'Validation'); return; }
  try {
    const res = await InvenzaAPI.createCustomer({ name, phone, email, status: 'Active' });
    document.querySelector('.modal-backdrop')?.remove();
    Toast.success(`Customer "${name}" added!`, 'Customer Added');
    await loadPOSCustomers(res?.data?.id);
  } catch (err) {
    Toast.error(err.message || 'Failed to add customer', 'Error');
  }
}
window.openQuickAddCustomerModal = openQuickAddCustomerModal;
window.saveQuickCustomer = saveQuickCustomer;

const fmtCurrency = (val) => (typeof window.formatCurrency === 'function' ? window.formatCurrency(val) : `$${Number(val || 0).toFixed(2)}`);

function applyPOSCurrencyUI() {
  const sym = (typeof window.getCurrencyConfig === 'function' ? window.getCurrencyConfig().symbol : '$') || '$';
  const lbl = document.getElementById('pos-tendered-label');
  if (lbl) lbl.textContent = `Tendered Cash (${sym})`;
  document.querySelectorAll('.quick-amount-btn').forEach((btn) => {
    const num = btn.textContent.replace(/[^0-9.]/g, '');
    if (num) btn.textContent = `${sym}${num}`;
  });
}

async function initPOS() {
  applyPOSCurrencyUI();
  loadPOSCustomers();
  if (window.InvenzaAPI) {
    try {
      const [res] = await Promise.all([
        InvenzaAPI.getProducts(),
        InvenzaAPI.getSettings().catch(() => null)
      ]);
      applyPOSCurrencyUI();
      if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
        POS_PRODUCTS.length = 0;
        POS_PRODUCTS.push(...res.data.map(p => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          price: parseFloat(p.selling_price || p.sellingPrice || 0),
          stock: p.stock,
          category: p.category,
          img: p.image && !p.image.startsWith('../') ? '../' + p.image : (p.image || '../assets/img/products/mouse.jpg')
        })));
      }
    } catch (e) {
      console.log('ℹ️ POS operating in demo mode.');
    }
  }

  renderProductGrid(POS_PRODUCTS);
  bindPOSEvents();
  updateCart();
}

/* ============================================
   Render Product Grid
   ============================================ */
function renderProductGrid(products) {
  const grid = document.getElementById('pos-product-grid');
  if (!grid) return;

  if (products.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full flex flex-col items-center justify-center py-10 text-center">
        <svg class="mb-3 text-[var(--muted)]" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <div class="text-[15px] font-semibold text-[var(--text)]">No products found</div>
        <div class="text-[13px] text-[var(--muted)] mt-1">Try a different search term</div>
      </div>
    `;
    return;
  }

  grid.innerHTML = products.map((p, i) => {
    const inCart = cart.find(c => c.id === p.id);

    return `
      <div class="pos-product-card ${inCart ? 'in-cart' : ''}" onclick="addToCart(${p.id})" data-product-id="${p.id}">
        <div class="w-full h-[100px] rounded-[10px] mb-2.5 relative overflow-hidden bg-slate-100">
          <img src="${p.img}" alt="${p.name}" class="w-full h-full object-cover">
          ${inCart ? `<div class="absolute top-1.5 right-1.5 w-[22px] h-[22px] bg-[var(--primary)] rounded-full flex items-center justify-center">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>` : ''}
        </div>
        <div class="text-xs font-semibold text-[var(--text)] leading-tight mb-1">${p.name}</div>
        <div class="text-[11px] text-[var(--muted)] mb-1.5">${p.sku}</div>
        <div class="flex items-center justify-between">
          <span class="text-[13px] font-bold text-[var(--primary)]">${fmtCurrency(p.price)}</span>
          <span class="text-[10px] ${p.stock < 10 ? 'text-red-600' : 'text-[var(--muted)]'}">Qty: ${p.stock}</span>
        </div>
      </div>
    `;
  }).join('');
}

/* ============================================
   Add to Cart
   ============================================ */
function addToCart(productId) {
  const product = POS_PRODUCTS.find(p => p.id === productId);
  if (!product) return;

  if (product.stock === 0) {
    Toast.warning('This product is out of stock.', 'Out of Stock');
    return;
  }

  const existing = cart.find(c => c.id === productId);
  if (existing) {
    if (existing.qty >= product.stock) {
      Toast.warning(`Only ${product.stock} units available.`, 'Stock Limit');
      return;
    }
    existing.qty++;
  } else {
    cart.push({ ...product, qty: 1 });
  }

  updateCart();
  updateProductGrid();
}

/* ============================================
   Update Quantity
   ============================================ */
function updateQty(productId, delta) {
  const item = cart.find(c => c.id === productId);
  if (!item) return;

  const product = POS_PRODUCTS.find(p => p.id === productId);
  const newQty = item.qty + delta;

  if (newQty <= 0) {
    removeFromCart(productId);
    return;
  }

  if (product && newQty > product.stock) {
    Toast.warning(`Only ${product.stock} units available.`, 'Stock Limit');
    return;
  }

  item.qty = newQty;
  updateCart();
}

/* ============================================
   Remove from Cart
   ============================================ */
function removeFromCart(productId) {
  cart = cart.filter(c => c.id !== productId);
  updateCart();
  updateProductGrid();
}

/* ============================================
   Update Cart UI
   ============================================ */
function updateCart() {
  renderCartItems();
  calculateTotals();
  updateCartCount();
}

function renderCartItems() {
  const cartEl = document.getElementById('pos-cart-items');
  if (!cartEl) return;

  if (cart.length === 0) {
    cartEl.innerHTML = `
      <div class="flex flex-col items-center justify-center py-10 text-center">
        <div class="w-14 h-14 rounded-full bg-[var(--background)] flex items-center justify-center mb-3">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
        </div>
        <div class="text-sm font-semibold text-[var(--text)]">Cart is empty</div>
        <div class="text-xs text-[var(--muted)] mt-1">Click on products to add them</div>
      </div>
    `;
    return;
  }

  cartEl.innerHTML = cart.map(item => `
    <div class="flex items-center gap-2.5 py-3 border-b border-[var(--border)] cart-item-enter">
      <div class="flex-1 min-w-0">
        <div class="text-[13px] font-semibold text-[var(--text)] truncate">${item.name}</div>
        <div class="text-[11px] text-[var(--muted)]">${fmtCurrency(item.price)} each</div>
      </div>
      <div class="flex items-center gap-1.5 flex-shrink-0">
        <button onclick="updateQty(${item.id}, -1)" class="w-[26px] h-[26px] rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--muted)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition-all">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>
        <span class="text-[13px] font-semibold text-[var(--text)] min-w-[22px] text-center">${item.qty}</span>
        <button onclick="updateQty(${item.id}, 1)" class="w-[26px] h-[26px] rounded-lg bg-[var(--primary)] flex items-center justify-center text-white hover:bg-[var(--primary-dark)] transition-all">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </button>
      </div>
      <div class="text-right flex-shrink-0 min-w-[60px]">
        <div class="text-[13px] font-bold text-[var(--text)]">${fmtCurrency(item.price * item.qty)}</div>
        <button onclick="removeFromCart(${item.id})" class="border-none bg-transparent cursor-pointer text-red-500 hover:text-red-700 p-0 text-[11px] mt-0.5 font-medium transition-colors">Remove</button>
      </div>
    </div>
  `).join('');
}

function calculateTotals() {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discount = (subtotal * posDiscount) / 100;
  const taxAmount = ((subtotal - discount) * posTax) / 100;
  const total = subtotal - discount + taxAmount;

  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  set('pos-subtotal', fmtCurrency(subtotal));
  set('pos-discount', discount > 0 ? `-${fmtCurrency(discount)}` : fmtCurrency(0));
  set('pos-tax', fmtCurrency(taxAmount));
  set('pos-total', fmtCurrency(total));
  set('pos-total-label', fmtCurrency(total));

  // Update change
  const paid = parseFloat(document.getElementById('pos-paid-amount')?.value || 0);
  const change = paid - total;
  const changeEl = document.getElementById('pos-change');
  if (changeEl) {
    changeEl.textContent = paid > 0 ? fmtCurrency(Math.max(0, change)) : fmtCurrency(0);
    changeEl.className = `h-11 rounded-xl flex items-center px-3.5 font-bold text-sm ${change >= 0 ? 'bg-emerald-50 border border-emerald-200 text-emerald-700' : 'bg-red-50 border border-red-200 text-red-600'}`;
  }
}

function updateCartCount() {
  const count = cart.reduce((sum, item) => sum + item.qty, 0);
  const countEl = document.getElementById('pos-cart-count');
  if (countEl) {
    countEl.textContent = count;
    countEl.style.display = count > 0 ? 'inline-flex' : 'none';
  }
}

function updateProductGrid() {
  const cards = document.querySelectorAll('.pos-product-card');
  cards.forEach(card => {
    const id = parseInt(card.dataset.productId);
    const inCart = cart.find(c => c.id === id);
    if (inCart) {
      card.classList.add('in-cart');
    } else {
      card.classList.remove('in-cart');
    }
  });
}

/* ============================================
   Complete Sale
   ============================================ */
function completeSale() {
  if (cart.length === 0) {
    Toast.warning('Add at least one product to the cart.', 'Empty Cart');
    return;
  }

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discount = (subtotal * posDiscount) / 100;
  const tax = ((subtotal - discount) * posTax) / 100;
  const total = subtotal - discount + tax;

  Modal.show({
    title: 'Complete Sale',
    size: 'sm',
    body: `
      <div class="text-center mb-5">
        <div class="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-3">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#16A34A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </div>
        <div class="text-[17px] font-bold text-[var(--text)]">Confirm Sale</div>
        <div class="text-[13px] text-[var(--muted)] mt-1">${cart.length} item(s) &middot; ${cart.reduce((s,i)=>s+i.qty,0)} units</div>
      </div>
      <div class="bg-[var(--background)] rounded-xl p-4 mb-4">
        <div class="flex justify-between mb-2 text-[13px]">
          <span class="text-[var(--muted)]">Subtotal</span>
          <span class="text-[var(--text)] font-medium">${fmtCurrency(subtotal)}</span>
        </div>
        <div class="flex justify-between mb-2 text-[13px]">
          <span class="text-[var(--muted)]">Discount (${posDiscount}%)</span>
          <span class="text-red-600 font-medium">${discount > 0 ? `-${fmtCurrency(discount)}` : fmtCurrency(0)}</span>
        </div>
        <div class="flex justify-between mb-3 text-[13px]">
          <span class="text-[var(--muted)]">Tax (${posTax}%)</span>
          <span class="text-[var(--text)] font-medium">${fmtCurrency(tax)}</span>
        </div>
        <div class="flex justify-between text-[16px] font-bold border-t border-[var(--border)] pt-3">
          <span class="text-[var(--text)]">Grand Total</span>
          <span class="text-[var(--primary)]">${fmtCurrency(total)}</span>
        </div>
      </div>
      <div>
        <label class="form-label">Payment Method</label>
        <select class="form-input form-select" id="sale-payment-method">
          <option>Cash</option>
          <option>Credit Card</option>
          <option>Bank Transfer</option>
          <option>Mobile Payment</option>
        </select>
      </div>
    `,
    footer: `
      <button class="btn btn-secondary" onclick="this.closest('.modal-backdrop').remove()">Cancel</button>
      <button class="btn btn-primary" onclick="processSale()">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        Complete Sale
      </button>
    `
  });
}

async function processSale() {
  const methodSelect = document.getElementById('sale-payment-method');
  const paymentMethod = methodSelect ? methodSelect.value : 'Cash';
  document.querySelector('.modal-backdrop')?.remove();

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountVal = (subtotal * posDiscount) / 100;
  const taxVal = ((subtotal - discountVal) * posTax) / 100;
  const totalVal = subtotal - discountVal + taxVal;
  const cartSnapshot = cart.map(item => ({ ...item }));
  const customerName = posCustomer ? posCustomer.name : 'Walk-in Customer';
  const paidInputEl = document.getElementById('pos-paid-amount');
  const paidInputVal = parseFloat(paidInputEl?.value || 0);
  const paidVal = paidInputVal > 0 ? paidInputVal : totalVal;
  const changeVal = Math.max(0, paidVal - totalVal);

  const salePayload = {
    customer_id: posCustomer ? posCustomer.id : null,
    customer_name: customerName,
    payment_method: paymentMethod,
    discount: discountVal,
    tax: taxVal,
    items: cart.map(item => ({
      product_id: item.id,
      name: item.name,
      sku: item.sku,
      unit_price: item.price,
      quantity: item.qty
    }))
  };

  try {
    let invoiceNo = 'INV-' + Date.now().toString().slice(-6);
    let createdSaleId = null;
    let storeSettings = null;
    if (window.InvenzaAPI) {
      const [res, settingsRes] = await Promise.all([
        InvenzaAPI.createSale(salePayload),
        InvenzaAPI.getSettings().catch(() => null)
      ]);
      if (res && res.data) {
        if (res.data.invoice_no) invoiceNo = res.data.invoice_no;
        if (res.data.id) createdSaleId = res.data.id;
      }
      if (settingsRes && settingsRes.success && settingsRes.data) {
        storeSettings = settingsRes.data;
      }
    }

    // Update local stock in POS_PRODUCTS
    cart.forEach(item => {
      const prod = POS_PRODUCTS.find(p => p.id === item.id);
      if (prod) prod.stock = Math.max(0, prod.stock - item.qty);
    });

    cart = [];
    posDiscount = 0;
    if (paidInputEl) paidInputEl.value = '';
    updateCart();
    renderProductGrid(POS_PRODUCTS);

    Toast.success(`Sale ${invoiceNo} recorded in database!`, 'Sale Complete');

    const discountInput = document.getElementById('pos-discount-input');
    if (discountInput) discountInput.value = '';

    const storeName = storeSettings?.company_name || 'Invenza Inc.';
    const storeAddr = storeSettings?.address || '100 Tech Park Avenue, Suite 400';
    const storePhone = storeSettings?.phone || '+1 (555) 019-2834';
    const storeEmail = storeSettings?.email || 'contact@invenza.io';
    const storeTax = storeSettings?.tax_number || '';
    const receiptFooter = storeSettings?.preferences?.sales?.receipt_footer || 'Thank you for shopping with Invenza! Returns accepted within 14 days with original receipt.';
    let cashierName = 'Admin';
    try {
      const u = JSON.parse(localStorage.getItem('invenza_user') || 'null');
      if (u && (u.name || u.username)) cashierName = u.name || u.username;
    } catch (e) {}
    const nowStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const receiptRowsHtml = cartSnapshot.map(item => `
      <tr>
        <td class="col-item">
          <div class="thermal-receipt-item-name">${item.name}</div>
          ${item.sku ? `<div class="thermal-receipt-item-sku">${item.sku}</div>` : ''}
        </td>
        <td class="col-qty">${item.qty}</td>
        <td class="col-price">${fmtCurrency(item.price)}</td>
        <td class="col-total">${fmtCurrency(item.price * item.qty)}</td>
      </tr>
    `).join('');

    if (window.Modal) {
      Modal.show({
        title: 'Sale Completed — Receipt',
        size: 'sm',
        body: `
          <div class="thermal-receipt">
            <div class="thermal-receipt-header">
              <div class="thermal-receipt-store">${storeName}</div>
              ${storeAddr ? `<div class="thermal-receipt-sub">${storeAddr}</div>` : ''}
              ${storePhone ? `<div class="thermal-receipt-sub">Tel: ${storePhone}</div>` : ''}
              ${storeEmail ? `<div class="thermal-receipt-sub">${storeEmail}</div>` : ''}
              ${storeTax ? `<div class="thermal-receipt-sub">Tax ID: ${storeTax}</div>` : ''}
            </div>
            <hr class="thermal-receipt-divider">
            <div class="thermal-receipt-meta">
              <div class="thermal-receipt-row"><span>Invoice #:</span><span>${invoiceNo}</span></div>
              <div class="thermal-receipt-row"><span>Date:</span><span>${nowStr}</span></div>
              <div class="thermal-receipt-row"><span>Cashier:</span><span>${cashierName}</span></div>
              <div class="thermal-receipt-row"><span>Customer:</span><span>${customerName}</span></div>
              <div class="thermal-receipt-row"><span>Payment:</span><span>${paymentMethod}</span></div>
              <div class="thermal-receipt-row"><span>Status:</span><span>Paid</span></div>
            </div>
            <hr class="thermal-receipt-divider">
            <table class="thermal-receipt-table">
              <thead>
                <tr>
                  <th class="col-item">Item</th>
                  <th class="col-qty">Qty</th>
                  <th class="col-price">Price</th>
                  <th class="col-total">Total</th>
                </tr>
              </thead>
              <tbody>${receiptRowsHtml}</tbody>
            </table>
            <hr class="thermal-receipt-divider">
            <div class="thermal-receipt-totals">
              <div class="thermal-receipt-row"><span>Subtotal:</span><span>${fmtCurrency(subtotal)}</span></div>
              <div class="thermal-receipt-row"><span>Discount:</span><span>${discountVal > 0 ? `-${fmtCurrency(discountVal)}` : fmtCurrency(0)}</span></div>
              <div class="thermal-receipt-row"><span>Tax:</span><span>${fmtCurrency(taxVal)}</span></div>
              <div class="thermal-receipt-grand"><span>Total:</span><span>${fmtCurrency(totalVal)}</span></div>
              <div class="thermal-receipt-row"><span>Paid:</span><span>${fmtCurrency(paidVal)}</span></div>
              <div class="thermal-receipt-row"><span>Change:</span><span>${fmtCurrency(changeVal)}</span></div>
            </div>
            <hr class="thermal-receipt-divider">
            <div class="thermal-receipt-footer">
              <div style="font-weight:700;letter-spacing:0.6px;margin-bottom:3px;">*** THANK YOU ***</div>
              <div>${receiptFooter}</div>
            </div>
          </div>
        `,
        footer: `
          <button class="btn btn-secondary" onclick="this.closest('.modal-backdrop').remove()">New Sale</button>
          <button class="btn btn-secondary" onclick="window.print()">Print Receipt</button>
          <a href="../invoices/invoice-details.html${createdSaleId ? '?id=' + createdSaleId : ''}" class="btn btn-primary">View Invoice</a>
        `
      });
    }
  } catch (err) {
    Toast.error(err.message || 'Failed to record sale in database', 'Error');
  }
}

/* ============================================
   Bind POS Events
   ============================================ */
function bindPOSEvents() {
  // Product search
  const searchEl = document.getElementById('pos-search');
  if (searchEl) {
    searchEl.addEventListener('input', function() {
      const q = this.value.toLowerCase();
      const filtered = POS_PRODUCTS.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
      renderProductGrid(filtered);
    });
  }

  // Category filter
  const catFilter = document.getElementById('pos-category-filter');
  if (catFilter) {
    catFilter.addEventListener('change', function() {
      const cat = this.value;
      const filtered = cat === 'all' ? POS_PRODUCTS : POS_PRODUCTS.filter(p => p.category === cat);
      renderProductGrid(filtered);
    });
  }

  // Discount
  const discountInput = document.getElementById('pos-discount-input');
  if (discountInput) {
    discountInput.addEventListener('input', function() {
      posDiscount = Math.min(100, Math.max(0, parseFloat(this.value) || 0));
      calculateTotals();
    });
  }

  // Tax
  const taxInput = document.getElementById('pos-tax-input');
  if (taxInput) {
    taxInput.addEventListener('input', function() {
      posTax = Math.min(100, Math.max(0, parseFloat(this.value) || 0));
      calculateTotals();
    });
  }

  // Paid amount
  const paidInput = document.getElementById('pos-paid-amount');
  if (paidInput) {
    paidInput.addEventListener('input', calculateTotals);
  }

  // Clear cart
  const clearBtn = document.getElementById('pos-clear-cart');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (cart.length === 0) return;
      Modal.confirm({
        title: 'Clear Cart',
        message: 'Are you sure you want to remove all items from the cart?',
        type: 'warning',
        confirmText: 'Clear Cart',
        onConfirm: () => {
          cart = [];
          posDiscount = 0;
          updateCart();
          renderProductGrid(POS_PRODUCTS);
          Toast.info('Cart cleared.', 'Cart');
        }
      });
    });
  }

  // Complete sale button
  const completeBtn = document.getElementById('pos-complete-btn');
  if (completeBtn) {
    completeBtn.addEventListener('click', completeSale);
  }
}

/* ============================================
   Export
   ============================================ */
window.addToCart = addToCart;
window.removeFromCart = removeFromCart;
window.updateQty = updateQty;
window.completeSale = completeSale;
window.processSale = processSale;
window.initPOS = initPOS;

window.addEventListener('invenza:currency-changed', () => {
  if (document.getElementById('pos-product-grid')) {
    applyPOSCurrencyUI();
    renderProductGrid(POS_PRODUCTS);
    updateCart();
  }
});

document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('pos-product-grid')) {
    setTimeout(initPOS, 300);
  }
});