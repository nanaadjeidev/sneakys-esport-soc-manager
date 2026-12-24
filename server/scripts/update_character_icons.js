#!/usr/bin/env node
import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config({ path: '../../.env' });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Client } = pg;
const DATABASE_URL = process.env.DATABASE_URL;

async function updateIcons() {
  const client = new Client({
    connectionString: DATABASE_URL
  });

  try {
    await client.connect();
    console.log('Connected to database\n');

    // Add icon_main_url column if it doesn't exist
    await client.query(`
      ALTER TABLE GameCharacter
      ADD COLUMN IF NOT EXISTS icon_main_url VARCHAR(500);
    `);
    console.log('✓ Added icon_main_url column\n');

    // Load Splatoon 3 weapons data
    const splatoonDataPath = path.join(__dirname, '../../data/splatoon3_weapons.json');
    const splatoonData = JSON.parse(fs.readFileSync(splatoonDataPath, 'utf8'));

    console.log(`Updating ${splatoonData.weapons.length} Splatoon 3 weapons with main icons...\n`);

    let updatedCount = 0;
    for (const weapon of splatoonData.weapons) {
      if (weapon.icon_main) {
        const result = await client.query(
          `UPDATE GameCharacter
           SET icon_main_url = $1
           WHERE character_name = $2
           AND game_id = (SELECT game_id FROM Game WHERE game_name = 'Splatoon 3')`,
          [weapon.icon_main, weapon.name]
        );

        if (result.rowCount > 0) {
          updatedCount++;
        }
      }
    }

    console.log(`✓ Updated ${updatedCount} weapons with main icons\n`);

    // Verify
    const verifyResult = await client.query(`
      SELECT COUNT(*)
      FROM GameCharacter
      WHERE icon_main_url IS NOT NULL
    `);

    console.log(`✓ Total characters with main icons: ${verifyResult.rows[0].count}\n`);

  } catch (error) {
    console.error('Error updating icons:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

updateIcons();
