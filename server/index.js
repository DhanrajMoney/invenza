const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { testConnection, closePool } = require('./db');

// Route modules
const productsRouter = require('./routes/products');
const salesRouter = require('./routes/sales');
const customersRouter = require('./routes/customers');
const suppliersRouter = require('./routes/suppliers');
const expensesRouter = require('./routes/expenses');
const dashboardRouter = require('./routes/dashboard');
const authRouter = require('./routes/auth');
const usersRouter = require('./routes/users');
const inventoryMetaRouter = require('./routes/inventoryMeta');
const purchasesRouter = require('./routes/purchases');
const settingsRouter = require('./routes/settings');
const reportsRouter = require('./routes/reports');
const returnsRouter = require('./routes/returns');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Auto-redirect duplicate subfolder paths (e.g. /users/users/roles.html -> /users/roles.html)
app.use((req, res, next) => {
  const parts = req.path.split('/').filter(Boolean);
  if (parts.length >= 2 && parts[0] === parts[1]) {
    parts.shift();
    return res.redirect(301, '/' + parts.join('/'));
  }
  next();
});

// Serve frontend static assets & HTML pages (cache images, revalidate JS/CSS/HTML via ETag)
const rootDir = path.join(__dirname, '..');
app.use('/assets', express.static(path.join(rootDir, 'assets'), {
  maxAge: '1d',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.js') || filePath.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));
app.use(express.static(rootDir, {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));

// Health & Database Connection Status Check
app.get('/api/health', async (req, res) => {
  const dbStatus = await testConnection();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    database: dbStatus,
  });
});

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/products', productsRouter);
app.use('/api/sales', salesRouter);
app.use('/api/customers', customersRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/expenses', expensesRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api', inventoryMetaRouter);
app.use('/api/purchases', purchasesRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api', returnsRouter);

// Fallback to index.html for root if needed
app.get('/', (req, res) => {
  res.sendFile(path.join(rootDir, 'index.html'));
});

// Global error-handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err.message);
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Internal Server Error'
  });
});

// Start Server
const server = app.listen(PORT, async () => {
  console.log('====================================================');
  console.log(`🚀 Invenza Server running at http://localhost:${PORT}`);
  console.log('====================================================');

  const dbStatus = await testConnection();
  if (dbStatus.connected) {
    console.log(`✅ PostgreSQL Connected: [${dbStatus.database}] at ${dbStatus.time}`);
  } else {
    console.log(`⚠️ PostgreSQL Not Connected: ${dbStatus.error}`);
    console.log(`👉 Please verify your DATABASE_URL in .env`);
    console.log(`   Run 'npm run db:setup' once configured to initialize tables & seed data.`);
  }
  console.log('====================================================\n');
});

async function shutdown(signal) {
  console.log(`\nReceived ${signal}. Closing HTTP server and PostgreSQL pool...`);
  server.close(async () => {
    try {
      await closePool();
    } catch (err) {
      console.error('Error closing PostgreSQL pool:', err.message);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = app;
