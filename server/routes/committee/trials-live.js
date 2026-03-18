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
import { calculateRatingUpdates, generateRecommendations, generateFinalTeams } from '../../utils/trialRating.js';

const router = express.Router({ mergeParams: true });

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
              u_starter.username AS started_by_name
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
    const availablePlayers = await transformSignupsToPlayers(req.db, parseInt(trial_session_id), trial);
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
        metricWeight: lsRow.metric_weight ?? 0,
        roundNotes: lsRow.round_notes || {},
        matchHistory: legacyState?.matchHistory || [],
        teamsSaved: legacyState?.teamsSaved || false,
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

    const token = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    const expiresAt = new Date(Date.now() + (expires_in_hours || 24) * 3600 * 1000);

    const result = await req.db.query(
      `INSERT INTO trial_observer_token (trial_session_id, token, expires_at, created_by, label)
       VALUES ($1, $2, $3, $4, $5) RETURNING token, expires_at`,
      [trial_session_id, token, expiresAt, req.session.userId, label || null]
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
  const { lobbies, currentRound, editableFinalTeams, metricScores, metricsConfig, metricWeight, roundNotes } = req.body;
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

    // Build lobbyState object for processRoundRatings — note the camelCase mapping
    // from snake_case DB columns, and matchHistory from the TrialSession JSONB.
    const legacyState = trial.lobby_state || {};
    const lobbyStateObj = {
      lobbies: state.lobbies || [],
      currentRound: state.current_round || 1,
      matchHistory: legacyState.matchHistory || [],
    };

    const { fullHistory } = await processRoundRatings(req.db, lobbyStateObj, parseInt(trial_session_id), req.session.userId);

    const nextRound = state.current_round + 1;
    await req.db.query('UPDATE TrialSession SET current_round = $1 WHERE trial_session_id = $2', [nextRound, trial_session_id]);
    await req.db.query('UPDATE TrialLobbyState SET current_round = $1, updated_at = NOW() WHERE trial_session_id = $2', [nextRound, trial_session_id]);

    // Fetch updated players (ratings were just recalculated) and generate round N+1 recommendations
    const updatedPlayers = await transformSignupsToPlayers(req.db, parseInt(trial_session_id), trial);
    const gameConfig = buildGameConfig(trial);
    const { lobbies: recommendedLobbies } = generateRecommendations({
      players: updatedPlayers,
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

const FinishTrialBody = z.object({
  metricScores: z.record(z.string(), z.any()).optional(),
  metricWeight: z.coerce.number().int().min(0).max(100).optional(),
});

/**
 * POST /:uni_id/trials/:trial_session_id/finish-trial
 * Process final round ratings and generate final team recommendations.
 * Does NOT close the session — use /close for that.
 */
router.post('/:trial_session_id/finish-trial', validate(UniTrialParams, 'params'), validate(FinishTrialBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { metricScores = {}, metricWeight = 0 } = req.body;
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

    // Process final round ratings if there is an active lobby state
    let fullHistory = (trial.lobby_state || {}).matchHistory || [];
    if (state) {
      const legacyState = trial.lobby_state || {};
      const lobbyStateObj = {
        lobbies: state.lobbies || [],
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
      players: updatedPlayers,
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
