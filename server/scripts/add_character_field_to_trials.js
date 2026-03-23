#!/usr/bin/env node
import pg from 'pg';
import dotenv from 'dotenv';
import { v4 as uuidv4 } from 'uuid';

dotenv.config({ path: '../../.env' });

const { Client } = pg;
const DATABASE_URL = process.env.DATABASE_URL;

async function addCharacterField() {
  const client = new Client({
    connectionString: DATABASE_URL
  });

  try {
    await client.connect();
    console.log('Connected to database\n');

    const result = await client.query(`
      SELECT
        trial_session_id,
        title,
        game_id,
        custom_fields
      FROM TrialSession
      WHERE status IN ('open', 'scheduled')
    `);

    console.log(`Found ${result.rows.length} active trials\n`);

    let updatedCount = 0;

    for (const trial of result.rows) {
      const customFields = trial.custom_fields || [];

      // Check if main_characters already exists
      const hasMainCharacters = customFields.some(f => f.field_id === 'main_characters');

      if (!hasMainCharacters) {
        // Add the main_characters field
        const newField = {
          field_id: 'main_characters',
          label: 'Main Characters/Agents',
          type: 'multiselect_characters',
          required: true,
          options: []
        };

        const newFields = [...customFields, newField];

        await client.query(
          'UPDATE TrialSession SET custom_fields = $1 WHERE trial_session_id = $2',
          [JSON.stringify(newFields), trial.trial_session_id]
        );

        updatedCount++;
        console.log(`✓ Added character selector to "${trial.title}" (ID: ${trial.trial_session_id})`);
      } else {
        console.log(`  Trial "${trial.title}" already has main_characters field`);
      }
    }

    console.log(`\n✓ Updated ${updatedCount} trials\n`);

    // Verify
    const verifyResult = await client.query(`
      SELECT COUNT(*)
      FROM TrialSession
      WHERE custom_fields::text LIKE '%multiselect_characters%'
    `);

    console.log(`✓ Total trials with character selector: ${verifyResult.rows[0].count}\n`);

  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

addCharacterField();
