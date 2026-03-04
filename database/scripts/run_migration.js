#!/usr/bin/env node
import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Client } = pg;

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://esports_admin:dev_password_123@localhost:5432/esports_manager';

async function runMigration() {
  const client = new Client({
    connectionString: DATABASE_URL
  });

  try {
    await client.connect();
    console.log('Connected to database');

    // Check if GameCharacter table exists
    const tableCheck = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'gamecharacter'
      );
    `);

    if (tableCheck.rows[0].exists) {
      console.log('GameCharacter table already exists');

      // Count characters
      const countResult = await client.query('SELECT COUNT(*) FROM GameCharacter');
      console.log(`Found ${countResult.rows[0].count} characters in database`);
    } else {
      console.log('GameCharacter table does not exist, running migration...');

      // Read and run migration
      const migrationPath = path.join(__dirname, '../migrations/018_add_game_characters.sql');
      const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

      await client.query(migrationSQL);
      console.log('Migration completed successfully!');

      // Count characters
      const countResult = await client.query('SELECT COUNT(*) FROM GameCharacter');
      console.log(`Inserted ${countResult.rows[0].count} characters`);
    }

  } catch (error) {
    console.error('Migration error:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

runMigration();
