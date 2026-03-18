#!/usr/bin/env node
/**
 * Trial Seeding Script
 *
 * Creates a trial with test players for any game.
 *
 * Usage:
 *   node seedTrial.js --game "Valorant" --players 20
 *   node seedTrial.js --game "Overwatch 2" --players 50 --uni 1
 *   node seedTrial.js --game-id 3 --players 10
 *   node seedTrial.js --list-games
 *
 * Options:
 *   --game <name>          Game name (e.g., "Valorant", "Overwatch 2")
 *   --game-id <id>         Game ID (1-7)
 *   --players <n>          Number of test players to create (default: 20)
 *   --uni <id>             University ID (default: 1)
 *   --user <id>            Creator user ID (default: 1)
 *   --active               Start trial in 'in_progress' state (ready for operator view)
 *   --lobbies <n>          Lobby count when --active (default: 3)
 *   --rounds <n>           Max rounds when --active (default: 3)
 *   --lobby-mode           Enable lobby mode (one operator per lobby) when --active
 *   --metrics              Seed default rating metrics (Mechanics, Communication, Game Sense)
 *   --no-show-pct <n>      Mark n% of players as no-show (default: 0)
 *   --list-games           List all available games and exit
 *   --dry-run              Show what would be created without inserting
 *
 * Examples:
 *   # Create Valorant trial with 20 players, open for sign-ups
 *   node server/scripts/seedTrial.js --game "Valorant" --players 20
 *
 *   # Create Overwatch 2 trial, immediately in-progress with metrics, 10% no-shows
 *   node server/scripts/seedTrial.js --game "Overwatch 2" --players 30 --active --metrics --no-show-pct 10
 *
 *   # Create a lobby-mode trial with custom lobby/round counts
 *   node server/scripts/seedTrial.js --game "Valorant" --players 40 --active --lobbies 4 --rounds 4 --lobby-mode
 *
 *   # Preview without creating (dry run)
 *   node server/scripts/seedTrial.js --game "Valorant" --players 20 --dry-run
 */

import pg from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from project root
dotenv.config({ path: join(__dirname, '../../.env') });

const { Pool } = pg;

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

// Default metrics for testing the rating system
const DEFAULT_METRICS = [
  {
    metric_id: 'mechanics',
    name: 'Mechanics',
    description: 'Aim, movement, and core game mechanics',
    min: 1,
    max: 5,
  },
  {
    metric_id: 'communication',
    name: 'Communication',
    description: 'Callouts, shot-calling, and teamwork',
    min: 1,
    max: 5,
  },
  {
    metric_id: 'game_sense',
    name: 'Game Sense',
    description: 'Decision making, positioning, and game understanding',
    min: 1,
    max: 5,
  },
];

// Lobby names for --active mode
const LOBBY_NAMES = ['Lobby A', 'Lobby B', 'Lobby C', 'Lobby D', 'Lobby E', 'Lobby F'];

// Test player name generators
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

function randomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generatePlayerName() {
  const style = randomInt(1, 4);
  const first = randomElement(firstNames);
  const last = randomElement(lastNames);
  const tag = randomElement(gameTags);
  const num = randomInt(1, 999);

  switch (style) {
    case 1: return `${first}${last}${num}`;
    case 2: return `${tag}${first}${num}`;
    case 3: return `${first}_${tag}`;
    case 4: return `xX_${first}${tag}_Xx`;
    default: return `${first}${num}`;
  }
}

function generateEmail(index) {
  return `testplayer${index}_${Date.now()}@test.example.com`;
}

function generateDiscord(playerName) {
  return `${playerName.toLowerCase().replace(/[^a-z0-9]/g, '')}#${randomInt(1000, 9999)}`;
}

async function listGames() {
  const result = await pool.query(`
    SELECT g.game_id, g.game_name, g.supports_characters,
           COUNT(DISTINCT gc.character_id) as character_count,
           COUNT(DISTINCT gr.rank_id) as rank_count
    FROM Game g
    LEFT JOIN GameCharacter gc ON g.game_id = gc.game_id AND gc.is_active = true
    LEFT JOIN GameRank gr ON g.game_id = gr.game_id
    GROUP BY g.game_id, g.game_name, g.supports_characters
    ORDER BY g.game_id
  `);

  console.log('\nAvailable Games:\n');
  console.log('ID | Game Name          | Characters | Ranks');
  console.log('---|--------------------|-----------:|------:');
  for (const game of result.rows) {
    console.log(`${game.game_id.toString().padStart(2)} | ${game.game_name.padEnd(18)} | ${game.character_count.toString().padStart(10)} | ${game.rank_count.toString().padStart(5)}`);
  }
  console.log('');
}

async function getGameData(gameId) {
  const gameResult = await pool.query(
    'SELECT * FROM Game WHERE game_id = $1',
    [gameId]
  );
  if (gameResult.rows.length === 0) {
    throw new Error(`Game with ID ${gameId} not found`);
  }
  const game = gameResult.rows[0];

  const charactersResult = await pool.query(
    'SELECT character_id, character_name FROM GameCharacter WHERE game_id = $1 AND is_active = true ORDER BY display_order, character_name',
    [gameId]
  );

  const ranksResult = await pool.query(
    'SELECT rank_id, rank_name, rank_tier, rank_order FROM GameRank WHERE game_id = $1 ORDER BY rank_order',
    [gameId]
  );

  return {
    game,
    characters: charactersResult.rows,
    ranks: ranksResult.rows
  };
}

async function getTemplate(gameId) {
  const result = await pool.query(
    `SELECT template_id, template_name, custom_fields, custom_role_config, character_role_mappings
     FROM TrialTemplate
     WHERE game_id = $1 AND is_active = true
     ORDER BY is_featured DESC, usage_count DESC
     LIMIT 1`,
    [gameId]
  );
  return result.rows[0] || null;
}

async function createTrial(gameId, uniId, creatorUserId, playerCount, opts) {
  const {
    dryRun = false,
    active = false,
    lobbyCount = 3,
    maxRounds = 3,
    lobbyMode = false,
    useMetrics = false,
    noShowPct = 0,
  } = opts;

  const { game, characters, ranks } = await getGameData(gameId);
  const teamSize = game.team_size || 5;

  console.log(`\nCreating trial for: ${game.game_name}`);
  console.log(`  Team size: ${teamSize}`);
  console.log(`  Characters available: ${characters.length}`);
  console.log(`  Ranks available: ${ranks.length}`);
  console.log(`  Players to create: ${playerCount}`);
  if (active) {
    console.log(`  Mode: in_progress (active) — ${lobbyCount} ${lobbyMode ? 'lobby-mode' : 'standard'} lobbies, ${maxRounds} rounds max`);
  }
  if (useMetrics) console.log(`  Metrics: ${DEFAULT_METRICS.map(m => m.name).join(', ')}`);
  if (noShowPct > 0) console.log(`  No-show rate: ${noShowPct}%`);

  // Try to get a template for this game
  let template = null;
  let customFields;
  let customRoleConfig = null;
  let characterRoleMappings = null;

  template = await getTemplate(gameId);
  if (template) {
    console.log(`  Using template: ${template.template_name}`);
    customFields = template.custom_fields || [];
    customRoleConfig = template.custom_role_config;
    // Pass through character_role_mappings from template to session
    if (template.character_role_mappings && Object.keys(template.character_role_mappings).length > 0) {
      characterRoleMappings = template.character_role_mappings;
    }
  }

  // Fallback to default fields if no template
  if (!customFields || customFields.length === 0) {
    customFields = [
      {
        field_id: 'in_game_name',
        label: 'In-Game Name',
        type: 'text',
        required: true,
        isCore: true
      },
      {
        field_id: 'current_rank',
        label: 'Current Rank',
        type: 'rank_selector',
        required: true,
        isPrimaryRank: true,
        showOnCard: true,
        cardOrder: 1
      },
      {
        field_id: 'peak_rank',
        label: 'Peak Rank',
        type: 'rank_selector',
        required: false,
        showOnCard: true,
        cardOrder: 2
      }
    ];
    if (characters.length > 0) {
      customFields.push({
        field_id: 'main_characters',
        label: 'Main Characters',
        type: 'multiselect_characters',
        required: true,
        showOnCard: true,
        cardOrder: 3
      });
    }
    customFields.push(
      {
        field_id: 'availability',
        label: 'Weekly Availability (hours)',
        type: 'select',
        required: true,
        options: ['0-5', '5-10', '10-15', '15-20', '20+']
      },
      {
        field_id: 'experience',
        label: 'Previous Competitive Experience',
        type: 'textarea',
        required: false
      }
    );
  }

  if (dryRun) {
    console.log('\n[DRY RUN] Would create the following:\n');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const trialTitle = `${game.game_name} Test Trial - ${new Date().toLocaleDateString()}`;
    const trialDescription = `Automatically generated test trial with ${playerCount} players.`;

    if (dryRun) {
      console.log(`Trial: "${trialTitle}"`);
      console.log(`  Game: ${game.game_name} (ID: ${gameId})`);
      console.log(`  University ID: ${uniId}`);
      console.log(`  Creator User ID: ${creatorUserId}`);
      console.log(`  Custom fields: ${customFields.length}`);
      if (characterRoleMappings) console.log(`  Character role mappings: yes (from template)`);
    }

    let trialId;
    if (!dryRun) {
      // Close any existing open/in_progress trial for this game/uni
      const existingTrial = await client.query(
        `SELECT trial_session_id, status FROM TrialSession
         WHERE game_id = $1 AND uni_id = $2 AND status != 'closed'`,
        [gameId, uniId]
      );

      if (existingTrial.rows.length > 0) {
        await client.query(
          `UPDATE TrialSession SET status = 'closed', closed_at = NOW()
           WHERE trial_session_id = $1`,
          [existingTrial.rows[0].trial_session_id]
        );
        console.log(`  Closed existing trial ID: ${existingTrial.rows[0].trial_session_id} (was ${existingTrial.rows[0].status})`);
      }

      const trialResult = await client.query(
        `INSERT INTO TrialSession (
          uni_id, game_id, title, description, status, created_by, custom_fields,
          custom_role_config, auto_accept, template_id, character_role_mappings, lobby_mode
        ) VALUES ($1, $2, $3, $4, 'open', $5, $6, $7, false, $8, $9, $10)
        RETURNING trial_session_id`,
        [
          uniId, gameId, trialTitle, trialDescription, creatorUserId,
          JSON.stringify(customFields),
          customRoleConfig ? JSON.stringify(customRoleConfig) : null,
          template?.template_id || null,
          characterRoleMappings ? JSON.stringify(characterRoleMappings) : null,
          lobbyMode,
        ]
      );
      trialId = trialResult.rows[0].trial_session_id;
      console.log(`  Created trial ID: ${trialId}`);
    }

    // Create test players
    console.log(`\nCreating ${playerCount} test players...`);

    const players = [];
    for (let i = 0; i < playerCount; i++) {
      const playerName = generatePlayerName();
      const email = generateEmail(i);
      const discord = generateDiscord(playerName);

      // Bell-curve rank distribution
      let rank = null;
      if (ranks.length > 0) {
        const normalRandom = () => {
          let u = 0, v = 0;
          while (u === 0) u = Math.random();
          while (v === 0) v = Math.random();
          return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
        };
        const normalized = (normalRandom() + 3) / 6;
        const rankIndex = Math.min(Math.max(0, Math.floor(normalized * ranks.length)), ranks.length - 1);
        rank = ranks[rankIndex];
      }

      // Peak rank slightly higher than current
      let peakRank = rank;
      if (ranks.length > 0 && rank && Math.random() > 0.3) {
        const currentIndex = ranks.findIndex(r => r.rank_id === rank.rank_id);
        const peakIndex = Math.min(currentIndex + randomInt(1, 3), ranks.length - 1);
        peakRank = ranks[peakIndex];
      }

      // Random characters
      let mainCharacters = null;
      if (characters.length > 0 && game.supports_characters !== false) {
        const numChars = Math.min(randomInt(1, 5), characters.length);
        const shuffled = [...characters].sort(() => Math.random() - 0.5);
        const selectedChars = shuffled.slice(0, numChars);
        mainCharacters = {
          character_ids: selectedChars.map(c => c.character_id),
          main_character_id: selectedChars[0].character_id
        };
      }

      // Generate custom responses
      const customResponses = {};
      for (const field of customFields) {
        switch (field.type) {
          case 'rank_selector':
            if (field.field_id === 'current_rank') {
              customResponses[field.field_id] = rank?.rank_id || null;
            } else if (field.field_id === 'peak_rank') {
              customResponses[field.field_id] = peakRank?.rank_id || rank?.rank_id || null;
            } else {
              customResponses[field.field_id] = rank?.rank_id || null;
            }
            break;
          case 'role_selector':
            if (customRoleConfig && Object.keys(customRoleConfig).length > 0) {
              const roles = Object.keys(customRoleConfig);
              customResponses[field.field_id] = randomElement([...roles, 'Flex']);
            } else {
              customResponses[field.field_id] = 'Flex';
            }
            break;
          case 'select':
            if (field.options && field.options.length > 0) {
              customResponses[field.field_id] = randomElement(field.options);
            }
            break;
          case 'textarea':
            if (field.field_id.includes('experience')) {
              customResponses[field.field_id] = randomInt(0, 1) ? `${randomInt(1, 5)} years of competitive play` : '';
            } else if (field.field_id.includes('availability')) {
              customResponses[field.field_id] = `Available ${randomElement(['weekends', 'evenings', 'flexible', 'most days'])}`;
            } else {
              customResponses[field.field_id] = randomInt(0, 1) ? 'Looking forward to trying out!' : '';
            }
            break;
          case 'text':
            if (field.isCore && field.field_id === 'in_game_name') {
              customResponses[field.field_id] = playerName;
            } else if (!field.isCore) {
              customResponses[field.field_id] = `Sample response ${randomInt(1, 100)}`;
            }
            break;
          case 'multiselect_characters':
            if (mainCharacters) {
              customResponses[field.field_id] = mainCharacters;
            }
            break;
        }
      }

      // Status: mostly accepted when active (operators need players in the pool)
      let status;
      if (active) {
        const roll = Math.random();
        status = roll > 0.85 ? 'pending' : roll > 0.75 ? 'rejected' : 'accepted';
      } else {
        const roll = Math.random();
        status = roll > 0.7 ? 'accepted' : roll > 0.6 ? 'rejected' : 'pending';
      }

      // Bell-curve initial rating (1-10)
      const normalRating = () => {
        let u = 0, v = 0;
        while (u === 0) u = Math.random();
        while (v === 0) v = Math.random();
        return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
      };
      const rawRating = 5.5 + normalRating() * 1.8;
      const rating = Math.round(Math.min(10, Math.max(1, rawRating)) * 10) / 10;

      let evaluatorNotes = null;
      if (status !== 'pending' || Math.random() > 0.5) {
        const notes = [
          'Good mechanical skills', 'Strong game sense', 'Needs work on communication',
          'Great team player', 'Inconsistent performance', 'High potential',
          'Experienced player', 'New but eager to learn'
        ];
        evaluatorNotes = randomElement(notes);
      }

      // Determine no-show: applied only to accepted/pending players
      const isNoShow = noShowPct > 0 && status !== 'rejected' && (Math.random() * 100) < noShowPct;

      const formatRankName = (r) => {
        if (!r) return null;
        return r.rank_tier ? `${r.rank_name} ${r.rank_tier}` : r.rank_name;
      };

      const player = {
        playerName,
        email,
        discord,
        inGameName: playerName,
        rank,
        peakRank,
        currentRankText: formatRankName(rank),
        peakRankText: formatRankName(peakRank),
        mainCharacters,
        customResponses,
        status,
        rating,
        evaluatorNotes,
        isNoShow,
      };

      players.push(player);

      if (!dryRun) {
        await client.query(
          `INSERT INTO TrialSignup (
            trial_session_id, player_name, player_email, in_game_name,
            discord_username, preferred_contact, rank_id, current_rank, peak_rank,
            main_characters, custom_responses, status, rating, evaluator_notes, no_show
          ) VALUES ($1, $2, $3, $4, $5, 'discord', $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            trialId,
            player.playerName,
            player.email,
            player.inGameName,
            player.discord,
            player.rank?.rank_id || null,
            player.currentRankText,
            player.peakRankText,
            player.mainCharacters ? JSON.stringify(player.mainCharacters) : null,
            JSON.stringify(player.customResponses),
            player.status,
            player.rating,
            player.evaluatorNotes,
            player.isNoShow,
          ]
        );
      }

      if ((i + 1) % 10 === 0 || i === playerCount - 1) {
        process.stdout.write(`\r  Created ${i + 1}/${playerCount} players`);
      }
    }

    console.log('\n');

    if (dryRun) {
      console.log('Sample players:');
      for (const p of players.slice(0, 5)) {
        const rankDisplay = p.rank ? `${p.rank.rank_name}${p.rank.rank_tier ? ' ' + p.rank.rank_tier : ''}` : 'Unranked';
        const charsDisplay = p.mainCharacters ? `${p.mainCharacters.character_ids.length} chars` : 'N/A';
        const noShowFlag = p.isNoShow ? ' [NO-SHOW]' : '';
        console.log(`  - ${p.playerName} | ${rankDisplay} | ${charsDisplay} | ${p.status}${noShowFlag}`);
      }
      if (players.length > 5) {
        console.log(`  ... and ${players.length - 5} more`);
      }
    }

    // Activate the trial if --active
    if (!dryRun && active) {
      const lobbyState = {
        lobbies: [],
        currentRound: 1,
        matchHistory: [],
        roundNotes: {},
        metricsConfig: useMetrics ? DEFAULT_METRICS : [],
        metricWeight: useMetrics ? 30 : 0,
      };

      await client.query(
        `UPDATE TrialSession
         SET status = 'in_progress',
             started_at = CURRENT_TIMESTAMP,
             started_by = $2,
             lobby_count = $3,
             max_rounds = $4,
             match_mode = 'standard',
             rank_bias = 0,
             lobby_mode = $5,
             lobby_state = $6::jsonb
         WHERE trial_session_id = $1`,
        [
          trialId,
          creatorUserId,
          lobbyCount,
          maxRounds,
          lobbyMode,
          JSON.stringify(lobbyState),
        ]
      );

      await client.query(
        `INSERT INTO TrialLobbyState (
           trial_session_id, lobbies, current_round, editable_final_teams,
           metric_scores, metrics_config, metric_weight, round_notes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (trial_session_id) DO UPDATE SET
           lobbies = EXCLUDED.lobbies,
           current_round = EXCLUDED.current_round,
           editable_final_teams = EXCLUDED.editable_final_teams,
           metric_scores = EXCLUDED.metric_scores,
           metrics_config = EXCLUDED.metrics_config,
           metric_weight = EXCLUDED.metric_weight,
           round_notes = EXCLUDED.round_notes,
           updated_at = CURRENT_TIMESTAMP`,
        [
          trialId,
          JSON.stringify(lobbyState.lobbies),
          lobbyState.currentRound,
          JSON.stringify([]),
          JSON.stringify({}),
          JSON.stringify(lobbyState.metricsConfig),
          lobbyState.metricWeight,
          JSON.stringify(lobbyState.roundNotes),
        ]
      );

      console.log(`  Activated trial: ${lobbyCount} lobbies, ${maxRounds} max rounds${lobbyMode ? ', lobby mode' : ''}`);
      if (useMetrics) {
        console.log(`  Metrics configured: ${DEFAULT_METRICS.map(m => m.name).join(', ')}`);
      }
    }

    await client.query('COMMIT');

    // Summary
    const statusCounts = players.reduce((acc, p) => {
      acc[p.status] = (acc[p.status] || 0) + 1;
      return acc;
    }, {});
    const noShowCount = players.filter(p => p.isNoShow).length;

    console.log('Summary:');
    console.log(`  Total players: ${players.length}`);
    console.log(`  Status: ${Object.entries(statusCounts).map(([k, v]) => `${k}: ${v}`).join(', ')}`);
    if (noShowCount > 0) console.log(`  No-shows: ${noShowCount}`);
    if (characters.length > 0) {
      console.log(`  With characters: ${players.filter(p => p.mainCharacters).length}`);
    }

    if (!dryRun) {
      console.log(`\nTrial created! ID: ${trialId}`);
      if (active) {
        console.log(`Status: in_progress — navigate to the operator view to start testing`);
        console.log(`\nNext step: click "Recommend Lobbies" in the operator view to distribute players`);
        if (useMetrics) {
          console.log(`Rate modal: after setting a match winner, use the Rate button to test ratings`);
        }
      } else {
        console.log(`Status: open — go to the pre-trial page to accept signups and start the trial`);
      }
    }

    return trialId;

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  const args = process.argv.slice(2);

  let gameId = null;
  let gameName = null;
  let playerCount = 20;
  let uniId = 1;
  let userId = 1;
  let dryRun = false;
  let showList = false;
  let active = false;
  let lobbyCount = 3;
  let maxRounds = 3;
  let lobbyMode = false;
  let useMetrics = false;
  let noShowPct = 0;

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--game':
        gameName = args[++i];
        break;
      case '--game-id':
        gameId = parseInt(args[++i]);
        break;
      case '--players':
        playerCount = parseInt(args[++i]);
        break;
      case '--uni':
        uniId = parseInt(args[++i]);
        break;
      case '--user':
        userId = args[++i];
        break;
      case '--active':
        active = true;
        break;
      case '--lobbies':
        lobbyCount = parseInt(args[++i]);
        break;
      case '--rounds':
        maxRounds = parseInt(args[++i]);
        break;
      case '--lobby-mode':
        lobbyMode = true;
        break;
      case '--metrics':
        useMetrics = true;
        break;
      case '--no-show-pct':
        noShowPct = parseFloat(args[++i]);
        break;
      case '--dry-run':
        dryRun = true;
        break;
      case '--list-games':
        showList = true;
        break;
      case '--help':
      case '-h':
        console.log(`
Trial Seeding Script

Usage:
  node seedTrial.js --game "Valorant" --players 20
  node seedTrial.js --game "Overwatch 2" --players 30 --active --metrics --no-show-pct 10
  node seedTrial.js --game-id 3 --players 10
  node seedTrial.js --list-games

Options:
  --game <name>          Game name (e.g., "Valorant", "Overwatch 2")
  --game-id <id>         Game ID
  --players <n>          Number of test players (default: 20)
  --uni <id>             University ID (default: 1)
  --user <id>            Creator user ID (default: 1)
  --active               Start trial in 'in_progress' state (ready for operator view)
  --lobbies <n>          Lobby count when --active (default: 3)
  --rounds <n>           Max rounds when --active (default: 3)
  --lobby-mode           Enable lobby mode when --active
  --metrics              Seed default rating metrics (Mechanics, Communication, Game Sense)
  --no-show-pct <n>      Mark n% of players as no-show (default: 0)
  --dry-run              Show what would be created without inserting
  --list-games           List all available games and exit
  --help, -h             Show this help message
        `);
        process.exit(0);
    }
  }

  try {
    if (showList) {
      await listGames();
      process.exit(0);
    }

    // Resolve game ID from name if needed
    if (!gameId && gameName) {
      const result = await pool.query(
        'SELECT game_id FROM Game WHERE LOWER(game_name) = LOWER($1)',
        [gameName]
      );
      if (result.rows.length === 0) {
        console.error(`Game "${gameName}" not found. Use --list-games to see available games.`);
        process.exit(1);
      }
      gameId = result.rows[0].game_id;
    }

    if (!gameId) {
      console.error('Please specify a game with --game <name> or --game-id <id>');
      console.error('Use --list-games to see available games.');
      process.exit(1);
    }

    if (playerCount < 1 || playerCount > 1000) {
      console.error('Player count must be between 1 and 1000');
      process.exit(1);
    }

    if (lobbyCount < 1 || lobbyCount > 10) {
      console.error('Lobby count must be between 1 and 10');
      process.exit(1);
    }

    if (noShowPct < 0 || noShowPct > 100) {
      console.error('--no-show-pct must be between 0 and 100');
      process.exit(1);
    }

    await createTrial(gameId, uniId, userId, playerCount, {
      dryRun,
      active,
      lobbyCount,
      maxRounds,
      lobbyMode,
      useMetrics,
      noShowPct,
    });

  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
