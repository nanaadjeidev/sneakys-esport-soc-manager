#!/usr/bin/env node
import pg from 'pg';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config({ path: '../../.env' });

const { Client } = pg;
const DATABASE_URL = process.env.DATABASE_URL;

async function updateTrials() {
  const client = new Client({
    connectionString: DATABASE_URL
  });

  try {
    await client.connect();
    console.log('Connected to database\n');

    // First, check how many trials have the main_characters field
    const checkResult = await client.query(`
      SELECT
        trial_session_id,
        title,
        game_id,
        custom_fields
      FROM TrialSession
      WHERE custom_fields IS NOT NULL
    `);

    console.log(`Found ${checkResult.rows.length} trials with custom fields\n`);

    let updatedCount = 0;

    for (const trial of checkResult.rows) {
      const customFields = trial.custom_fields;
      let hasMainCharacters = false;
      let updated = false;

      const newFields = customFields.map(field => {
        if (field.field_id === 'main_characters' && field.type === 'text') {
          hasMainCharacters = true;
          updated = true;
          return {
            ...field,
            type: 'multiselect_characters',
            required: true
          };
        }
        return field;
      });

      if (updated) {
        await client.query(
          'UPDATE TrialSession SET custom_fields = $1 WHERE trial_session_id = $2',
          [JSON.stringify(newFields), trial.trial_session_id]
        );
        updatedCount++;
        console.log(`✓ Updated trial "${trial.title}" (ID: ${trial.trial_session_id})`);
      }
    }

    console.log(`\n✓ Updated ${updatedCount} trials to use character selector`);

    // Verify
    const verifyResult = await client.query(`
      SELECT COUNT(*)
      FROM TrialSession
      WHERE custom_fields::text LIKE '%multiselect_characters%'
    `);

    console.log(`✓ Total trials with character selector: ${verifyResult.rows[0].count}\n`);

  } catch (error) {
    console.error('Error updating trials:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

updateTrials();
