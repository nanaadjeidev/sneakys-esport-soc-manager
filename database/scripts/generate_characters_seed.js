/**
 * Generate SQL seed data from JSON character/weapon files
 * Run with: node database/scripts/generate_characters_seed.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, '../../data');

// Map of game names to their data files and character types
const gameData = {
  'Valorant': {
    file: 'valorant_agents.json',
    key: 'agents',
    type: 'Agent'
  },
  'Splatoon 3': {
    file: 'splatoon3_weapons.json',
    key: 'weapons',
    type: 'Weapon'
  },
  'Overwatch 2': {
    file: 'overwatch_heroes.json',
    key: 'heroes',
    type: 'Hero'
  },
  'League of Legends': {
    file: 'league_champions.json',
    key: 'champions',
    type: 'Champion'
  },
  'Rainbow Six Siege': {
    file: 'siege_operators.json',
    key: 'operators',
    type: 'Operator'
  }
};

function generateInsertStatements() {
  let sql = '';
  let displayOrder = 1;

  for (const [gameName, config] of Object.entries(gameData)) {
    const filePath = path.join(dataDir, config.file);

    if (!fs.existsSync(filePath)) {
      console.warn(`Warning: ${filePath} not found, skipping ${gameName}`);
      continue;
    }

    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const items = data[config.key] || [];

    if (items.length === 0) {
      console.warn(`Warning: No ${config.key} found in ${config.file}`);
      continue;
    }

    sql += `\n-- ============================================================================\n`;
    sql += `-- Seed Data: ${gameName} (${items.length} items)\n`;
    sql += `-- ============================================================================\n\n`;
    sql += `INSERT INTO GameCharacter (game_id, character_name, character_type, icon_url, icon_main_url, display_order) VALUES\n`;

    const values = items.map((item, index) => {
      const name = item.name.replace(/'/g, "''"); // Escape single quotes
      const icon = item.icon || '';
      const iconMain = item.icon_main || '';
      return `((SELECT game_id FROM Game WHERE game_name = '${gameName}'), '${name}', '${config.type}', '${icon}', ${iconMain ? `'${iconMain}'` : 'NULL'}, ${displayOrder + index})`;
    });

    sql += values.join(',\n') + ';\n';
    displayOrder += items.length;
  }

  return sql;
}

// Generate the SQL
const sqlStatements = generateInsertStatements();

// Write to output file
const outputPath = path.join(__dirname, '../migrations/seed_game_characters.sql');
fs.writeFileSync(outputPath, sqlStatements);

console.log(`Generated SQL seed data written to: ${outputPath}`);
console.log(`Total SQL length: ${sqlStatements.length} characters`);
