#!/usr/bin/env node
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config({ path: '../../.env' });

const { Client } = pg;
const DATABASE_URL = process.env.DATABASE_URL;

// Map of game names to character field labels
const gameLabelMap = {
  'Valorant': 'Agents',
  'Overwatch 2': 'Heroes',
  'Rainbow Six Siege': 'Operators',
  'League of Legends': 'Champions',
  'Splatoon 3': 'Weapons',
  'Counter-Strike 2': 'Weapons',
  'Rocket League': 'Cars'
};

async function updateTrialLabels() {
  const client = new Client({
    connectionString: DATABASE_URL
  });

  try {
    await client.connect();
    console.log('Connected to database\n');

    // Get all trials with their game information
    const trialsResult = await client.query(`
      SELECT ts.trial_session_id, ts.custom_fields, g.game_name
      FROM TrialSession ts
      JOIN Game g ON ts.game_id = g.game_id
      WHERE ts.custom_fields IS NOT NULL
    `);

    console.log(`Found ${trialsResult.rows.length} trials to check\n`);

    let updatedCount = 0;

    for (const trial of trialsResult.rows) {
      let customFields = trial.custom_fields;
      let updated = false;

      // Find and update the main_characters field label
      if (Array.isArray(customFields)) {
        customFields = customFields.map(field => {
          if (field.field_id === 'main_characters') {
            const newLabel = gameLabelMap[trial.game_name] || 'Characters';
            if (field.label !== newLabel) {
              console.log(`Updating trial ${trial.trial_session_id} (${trial.game_name}): "${field.label}" → "${newLabel}"`);
              updated = true;
              return { ...field, label: newLabel };
            }
          }
          return field;
        });
      }

      // Update the trial if label was changed
      if (updated) {
        await client.query(
          'UPDATE TrialSession SET custom_fields = $1 WHERE trial_session_id = $2',
          [JSON.stringify(customFields), trial.trial_session_id]
        );
        updatedCount++;
      }
    }

    console.log(`\n✅ Updated ${updatedCount} trials with correct character labels`);

  } catch (error) {
    console.error('❌ Error updating trial labels:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

updateTrialLabels();
