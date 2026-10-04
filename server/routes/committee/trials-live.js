/**
 * Committee Trials Live Management Routes
 *
 * Lobby state, observer tokens, TrueSkill updates, match history
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { transformSignupsToPlayers, buildGameConfig, processRoundRatings } from '../../utils/trialHelpers.js';
import { generateRecommendations, generateFinalTeams } from '../../utils/trialRating.js';

const router = express.Router({ mergeParams: true });

// Precision-weighted average of TrueSkill role ratings — mirrors transformSignupsToPlayers logic
function computeDemoTrialRating(roleRatings) {
  if (!roleRatings || Object.keys(roleRatings).length === 0) return null;
  let sumWeightedMu = 0, sumPrecision = 0;
  for (const { mu, sigma } of Object.values(roleRatings)) {
    const precision = 1 / (sigma * sigma);
    sumWeightedMu += mu * precision;
    sumPrecision += precision;
  }
  return sumPrecision > 0 ? Math.max(0, Math.min(100, Math.round(sumWeightedMu / sumPrecision * 10) / 10)) : null;
}

// Derive a plausible starting trialRating from rank_order for demo players that have
// not yet played any matches (rank_order runs 1=Bronze 3 → 16=Master).
function demoRatingFromRank(rankOrder) {
  if (rankOrder == null) return 50;
  // Map 1–16 onto roughly 25–75, with slight jitter to avoid identical values
  const base = 25 + (rankOrder / 16) * 50;
  return Math.round(base * 10) / 10;
}

// --- Schemas ---
const UniTrialParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  trial_session_id: z.coerce.number().int().positive(),
});

const ObserverTokenBody = z.object({
  label: z.string().max(100).optional().nullable(),
  expires_in_hours: z.coerce.number().positive().optional().nullable(),
});

const LobbyStateBody = z.object({
  lobbies: z.array(z.any()),
  currentRound: z.coerce.number().int().positive().optional(),
  editableFinalTeams: z.array(z.any()).optional(),
  metricScores: z.record(z.string(), z.any()).optional(),
  metricsConfig: z.array(z.any()).optional(),
  metricWeight: z.coerce.number().int().optional(),
  roundNotes: z.record(z.string(), z.any()).optional(),
  moveOrganisers: z.boolean().optional(),
});

/**
 * GET /:uni_id/trials/session/:trial_session_id/active
 * Load all data the TrialsPage (live trial organiser) needs on mount.
 *
 * Merges:
 *   - TrialSession metadata (game, settings, started_by, etc.)
 *   - TrialLobbyState table (current lobby positions, round, metrics)
 *   - TrialSession.lobby_state JSONB (legacy: rich match history, finalTeams, teamsSaved)
 *   - Accepted signups transformed to Player format
 *   - Game config (roles, team size)
 *   - Game characters
 */
router.get('/session/:trial_session_id/active', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialRes = await req.db.query(
      `SELECT ts.*, g.game_name, g.team_size, g.role_config, g.supports_characters,
              u_starter.username AS started_by_name,
              ts.is_demo, ts.demo_players
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       LEFT JOIN "User" u_starter ON ts.started_by = u_starter.user_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );
    if (trialRes.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const trial = trialRes.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    // Players and game config
    let availablePlayers;
    if (trial.is_demo) {
      const demoPlayers = Array.isArray(trial.demo_players) ? trial.demo_players : [];
      availablePlayers = demoPlayers.map(p => {
        // Use persisted role_ratings if this player has played rounds; otherwise
        // derive a starting rating from rank_order so cards show something useful.
        const trialRating = p.role_ratings
          ? computeDemoTrialRating(p.role_ratings)
          : demoRatingFromRank(p.rank_order);
        return {
          id: p.id,
          name: p.name,
          rank: p.rank,
          roles: p.roles || [],
          availability: 'Demo player',
          roleComfort: {},
          trialRating,
          roleRatings: p.role_ratings || null,
          mains: [],
          gameRank: null,
          rankOrder: p.rank_order || null,
          discordId: null,
          initialRating: trialRating,
          notPresent: false,
        };
      });
    } else {
      availablePlayers = await transformSignupsToPlayers(req.db, parseInt(trial_session_id), trial);
    }
    const gameConfig = buildGameConfig(trial);

    // Game characters with role data, shaped for LiveRatingPanel
    const charsRes = await req.db.query(
      `SELECT gc.character_id AS id,
              gc.character_name AS name,
              gc.icon_url AS icon,
              gc.icon_main_url AS icon_main,
              gc.character_type AS type,
              COALESCE(
                ARRAY_AGG(gcr.role_name ORDER BY gcr.is_primary DESC) FILTER (WHERE gcr.role_name IS NOT NULL),
                '{}'::TEXT[]
              ) AS roles,
              MAX(CASE WHEN gcr.is_primary THEN gcr.role_name END) AS "primaryRole"
       FROM GameCharacter gc
       LEFT JOIN GameCharacterRole gcr ON gc.character_id = gcr.character_id
       WHERE gc.game_id = $1 AND gc.is_active = TRUE
       GROUP BY gc.character_id, gc.character_name, gc.icon_url, gc.icon_main_url, gc.character_type
       ORDER BY gc.display_order ASC NULLS LAST, gc.character_name ASC`,
      [trial.game_id]
    );

    // Enrich characters with roles from the template's character_role_mappings.
    // The canonical GameCharacterRole data may not reflect how the committee has
    // categorised weapons/heroes for this specific trial (e.g. a weapon listed as
    // both "Support" and "Slayer").  We merge those extra roles in so that the
    // LiveRatingPanel shows metrics for ALL applicable classes.
    if (trial.template_id) {
      const crmRes = await req.db.query(
        'SELECT character_role_mappings FROM TrialTemplate WHERE template_id = $1',
        [trial.template_id]
      );
      const crm = crmRes.rows[0]?.character_role_mappings;
      if (crm && typeof crm === 'object') {
        // Build reverse map: charId (number) → Set of roles
        const charRoleMap = new Map();
        for (const [roleName, charIds] of Object.entries(crm)) {
          if (!Array.isArray(charIds)) continue;
          for (const cid of charIds) {
            const key = Number(cid);
            if (!charRoleMap.has(key)) charRoleMap.set(key, new Set());
            charRoleMap.get(key).add(roleName);
          }
        }
        // Merge into charsRes rows, deduplicating case-insensitively
        for (const char of charsRes.rows) {
          const extra = charRoleMap.get(char.id);
          if (!extra) continue;
          const existing = new Set((char.roles || []).map(r => r.toLowerCase()));
          for (const r of extra) {
            if (!existing.has(r.toLowerCase())) {
              char.roles = [...(char.roles || []), r];
            }
          }
        }
      }
    }

    // Current lobby positions from TrialLobbyState table
    const lsRes = await req.db.query(
      'SELECT * FROM TrialLobbyState WHERE trial_session_id = $1 ORDER BY created_at DESC LIMIT 1',
      [trial_session_id]
    );
    const lsRow = lsRes.rows[0] || null;

    // Rich match history + finalTeams + teamsSaved stored in TrialSession.lobby_state JSONB
    const legacyState = trial.lobby_state || null;

    let lobbyState = null;
    if (lsRow) {
      lobbyState = {
        lobbies: lsRow.lobbies || [],
        currentRound: lsRow.current_round || 1,
        editableFinalTeams: lsRow.editable_final_teams || [],
        metricScores: lsRow.metric_scores || {},
        metricsConfig: lsRow.metrics_config || [],
        metricWeight: lsRow.metric_weight ?? 50,
        roundNotes: lsRow.round_notes || {},
        matchHistory: legacyState?.matchHistory || [],
        teamsSaved: legacyState?.teamsSaved || false,
        moveOrganisers: legacyState?.moveOrganisers ?? false,
      };
    } else if (legacyState) {
      lobbyState = legacyState;
    }

    const discordConfig = trial.discord_category_id ? {
      categoryId: trial.discord_category_id,
      stagingVoiceId: trial.discord_staging_voice_id || null,
      announcementsChannelId: trial.discord_announcements_channel_id || null,
    } : null;

    logger.info('committee.trial.active_session_loaded', ctx(req, {
      event: 'committee.trial.active_session_loaded',
      uniId: uni_id,
      trialId: trial_session_id,
    }));

    res.json({
      trial: {
        game: trial.game_name,
        game_id: trial.game_id,
        started_by: trial.started_by,
        started_by_name: trial.started_by_name,
        maxRounds: trial.max_rounds,
        matchMode: trial.match_mode,
        rankBias: trial.rank_bias ?? 0,
        lobbyMode: trial.lobby_mode ?? false,
        is_demo: trial.is_demo === true,
      },
      gameConfig,
      lobbyCount: trial.lobby_count || 1,
      availablePlayers,
      discordConfig,
      gameCharacters: charsRes.rows,
      lobbyState,
      finalTeams: legacyState?.finalTeams || null,
    });
  } catch (error) {
    logger.error('committee.trial.active_session_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to load trial data' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/observer-token
 * Create a new observer token for external viewing
 */
router.post('/:trial_session_id/observer-token', validate(UniTrialParams, 'params'), validate(ObserverTokenBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { label, expires_in_hours = 24 } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialCheck = await req.db.query('SELECT game_id FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialCheck.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const expiresAt = new Date(Date.now() + (expires_in_hours || 24) * 3600 * 1000);

    const result = await req.db.query(
      `INSERT INTO trial_observer_token (session_id, expires_at, created_by, label)
       VALUES ($1, $2, $3, $4) RETURNING token_id as token, expires_at`,
      [trial_session_id, expiresAt, req.session.userId, label || null]
    );

    res.status(201).json({ token: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create observer token' });
  }
});

/**
 * GET /:uni_id/trials/:trial_session_id/lobby-state
 */
router.get('/:trial_session_id/lobby-state', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialRes = await req.db.query(
      `SELECT ts.*, g.game_name, g.team_size, g.role_config
       FROM TrialSession ts JOIN Game g ON ts.game_id = g.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`, [trial_session_id, uni_id]
    );
    if (trialRes.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const trial = trialRes.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) return res.status(403).json({ error: 'Permission denied' });

    const stateRes = await req.db.query(
      'SELECT * FROM TrialLobbyState WHERE trial_session_id = $1 ORDER BY created_at DESC LIMIT 1',
      [trial_session_id]
    );

    res.json({ trial, state: stateRes.rows[0] || null });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch lobby state' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/lobby-state
 */
router.post('/:trial_session_id/lobby-state', validate(UniTrialParams, 'params'), validate(LobbyStateBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { lobbies, currentRound, editableFinalTeams, metricScores, metricsConfig, metricWeight, roundNotes, moveOrganisers } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialCheck = await req.db.query('SELECT game_id FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialCheck.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const result = await req.db.query(
      `INSERT INTO TrialLobbyState (trial_session_id, lobbies, current_round, editable_final_teams, metric_scores, metrics_config, metric_weight, round_notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (trial_session_id) DO UPDATE SET
         lobbies = EXCLUDED.lobbies,
         current_round = EXCLUDED.current_round,
         editable_final_teams = EXCLUDED.editable_final_teams,
         metric_scores = EXCLUDED.metric_scores,
         metrics_config = EXCLUDED.metrics_config,
         metric_weight = EXCLUDED.metric_weight,
         round_notes = EXCLUDED.round_notes,
         updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [trial_session_id, JSON.stringify(lobbies), currentRound || 1, JSON.stringify(editableFinalTeams || []),
       JSON.stringify(metricScores || {}), JSON.stringify(metricsConfig || []), metricWeight || 0, JSON.stringify(roundNotes || {})]
    );

    // Persist moveOrganisers into TrialSession.lobby_state so the socket handler can read it at match-start
    if (moveOrganisers !== undefined) {
      await req.db.query(
        `UPDATE TrialSession SET lobby_state = COALESCE(lobby_state, '{}')::jsonb || $1::jsonb WHERE trial_session_id = $2`,
        [JSON.stringify({ moveOrganisers: !!moveOrganisers }), trial_session_id]
      );
    }

    res.json({ state: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to save lobby state' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/next-round
 */
router.post('/:trial_session_id/next-round', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialRes = await req.db.query(
      `SELECT ts.*, g.game_name, g.team_size, g.role_config
       FROM TrialSession ts JOIN Game g ON g.game_id = ts.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`, [trial_session_id, uni_id]
    );
    if (trialRes.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const trial = trialRes.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const stateRes = await req.db.query('SELECT * FROM TrialLobbyState WHERE trial_session_id = $1', [trial_session_id]);
    if (stateRes.rows.length === 0) return res.status(400).json({ error: 'No lobby state found' });
    const state = stateRes.rows[0];

    // Build lobbyState object for processRoundRatings - note the camelCase mapping
    // from snake_case DB columns, and matchHistory from the TrialSession JSONB.
    // Prefer TrialSession.lobby_state.lobbies because it is updated immediately by every
    // WebSocket event (including match winner), whereas TrialLobbyState.lobbies is only
    // written by the debounced HTTP save-state call (10 s lag) - so using TrialLobbyState
    // would cause winners to be missing if the user advances the round quickly.
    const legacyState = trial.lobby_state || {};
    const lobbyStateObj = {
      lobbies: legacyState.lobbies || state.lobbies || [],
      currentRound: state.current_round || 1,
      matchHistory: legacyState.matchHistory || [],
    };

    if (trial.is_demo) {
      const demoRatingsMap = new Map((trial.demo_players || []).map(p => [p.id, p]));
      const { fullHistory, updatedRatings } = await processRoundRatings(
        req.db, lobbyStateObj, parseInt(trial_session_id), req.session.userId, demoRatingsMap
      );

      // Persist updated TrueSkill ratings back into demo_players JSONB
      const ratingUpdateMap = new Map(updatedRatings.map(r => [r.playerId, r]));
      const updatedDemoPlayers = (trial.demo_players || []).map(p => {
        const update = ratingUpdateMap.get(p.id);
        return update ? { ...p, rating: update.newRating, role_ratings: update.roleRatings } : p;
      });
      await req.db.query('UPDATE TrialSession SET demo_players = $1 WHERE trial_session_id = $2',
        [JSON.stringify(updatedDemoPlayers), trial_session_id]);

      const nextRound = state.current_round + 1;
      await req.db.query('UPDATE TrialSession SET current_round = $1 WHERE trial_session_id = $2', [nextRound, trial_session_id]);
      await req.db.query('UPDATE TrialLobbyState SET current_round = $1, updated_at = NOW() WHERE trial_session_id = $2', [nextRound, trial_session_id]);

      const mappedPlayers = updatedDemoPlayers.map(p => {
        const trialRating = p.role_ratings
          ? computeDemoTrialRating(p.role_ratings)
          : demoRatingFromRank(p.rank_order);
        return {
          id: p.id, name: p.name, rank: p.rank, roles: p.roles || [],
          availability: 'Not specified', roleComfort: {}, mains: [], gameRank: null,
          rankOrder: p.rank_order || null, discordId: null, initialRating: trialRating, notPresent: false,
          trialRating,
          roleRatings: p.role_ratings || null,
        };
      });
      const gameConfig = buildGameConfig(trial);
      const { lobbies: recommendedLobbies } = generateRecommendations({
        players: mappedPlayers.filter(p => !p.notPresent),
        matchHistory: fullHistory,
        gameConfig,
        lobbyCount: trial.lobby_count || 1,
        currentRound: nextRound,
        maxRounds: trial.max_rounds || null,
      });
      return res.json({ success: true, currentRound: nextRound, recommendedLobbies, updatedPlayers: mappedPlayers, matchHistory: fullHistory });
    }

    const { fullHistory } = await processRoundRatings(req.db, lobbyStateObj, parseInt(trial_session_id), req.session.userId);

    const nextRound = state.current_round + 1;
    await req.db.query('UPDATE TrialSession SET current_round = $1 WHERE trial_session_id = $2', [nextRound, trial_session_id]);
    await req.db.query('UPDATE TrialLobbyState SET current_round = $1, updated_at = NOW() WHERE trial_session_id = $2', [nextRound, trial_session_id]);

    // Fetch updated players (ratings were just recalculated) and generate round N+1 recommendations
    const updatedPlayers = await transformSignupsToPlayers(req.db, parseInt(trial_session_id), trial);
    const gameConfig = buildGameConfig(trial);
    const { lobbies: recommendedLobbies } = generateRecommendations({
      players: updatedPlayers.filter(p => !p.notPresent),
      matchHistory: fullHistory,
      gameConfig,
      lobbyCount: trial.lobby_count || 1,
      currentRound: nextRound,
      maxRounds: trial.max_rounds || null,
    });

    res.json({
      success: true,
      currentRound: nextRound,
      recommendedLobbies,
      updatedPlayers,
      matchHistory: fullHistory,
    });
  } catch (error) {
    logger.error('committee.trial.next_round_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to process next round' });
  }
});

const SaveTeamsBody = z.object({
  teams: z.array(z.object({
    name: z.string().min(1).max(100),
    rating: z.string().max(10).optional().nullable(),
    isCasual: z.boolean().optional(),
    enabled: z.boolean().optional(),
    players: z.array(z.object({
      signupId: z.coerce.number().int().positive(),
      isSub: z.boolean().optional(),
      role: z.string().max(50).optional().nullable(),
    })),
  })),
  mode: z.enum(['replace', 'add']).optional(),
});

/**
 * POST /:uni_id/trials/:trial_session_id/save-teams
 * Persist final team recommendations as official Team records.
 *
 * mode='replace': deactivate all existing active teams for this game first.
 * mode='add'    : leave existing teams intact, just add new ones.
 *
 * Players are resolved from TrialSignup.user_id; guest signups (no user_id)
 * are warned-and-skipped rather than failing the whole request.
 */
router.post('/:trial_session_id/save-teams', validate(UniTrialParams, 'params'), validate(SaveTeamsBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { teams, mode = 'replace' } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialCheck = await req.db.query(
      'SELECT game_id, is_demo FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const { game_id, is_demo } = trialCheck.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    // Demo sessions have no real players — return success without creating teams
    if (is_demo) {
      return res.json({ success: true, createdTeams: [], warnings: ['Demo session: teams are not persisted.'] });
    }

    // Resolve all signup IDs to user_ids in one query
    const allSignupIds = teams.flatMap(t => t.players.map(p => p.signupId));
    const signupRes = allSignupIds.length > 0
      ? await req.db.query(
          'SELECT signup_id, user_id, player_name FROM TrialSignup WHERE signup_id = ANY($1)',
          [allSignupIds]
        )
      : { rows: [] };
    const signupMap = new Map(signupRes.rows.map(r => [r.signup_id, r]));

    const client = await req.db.connect();
    const createdTeams = [];
    const warnings = [];

    try {
      await client.query('BEGIN');

      if (mode === 'replace') {
        // Deactivate existing teams and close all active memberships (left_at required by check constraint)
        const existingTeams = await client.query(
          'SELECT team_id FROM team WHERE uni_id = $1 AND game_id = $2 AND is_active = TRUE',
          [uni_id, game_id]
        );
        if (existingTeams.rows.length > 0) {
          const teamIds = existingTeams.rows.map(r => r.team_id);
          await client.query(
            'UPDATE team SET is_active = FALSE WHERE team_id = ANY($1)',
            [teamIds]
          );
          await client.query(
            'UPDATE teamuser SET is_active = FALSE, left_at = CURRENT_TIMESTAMP WHERE team_id = ANY($1) AND is_active = TRUE',
            [teamIds]
          );
        }
      }

      for (const teamDef of teams) {
        if (teamDef.enabled === false) continue;

        // Create the team
        const teamRes = await client.query(
          `INSERT INTO team (uni_id, game_id, team_name, team_type, is_active, is_casual, team_rating, trial_session_id)
           VALUES ($1, $2, $3, 'student', TRUE, $4, $5, $6) RETURNING team_id, team_name, is_casual, team_rating`,
          [uni_id, game_id, teamDef.name.trim(), teamDef.isCasual || false, teamDef.rating || null, trial_session_id]
        );
        const team = teamRes.rows[0];
        let playerCount = 0;

        for (const playerDef of teamDef.players) {
          const signup = signupMap.get(playerDef.signupId);
          if (!signup || !signup.user_id) {
            warnings.push(`${signup?.player_name || `Signup #${playerDef.signupId}`} skipped - no linked account`);
            continue;
          }

          await client.query(
            `INSERT INTO teamuser (user_id, team_id, joined_at, is_active, player_role)
             VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE, $3)`,
            [signup.user_id, team.team_id, playerDef.role || null]
          );
          playerCount++;
        }

        createdTeams.push({
          team_id: team.team_id,
          team_name: team.team_name,
          team_rating: team.team_rating,
          is_casual: team.is_casual,
          player_count: playerCount,
        });
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    logger.info('committee.trial.teams_saved', ctx(req, {
      event: 'committee.trial.teams_saved',
      uniId: uni_id,
      trialId: trial_session_id,
      teamsCreated: createdTeams.length,
      mode,
    }));

    res.json({ success: true, createdTeams, warnings });
  } catch (error) {
    logger.error('committee.trial.save_teams_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to save teams' });
  }
});

const FinishTrialBody = z.object({
  metricScores: z.record(z.string(), z.any()).optional(),
  metricWeight: z.coerce.number().int().min(0).max(100).optional(),
});

/**
 * POST /:uni_id/trials/:trial_session_id/finish-trial
 * Process final round ratings and generate final team recommendations.
 * Does NOT close the session - use /close for that.
 */
router.post('/:trial_session_id/finish-trial', validate(UniTrialParams, 'params'), validate(FinishTrialBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { metricScores = {}, metricWeight = 50 } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialRes = await req.db.query(
      `SELECT ts.*, g.game_name, g.team_size, g.role_config
       FROM TrialSession ts JOIN Game g ON g.game_id = ts.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );
    if (trialRes.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const trial = trialRes.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const stateRes = await req.db.query('SELECT * FROM TrialLobbyState WHERE trial_session_id = $1', [trial_session_id]);
    const state = stateRes.rows[0] || null;

    if (trial.is_demo) {
      let updatedDemoPlayers = trial.demo_players || [];
      if (state) {
        const legacyState = trial.lobby_state || {};
        const lobbyStateObj = {
          lobbies: legacyState.lobbies || state.lobbies || [],
          currentRound: state.current_round || 1,
          matchHistory: legacyState.matchHistory || [],
        };
        const demoRatingsMap = new Map(updatedDemoPlayers.map(p => [p.id, p]));
        const { updatedRatings } = await processRoundRatings(
          req.db, lobbyStateObj, parseInt(trial_session_id), req.session.userId, demoRatingsMap
        );
        const ratingUpdateMap = new Map(updatedRatings.map(r => [r.playerId, r]));
        updatedDemoPlayers = updatedDemoPlayers.map(p => {
          const update = ratingUpdateMap.get(p.id);
          return update ? { ...p, rating: update.newRating, role_ratings: update.roleRatings } : p;
        });
        await req.db.query('UPDATE TrialSession SET demo_players = $1 WHERE trial_session_id = $2',
          [JSON.stringify(updatedDemoPlayers), trial_session_id]);
      }

      const mappedPlayers = updatedDemoPlayers.map(p => {
        const trialRating = p.role_ratings
          ? computeDemoTrialRating(p.role_ratings)
          : demoRatingFromRank(p.rank_order);
        return {
          id: p.id, name: p.name, rank: p.rank, roles: p.roles || [],
          availability: 'Not specified', roleComfort: {}, mains: [], gameRank: null,
          rankOrder: p.rank_order || null, discordId: null, initialRating: trialRating, notPresent: false,
          trialRating,
          roleRatings: p.role_ratings || null,
        };
      });

      const rankRes = await req.db.query(
        'SELECT MAX(rank_order) AS max_rank_order FROM GameRank WHERE game_id = $1',
        [trial.game_id]
      );
      const maxRankOrder = rankRes.rows[0]?.max_rank_order || null;
      const normalisedDemoMetricScores = {};
      for (const [playerId, val] of Object.entries(metricScores)) {
        normalisedDemoMetricScores[parseInt(playerId)] = typeof val === 'object' && val !== null
          ? (val.avg ?? val.score ?? 0)
          : Number(val) || 0;
      }
      const gameConfig = buildGameConfig(trial);
      const { teams: finalTeams } = generateFinalTeams({
        players: mappedPlayers.filter(p => !p.notPresent),
        teamSize: gameConfig.teamSize,
        roleSlots: gameConfig.roleSlots || null,
        rankBias: trial.rank_bias ?? 0,
        maxRankOrder,
        metricScores: normalisedDemoMetricScores,
        metricWeight,
      });
      return res.json({ success: true, updatedPlayers: mappedPlayers, matchHistory: (trial.lobby_state || {}).matchHistory || [], finalTeams });
    }

    // Process final round ratings if there is an active lobby state
    let fullHistory = (trial.lobby_state || {}).matchHistory || [];
    if (state) {
      const legacyState = trial.lobby_state || {};
      // Prefer TrialSession.lobby_state.lobbies (real-time, updated on every socket event
      // including match winner) over TrialLobbyState.lobbies (debounced HTTP save, can lag
      // up to 10 s behind, causing winners to be missing when ratings are processed).
      const lobbyStateObj = {
        lobbies: legacyState.lobbies || state.lobbies || [],
        currentRound: state.current_round || 1,
        matchHistory: legacyState.matchHistory || [],
      };
      const result = await processRoundRatings(req.db, lobbyStateObj, parseInt(trial_session_id), req.session.userId);
      fullHistory = result.fullHistory;
    }

    // Fetch players with updated ratings
    const updatedPlayers = await transformSignupsToPlayers(req.db, parseInt(trial_session_id), trial);
    const gameConfig = buildGameConfig(trial);

    // Get max rank order for rank bias normalisation
    const rankRes = await req.db.query(
      'SELECT MAX(rank_order) AS max_rank_order FROM GameRank WHERE game_id = $1',
      [trial.game_id]
    );
    const maxRankOrder = rankRes.rows[0]?.max_rank_order || null;

    // Normalise metricScores: keys are player IDs (strings from JSON), values may be objects or numbers
    const normalisedMetricScores = {};
    for (const [playerId, val] of Object.entries(metricScores)) {
      normalisedMetricScores[parseInt(playerId)] = typeof val === 'object' && val !== null
        ? (val.avg ?? val.score ?? 0)
        : Number(val) || 0;
    }

    const { teams: finalTeams } = generateFinalTeams({
      players: updatedPlayers.filter(p => !p.notPresent),
      teamSize: gameConfig.teamSize,
      roleSlots: gameConfig.roleSlots || null,
      rankBias: trial.rank_bias ?? 0,
      maxRankOrder,
      metricScores: normalisedMetricScores,
      metricWeight,
    });

    logger.info('committee.trial.finish_trial', ctx(req, {
      event: 'committee.trial.finish_trial',
      uniId: uni_id,
      trialId: trial_session_id,
    }));

    res.json({
      success: true,
      updatedPlayers,
      matchHistory: fullHistory,
      finalTeams,
    });
  } catch (error) {
    logger.error('committee.trial.finish_trial_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to finish trial' });
  }
});

export default router;
