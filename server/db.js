const { Pool } = require('pg');
require('dotenv').config();

const connectionString = process.env.DATABASE_URL ? process.env.DATABASE_URL.trim() : null;

let poolConfig = {};

if (connectionString) {
  poolConfig.connectionString = connectionString;
  // If remote host (e.g. Neon, Supabase, Render, AWS, Railway), enable SSL with rejectUnauthorized: false
  if (
    connectionString.includes('neon.tech') ||
    connectionString.includes('supabase.co') ||
    connectionString.includes('railway.app') ||
    connectionString.includes('render.com') ||
    connectionString.includes('aws') ||
    (process.env.DB_SSL && process.env.DB_SSL.trim() === 'true')
  ) {
    poolConfig.ssl = { rejectUnauthorized: false };
  }
} else {
  poolConfig = {
    host: (process.env.DB_HOST || 'localhost').trim(),
    port: parseInt((process.env.DB_PORT || '5432').trim(), 10),
    user: (process.env.DB_USER || 'postgres').trim(),
    password: (process.env.DB_PASSWORD || '').trim(),
    database: (process.env.DB_NAME || 'invenza').trim(),
    ssl: (process.env.DB_SSL || '').trim() === 'true' ? { rejectUnauthorized: false } : false,
  };
}

const pool = new Pool({
  ...poolConfig,
  max: parseInt(process.env.DB_POOL_MAX || '20', 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client:', err.message);
});

async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (duration > 200) {
    console.warn(`[DB Slow Query] ${duration}ms:`, text.replace(/\s+/g, ' ').trim().slice(0, 100));
  }
  return res;
}

async function getClient() {
  const client = await pool.connect();
  return client;
}

async function testConnection() {
  try {
    const res = await pool.query('SELECT NOW() as current_time, current_database() as db_name');
    return {
      connected: true,
      time: res.rows[0].current_time,
      database: res.rows[0].db_name,
    };
  } catch (error) {
    return {
      connected: false,
      error: error.message,
    };
  }
}

module.exports = {
  pool,
  query,
  getClient,
  testConnection,
};
