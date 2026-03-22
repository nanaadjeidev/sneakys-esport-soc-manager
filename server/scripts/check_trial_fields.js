#!/usr/bin/env node
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config({ path: '../../.env' });

const { Client } = pg;
const DATABASE_URL = process.env.DATABASE_URL;

async function checkTrials() {
  const client = new Client({
    connectionString: DATABASE_URL
  });

  try {
    await client.connect();

    const result = await client.query(`
      SELECT
        trial_session_id,
        title,
        game_id,
        status,
        custom_fields
      FROM TrialSession
      ORDER BY created_at DESC
      LIMIT 5
    `);

    console.log('\n=== Recent Trials ===\n');

    for (const trial of result.rows) {
      console.log(`Trial ID: ${trial.trial_session_id}`);
      console.log(`Title: ${trial.title}`);
      console.log(`Status: ${trial.status}`);
      console.log(`Game ID: ${trial.game_id}`);
      console.log('Custom Fields:');

      if (trial.custom_fields && Array.isArray(trial.custom_fields)) {
        trial.custom_fields.forEach(field => {
          console.log(`  - ${field.field_id}: ${field.label} (type: ${field.type}, required: ${field.required})`);
        });
      } else {
        console.log('  (none)');
      }
      console.log('\n---\n');
    }

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await client.end();
  }
}

checkTrials();
