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
  metricScores: z.record(z.any()).optional(),
  metricsConfig: z.array(z.any()).optional(),
  metricWeight: z.coerce.number().int().optional(),
  roundNotes: z.record(z.any()).optional(),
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

    const signupsRes = await req.db.query(
      `SELECT s.signup_id, s.user_id, s.player_name, s.rank, s.rating, s.role_ratings,
              u.username, u.display_name
       FROM TrialSignup s LEFT JOIN "User" u ON s.user_id = u.user_id
       WHERE s.trial_session_id = $1 AND s.status = 'accepted'`, [trial_session_id]
    );

    const matchHistoryRes = await req.db.query('SELECT * FROM trial_match_history WHERE trial_session_id = $1', [trial_session_id]);

    const { updatedRatings, newHistoryEntries, currentRatings } = processRoundRatings({
      trial,
      state,
      signups: signupsRes.rows,
      matchHistory: matchHistoryRes.rows
    });

    if (updatedRatings.length > 0) {
      await req.db.query(
        `UPDATE TrialSignup AS ts
         SET rating = v.new_rating, role_ratings = v.role_ratings
         FROM UNNEST($1::int[], $2::numeric[], $3::jsonb[]) AS v(signup_id, new_rating, role_ratings)
         WHERE ts.signup_id = v.signup_id`,
        [
          updatedRatings.map(r => r.playerId),
          updatedRatings.map(r => r.newRating),
          updatedRatings.map(r => JSON.stringify(r.roleRatings)),
        ]
      );
    }

    if (newHistoryEntries.length > 0) {
      const client = await req.db.connect();
      try {
        await client.query('BEGIN');
        for (const entry of newHistoryEntries) {
          await client.query(
            `INSERT INTO trial_match_history (trial_session_id, round_number, team_a_ids, team_b_ids, winner_team, lobby_index)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [trial_session_id, state.current_round, entry.teamA, entry.teamB, entry.winner, entry.lobbyIndex]
          );
        }
        await client.query('COMMIT');
      } catch (err) { await client.query('ROLLBACK'); throw err; }
      finally { client.release(); }
    }

    const nextRound = state.current_round + 1;
    await req.db.query('UPDATE TrialSession SET current_round = $1 WHERE trial_session_id = $2', [nextRound, trial_session_id]);
    await req.db.query('UPDATE TrialLobbyState SET current_round = $1, updated_at = NOW() WHERE trial_session_id = $2', [nextRound, trial_session_id]);

    res.json({ success: true, currentRound: nextRound });
  } catch (error) {
    logger.error('committee.trial.next_round_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to process next round' });
  }
});

export default router;
