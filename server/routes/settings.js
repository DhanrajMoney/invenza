const express = require('express');
const router = express.Router();
const { query } = require('../db');

let preferencesEnsured = false;
let cachedSettings = null;

async function ensurePreferencesColumn() {
  if (preferencesEnsured) return;
  await query(`ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS preferences JSONB DEFAULT '{}'::jsonb`);
  preferencesEnsured = true;
}

// GET /api/settings
router.get('/', async (req, res) => {
  try {
    if (cachedSettings) {
      return res.json({ success: true, data: cachedSettings });
    }
    await ensurePreferencesColumn();
    let result = await query('SELECT * FROM store_settings ORDER BY id ASC LIMIT 1');
    if (result.rows.length === 0) {
      result = await query(`INSERT INTO store_settings (company_name) VALUES ('Invenza Retail Inc.') RETURNING *`);
    }
    cachedSettings = result.rows[0];
    res.json({ success: true, data: cachedSettings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/settings
router.put('/', async (req, res) => {
  try {
    await ensurePreferencesColumn();
    const {
      company_name,
      tax_number,
      email,
      phone,
      address,
      currency,
      currency_symbol,
      currency_position,
      invoice_prefix,
      timezone,
      preferences
    } = req.body;

    const existing = await query('SELECT id FROM store_settings ORDER BY id ASC LIMIT 1');
    let result;
    const prefsJson = preferences ? JSON.stringify(preferences) : '{}';
    if (existing.rows.length === 0) {
      result = await query(
        `INSERT INTO store_settings (company_name, tax_number, email, phone, address, currency, currency_symbol, currency_position, invoice_prefix, timezone, preferences)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb) RETURNING *`,
        [company_name || 'Invenza Retail Inc.', tax_number, email, phone, address, currency || 'USD', currency_symbol || '$', currency_position || 'before', invoice_prefix || 'INV-', timezone || 'UTC', prefsJson]
      );
    } else {
      result = await query(
        `UPDATE store_settings
         SET company_name = COALESCE($1, company_name),
             tax_number = COALESCE($2, tax_number),
             email = COALESCE($3, email),
             phone = COALESCE($4, phone),
             address = COALESCE($5, address),
             currency = COALESCE($6, currency),
             currency_symbol = COALESCE($7, currency_symbol),
             currency_position = COALESCE($8, currency_position),
             invoice_prefix = COALESCE($9, invoice_prefix),
             timezone = COALESCE($10, timezone),
             preferences = COALESCE(preferences, '{}'::jsonb) || $11::jsonb,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $12
         RETURNING *`,
        [company_name ?? null, tax_number ?? null, email ?? null, phone ?? null, address ?? null, currency ?? null, currency_symbol ?? null, currency_position ?? null, invoice_prefix ?? null, timezone ?? null, prefsJson, existing.rows[0].id]
      );
    }

    cachedSettings = result.rows[0];
    res.json({ success: true, data: cachedSettings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
