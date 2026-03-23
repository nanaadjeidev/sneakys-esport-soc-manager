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

const dataDir = path.join(__dirname, '../../data');

// Map of game names to their data files
const gameData = {
  'Valorant': { file: 'valorant_agents.json', key: 'agents' },
  'Splatoon 3': { file: 'splatoon3_weapons.json', key: 'weapons' },
  'Overwatch 2': { file: 'overwatch_heroes.json', key: 'heroes' },
  'League of Legends': { file: 'league_champions.json', key: 'champions' },
  'Rainbow Six Siege': { file: 'siege_operators.json', key: 'operators' }
};

async function updateIcons() {
  const client = new Client({
    connectionString: DATABASE_URL
  });

  try {
    await client.connect();
    console.log('Connected to database\n');

    let totalUpdated = 0;

    for (const [gameName, config] of Object.entries(gameData)) {
      const filePath = path.join(dataDir, config.file);

      if (!fs.existsSync(filePath)) {
        console.log(`⚠ ${gameName}: Data file not found, skipping`);
        continue;
      }

      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const items = data[config.key] || [];

      console.log(`\n📦 ${gameName}: Updating ${items.length} characters...`);

      let updated = 0;
      for (const item of items) {
        if (item.icon) {
          const result = await client.query(
            `UPDATE GameCharacter
             SET icon_url = $1, icon_main_url = $2
             WHERE character_name = $3
             AND game_id = (SELECT game_id FROM Game WHERE game_name = $4)`,
            [item.icon, item.icon_main || null, item.name, gameName]
          );

          if (result.rowCount > 0) {
            updated++;
          }
        }
      }

      console.log(`   ✓ Updated ${updated}/${items.length} characters`);
      totalUpdated += updated;
    }

    console.log(`\n✅ Total characters updated: ${totalUpdated}\n`);

    // Verify counts per game
    console.log('📊 Characters with icons per game:');
    const verifyResult = await client.query(`
      SELECT g.game_name, COUNT(*) as count
      FROM GameCharacter gc
      JOIN Game g ON gc.game_id = g.game_id
      WHERE gc.icon_url IS NOT NULL
      GROUP BY g.game_name
      ORDER BY g.game_name
    `);

    verifyResult.rows.forEach(row => {
      console.log(`   ${row.game_name}: ${row.count} characters`);
    });

  } catch (error) {
    console.error('❌ Error updating icons:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

updateIcons();
