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
  min: parseInt(process.env.DB_POOL_MIN || '2', 10),
  max: parseInt(process.env.DB_POOL_MAX || '20', 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  statement_timeout: parseInt(process.env.DB_STATEMENT_TIMEOUT_MS || '30000', 10),
  query_timeout: parseInt(process.env.DB_QUERY_TIMEOUT_MS || '30000', 10),
});

const SLOW_QUERY_MS = parseInt(process.env.DB_SLOW_QUERY_MS || '200', 10);

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client:', err.message);
});

async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  if (duration > SLOW_QUERY_MS) {
    console.warn(`[DB Slow Query] ${duration}ms:`, text.replace(/\s+/g, ' ').trim().slice(0, 100));
  }
  return res;
}

async function getClient() {
  return pool.connect();
}

/**
 * Execute a callback inside a PostgreSQL transaction, automatically
 * committing on success or rolling back on error.
 */
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('Rollback error:', rollbackErr.message);
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Atomically get the next sequence value for document numbering.
 * Falls back to creating & syncing the sequence if it does not exist yet.
 */
async function nextSequence(executor, sequenceName, tableName, offset = 0) {
  try {
    const res = await executor.query(`SELECT nextval($1)::int AS seq`, [sequenceName]);
    return res.rows[0].seq;
  } catch (err) {
    if (err.code === '42P01') {
      await executor.query(
        `CREATE SEQUENCE IF NOT EXISTS ${sequenceName};
         SELECT setval('${sequenceName}', GREATEST((SELECT COALESCE(MAX(id), 0) + ${offset} FROM ${tableName}), 1), false);`
      );
      const res = await executor.query(`SELECT nextval($1)::int AS seq`, [sequenceName]);
      return res.rows[0].seq;
    }
    throw err;
  }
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

async function closePool() {
  await pool.end();
}

module.exports = {
  pool,
  query,
  getClient,
  withTransaction,
  nextSequence,
  testConnection,
  closePool,
};
