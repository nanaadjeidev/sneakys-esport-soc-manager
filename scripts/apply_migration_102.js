import pg from 'pg';
import fs from 'fs';
const { Client } = pg;

async function runMigration(dbUrl, label) {
  const client = new Client({ connectionString: dbUrl });
  try {
    await client.connect();
    const ddl = fs.readFileSync('database/migrations/102_backup_file.sql', 'utf8');
    await client.query(ddl);
    console.log(`Migration 102 applied to ${label}`);
  } catch (err) {
    console.error(`Failed to apply migration to ${label}:`, err.message);
  } finally {
    await client.end();
  }
}

const devUrl = 'postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager';
const testUrl = 'postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager_test';

await runMigration(devUrl, 'dev DB');
await runMigration(testUrl, 'test DB');
