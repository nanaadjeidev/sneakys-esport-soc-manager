import fs from 'fs';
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
  } finally {
    client.release();
  }

  return async () => {
    await pool.end();
  };
}
