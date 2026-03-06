import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../../database/migrations');

/**
 * Runs all pending numbered migrations (0*.sql) in order.
 * Tracks applied migrations in the schema_migrations table so each file
 * is only ever executed once, even across restarts.
 *
 * Set SKIP_MIGRATIONS=true to bypass migration execution entirely (emergency use only).
 */
export async function runMigrations(pool) {
  if (process.env.SKIP_MIGRATIONS === 'true') {
    logger.warn('migrations.skipped', { event: 'migrations.skipped', reason: 'SKIP_MIGRATIONS=true' });
    return;
  }
  // Create the tracking table if it doesn't exist
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // Find all numbered migration files, sorted ascending
  const files = fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => /^\d+.*\.sql$/.test(f))
    .sort();

  // Find which have already been applied
  const applied = await pool.query('SELECT filename FROM schema_migrations');
  const appliedSet = new Set(applied.rows.map(r => r.filename));

  const pending = files.filter(f => !appliedSet.has(f));

  if (pending.length === 0) {
    logger.info('migrations.up_to_date', { event: 'migrations.up_to_date', count: files.length });
    return;
  }

  logger.info('migrations.starting', { event: 'migrations.starting', pending: pending.length });

  for (const filename of pending) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf-8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1)',
        [filename]
      );
      await client.query('COMMIT');
      logger.info('migrations.applied', { event: 'migrations.applied', filename });
    } catch (err) {
      await client.query('ROLLBACK');
      logger.error('migrations.failed', { event: 'migrations.failed', filename, error: err.message });
      throw new Error(`Migration failed: ${filename}\n${err.message}`);
    } finally {
      client.release();
    }
  }

  logger.info('migrations.complete', { event: 'migrations.complete', applied: pending.length });
}
