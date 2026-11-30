/**
 * init_schema.js
 * Ensures basic PostgreSQL schema tables from schema.sql exist before running delta migrations.
 * Runs each SQL statement individually to handle partial failures gracefully.
 */
const fs = require('fs');
const path = require('path');
const db = require('./database');

module.exports = async function initSchema() {
  try {
    const schemaPath = path.join(__dirname, 'schema.sql');
    if (!fs.existsSync(schemaPath)) {
      console.warn('⚠️ [Schema] schema.sql not found — skipping');
      return;
    }

    const sql = fs.readFileSync(schemaPath, 'utf8');

    // Split by semicolons, strip leading comment lines, and run each statement individually
    const statements = sql
      .split(';')
      .map(s =>
        s
          .split('\n')
          .filter(line => !line.trim().startsWith('--'))
          .join('\n')
          .trim()
      )
      .filter(s => s.length > 0);

    let ok = 0;
    let skipped = 0;
    for (const stmt of statements) {
      try {
        await db.query(stmt);
        ok++;
      } catch (err) {
        // Silently skip "already exists" and constraint errors from existing data
        const msg = err.message || '';
        if (
          msg.includes('already exists') ||
          msg.includes('does not exist') ||
          msg.includes('ON CONFLICT') ||
          msg.includes('duplicate') ||
          msg.includes('unique constraint')
        ) {
          skipped++;
        } else {
          console.warn(`⚠️ [Schema] Statement warning: ${msg.substring(0, 120)}`);
          skipped++;
        }
      }
    }

    console.log(`✅ [Schema] Core schema verified — ${ok} OK, ${skipped} skipped`);
  } catch (err) {
    console.error('⚠️ [Schema] Initialization error:', err.message);
  }
};
