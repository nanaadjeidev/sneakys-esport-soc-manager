#!/usr/bin/env node
/**
 * Reset Trials Script
 *
 * Closes all existing trials, seeds fresh ones with similar settings,
 * then starts them with the original configuration.
 *
 * Usage: node server/scripts/resetTrials.js
 */

import pg from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: join(__dirname, '../../.env') });

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Trial configurations to recreate (matching original settings)
const TRIALS = [
  {
    gameId: 1, // Splatoon 3
    players: 41,
    lobbyCount: 2,
    maxRounds: null,
    matchMode: null,
    rankBias: 0,
    metricsConfig: [
      { id: 'sp_comms', name: 'Comms', roles: [], weight: 2 },
      { id: 'sp_game_sense', name: 'Game Sense', roles: [], weight: 4 },
      { id: 'sp_mechanics', name: 'Mechanical Skill', roles: [], weight: 3 },
      { id: 'sp_turf', name: 'Turf Control', roles: [], weight: 3 },
      { id: 'sp_special', name: 'Special Timing', roles: [], weight: 3 },
      { id: 'sp_objective', name: 'Objective Play', roles: [], weight: 5 },
      { id: 'sp_awareness', name: 'Team Awareness', roles: [], weight: 4 },
    ],
    metricWeight: 30,
  },
  {
    gameId: 2, // Overwatch 2
    players: 40,
    lobbyCount: 1,
    maxRounds: null,
    matchMode: null,
    rankBias: 70,
    metricsConfig: [],
    metricWeight: 0,
  },
  {
    gameId: 3, // Valorant
    players: 40,
    lobbyCount: 2,
    maxRounds: 8,
    matchMode: 'Competitive',
    rankBias: 40,
    metricsConfig: [],
    metricWeight: 0,
  },
  {
    gameId: 4, // League of Legends
    players: 40,
    lobbyCount: 2,
    maxRounds: 4,
    matchMode: null,
    rankBias: 0,
    metricsConfig: [],
    metricWeight: 0,
  },
  {
    gameId: 5, // Counter-Strike 2
    players: 40,
    lobbyCount: 2,
    maxRounds: null,
    matchMode: 'Competitive',
    rankBias: 0,
    metricsConfig: [
      { id: 'cs_comms', name: 'Comms', roles: [], weight: 3 },
      { id: 'cs_crosshair', name: 'Crosshair Placement', roles: [], weight: 4 },
      { id: 'cs_clutch', name: 'Clutch Composure', roles: [], weight: 3 },
      { id: 'cs_calling', name: 'Round Calling', roles: ['IGL'], weight: 4 },
      { id: 'cs_first_duel', name: 'First Duel Impact', roles: ['Entry', 'AWPer'], weight: 3 },
      { id: 'cs_util', name: 'Util Usage', roles: ['Support', 'IGL'], weight: 3 },
      { id: 'cs_flank', name: 'Flank Timing', roles: ['Lurker'], weight: 2 },
      { id: 'cs_economy', name: 'Economy Mgmt', roles: ['IGL'], weight: 3 },
    ],
    metricWeight: 25,
  },
  {
    gameId: 6, // Rainbow Six Siege
    players: 40,
    lobbyCount: 3,
    maxRounds: null,
    matchMode: null,
    rankBias: 0,
    metricsConfig: [],
    metricWeight: 0,
  },
  {
    gameId: 7, // Rocket League
    players: 40,
    lobbyCount: 3,
    maxRounds: null,
    matchMode: null,
    rankBias: 0,
    metricsConfig: [],
    metricWeight: 0,
  },
];

const UNI_ID = 1;
const DISCORD_ID = '339866237922181121'; // Looked up at runtime to get user_id

// --- Name generators (copied from seedTrial.js) ---
const firstNames = [
  'Alex', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Quinn', 'Avery',
  'Skyler', 'Phoenix', 'River', 'Sage', 'Blake', 'Cameron', 'Drew', 'Emery',
  'Finley', 'Hayden', 'Jamie', 'Kendall', 'Logan', 'Max', 'Nico', 'Parker',
  'Reese', 'Sam', 'Tatum', 'Val', 'Winter', 'Zion', 'Ash', 'Brooklyn',
  'Charlie', 'Dakota', 'Ellis', 'Flynn', 'Gray', 'Harper', 'Indigo', 'Jesse'
];
const lastNames = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis',
  'Rodriguez', 'Martinez', 'Anderson', 'Taylor', 'Thomas', 'Moore', 'Jackson',
  'Martin', 'Lee', 'Thompson', 'White', 'Harris', 'Clark', 'Lewis', 'Robinson',
  'Walker', 'Young', 'King', 'Wright', 'Scott', 'Green', 'Baker', 'Adams',
  'Nelson', 'Hill', 'Campbell', 'Mitchell', 'Roberts', 'Carter', 'Phillips', 'Evans'
];
const gameTags = [
  'Pro', 'xX', 'Xx', 'TTV', 'YT', 'GG', 'EZ', 'OP', 'MVP', 'ACE',
  'Ninja', 'Shadow', 'Dark', 'Light', 'Fire', 'Ice', 'Storm', 'Thunder',
  'Wolf', 'Dragon', 'Phoenix', 'Hawk', 'Bear', 'Lion', 'Tiger', 'Viper'
];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
function genName() {
  const s = randInt(1, 4);
  const f = pick(firstNames), l = pick(lastNames), t = pick(gameTags), n = randInt(1, 999);
  if (s === 1) return `${f}${l}${n}`;
  if (s === 2) return `${t}${f}${n}`;
  if (s === 3) return `${f}_${t}`;
  return `xX_${f}${t}_Xx`;
}

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 0. Look up user_id from Discord ID
    const userRes = await client.query(
      `SELECT user_id FROM "User" WHERE discord_id = $1`,
      [DISCORD_ID]
    );
    if (userRes.rows.length === 0) {
      throw new Error(`No user found with discord_id ${DISCORD_ID}`);
    }
    const USER_ID = userRes.rows[0].user_id;
    console.log(`Resolved discord_id ${DISCORD_ID} → user_id ${USER_ID}`);

    // 1. Close all existing trials for uni 1
    const existing = await client.query(
      `SELECT trial_session_id, game_id FROM TrialSession WHERE uni_id = $1 AND status != 'closed'`,
      [UNI_ID]
    );
    for (const row of existing.rows) {
      await client.query(
        `UPDATE TrialSession SET status = 'closed', closed_at = NOW() WHERE trial_session_id = $1`,
        [row.trial_session_id]
      );
      console.log(`Closed trial ${row.trial_session_id} (game_id=${row.game_id})`);
    }

    // 2. Create + seed + start each trial
    for (const cfg of TRIALS) {
      const gameRes = await client.query('SELECT * FROM Game WHERE game_id = $1', [cfg.gameId]);
      const game = gameRes.rows[0];
      if (!game) { console.log(`Game ${cfg.gameId} not found, skipping`); continue; }

      // Get template
      const tplRes = await client.query(
        `SELECT template_id, custom_fields, custom_role_config FROM TrialTemplate
         WHERE game_id = $1 AND is_active = true ORDER BY is_featured DESC, usage_count DESC LIMIT 1`,
        [cfg.gameId]
      );
      const tpl = tplRes.rows[0];
      const customFields = tpl?.custom_fields || [];
      const customRoleConfig = tpl?.custom_role_config || null;

      // Create trial
      const title = `${game.game_name} Test Trial - ${new Date().toLocaleDateString()}`;
      const trialRes = await client.query(
        `INSERT INTO TrialSession (uni_id, game_id, title, description, status, created_by, custom_fields, custom_role_config, auto_accept, template_id)
         VALUES ($1, $2, $3, $4, 'open', $5, $6, $7, false, $8) RETURNING trial_session_id`,
        [UNI_ID, cfg.gameId, title, `Test trial with ${cfg.players} players`, USER_ID,
         JSON.stringify(customFields), customRoleConfig ? JSON.stringify(customRoleConfig) : null, tpl?.template_id || null]
      );
      const trialId = trialRes.rows[0].trial_session_id;

      // Get ranks + characters
      const ranksRes = await client.query('SELECT rank_id, rank_name, rank_tier, rank_order FROM GameRank WHERE game_id = $1 ORDER BY rank_order', [cfg.gameId]);
      const ranks = ranksRes.rows;
      const charsRes = await client.query('SELECT character_id, character_name FROM GameCharacter WHERE game_id = $1 AND is_active = true ORDER BY display_order, character_name', [cfg.gameId]);
      const characters = charsRes.rows;

      // Seed players
      for (let i = 0; i < cfg.players; i++) {
        const name = genName();
        const email = `test_${cfg.gameId}_${i}_${Date.now()}@test.example.com`;
        const discord = `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}#${randInt(1000, 9999)}`;

        // Bell-curve rank
        let rank = null;
        if (ranks.length > 0) {
          const norm = () => { let u=0,v=0; while(!u) u=Math.random(); while(!v) v=Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };
          const idx = Math.min(Math.max(0, Math.floor(((norm()+3)/6) * ranks.length)), ranks.length - 1);
          rank = ranks[idx];
        }
        let peakRank = rank;
        if (ranks.length > 0 && rank && Math.random() > 0.3) {
          const ci = ranks.findIndex(r => r.rank_id === rank.rank_id);
          peakRank = ranks[Math.min(ci + randInt(1, 3), ranks.length - 1)];
        }

        let mainChars = null;
        if (characters.length > 0 && game.supports_characters !== false) {
          const shuffled = [...characters].sort(() => Math.random() - 0.5);
          const sel = shuffled.slice(0, Math.min(randInt(1, 5), characters.length));
          mainChars = { character_ids: sel.map(c => c.character_id), main_character_id: sel[0].character_id };
        }

        const customResponses = {};
        for (const f of customFields) {
          if (f.type === 'rank_selector') {
            customResponses[f.field_id] = f.field_id === 'peak_rank' ? (peakRank?.rank_id || rank?.rank_id || null) : (rank?.rank_id || null);
          } else if (f.type === 'role_selector' && customRoleConfig) {
            customResponses[f.field_id] = pick([...Object.keys(customRoleConfig), 'Flex']);
          } else if (f.type === 'select' && f.options?.length) {
            customResponses[f.field_id] = pick(f.options);
          } else if (f.type === 'textarea') {
            customResponses[f.field_id] = f.field_id.includes('experience') ? `${randInt(1,5)} years competitive` : `Available ${pick(['weekends','evenings','flexible'])}`;
          } else if (f.type === 'text' && f.isCore && f.field_id === 'in_game_name') {
            customResponses[f.field_id] = name;
          } else if (f.type === 'multiselect_characters' && mainChars) {
            customResponses[f.field_id] = mainChars;
          }
        }

        const statusRoll = Math.random();
        const status = statusRoll > 0.7 ? 'accepted' : statusRoll > 0.6 ? 'rejected' : 'pending';
        const norm2 = () => { let u=0,v=0; while(!u) u=Math.random(); while(!v) v=Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); };
        const rating = Math.round(Math.min(10, Math.max(1, 5.5 + norm2() * 1.8)) * 10) / 10;
        const fmtRank = (r) => r ? (r.rank_tier ? `${r.rank_name} ${r.rank_tier}` : r.rank_name) : null;

        await client.query(
          `INSERT INTO TrialSignup (trial_session_id, player_name, player_email, in_game_name, discord_username, preferred_contact, rank_id, current_rank, peak_rank, main_characters, custom_responses, status, rating, evaluator_notes)
           VALUES ($1,$2,$3,$4,$5,'discord',$6,$7,$8,$9,$10,$11,$12,$13)`,
          [trialId, name, email, name, discord, rank?.rank_id||null, fmtRank(rank), fmtRank(peakRank),
           mainChars ? JSON.stringify(mainChars) : null, JSON.stringify(customResponses), status, rating, null]
        );
      }

      console.log(`Created (open/signup): ${game.game_name} (ID: ${trialId}) - ${cfg.players} signups seeded`);
    }

    await client.query('COMMIT');
    console.log('\nAll trials reset successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

run();
