import fs, { readdirSync } from 'fs';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadSqlFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const withoutMeta = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('\\'))
    .join('\n');
  return withoutMeta
    .replace(/CREATE EXTENSION[^;]*;/gi, '')
    .replace(/COMMENT ON EXTENSION[^;]*;/gi, '');
}

export async function initTestDb() {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('TEST_DATABASE_URL is required to run tests');
  }

  const { Pool } = pg;
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();

  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE;');
    await client.query('CREATE SCHEMA public;');

    const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
    const seedPath = path.resolve(__dirname, '../../../database/seed.sql');

    const schemaSql = loadSqlFile(schemaPath);
    const seedSql = loadSqlFile(seedPath);

    await client.query(schemaSql);
    await client.query('SET search_path TO public;');
    await client.query(seedSql);

    // Apply all numbered migrations in sorted order so the test schema stays
    // current with the live codebase. Early migrations predate the IF NOT EXISTS
    // convention; if one fails because schema.sql already has that object, skip it.
    // Any other error (e.g. bad SQL, FK violation) is re-thrown.
    const SCHEMA_ALREADY_EXISTS_CODES = new Set([
      '42701', // duplicate_column
      '42P07', // duplicate_table / duplicate_relation
      '42710', // duplicate_object  (index, constraint)
      '42P10', // invalid_column_reference (ON CONFLICT target has no unique constraint)
      '23505', // unique_violation  (data already seeded)
    ]);

    const migrationsDir = path.resolve(__dirname, '../../../database/migrations');
    const migrationFiles = readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql') && /^\d+/.test(f))
      .sort()
      .map(f => path.join(migrationsDir, f));

    for (const mFile of migrationFiles) {
      const sql = loadSqlFile(mFile);
      try {
        await client.query(sql);
      } catch (err) {
        if (SCHEMA_ALREADY_EXISTS_CODES.has(err.code)) {
          // Object already present from schema.sql — safe to skip
          continue;
        }
        throw err;
      }
    }
  } finally {
    client.release();
  }

  return async () => {
    await pool.end();
  };
}
