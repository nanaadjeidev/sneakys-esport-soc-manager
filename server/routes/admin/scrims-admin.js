/**
 * Admin Scrims Management Routes
 * Platform-wide scrims administration
 * Mounted via server/routes/admin/index.js
 */

import express from 'express';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';

const router = express.Router();

/**
 * GET /api/admin/scrims/matches
 * List all scrim/exhibition matches with result info.
 */
router.get('/scrims/matches', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT sm.match_id, sm.match_type, sm.status, sm.scheduled_at, sm.created_at,
              sm.best_of, sm.confirm_mode,
              sm.challenger_team_id, sm.challenged_team_id,
              t1.team_name AS challenger_name, t2.team_name AS challenged_name,
              u1.uni_name AS challenger_uni, u2.uni_name AS challenged_uni,
              g.game_name,
              sr.winner_team_id, sr.score, sr.result_status
       FROM scrim_match sm
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       LEFT JOIN university u1 ON u1.uni_id = t1.uni_id
       LEFT JOIN university u2 ON u2.uni_id = t2.uni_id
       JOIN game g ON g.game_id = sm.game_id
       LEFT JOIN scrim_result sr ON sr.match_id = sm.match_id
       ORDER BY sm.created_at DESC
       LIMIT 500`
    );
    res.json({ matches: result.rows });
  } catch (err) {
    logger.error('admin.scrims.matches_failed', ctx(req, { error: err.message }));
    sendError(res, 500, 'Failed to fetch matches');
  }
});

/**
 * PUT /api/admin/scrims/matches/:matchId/override
 * Override a match result - force-sets winner, score, and marks complete.
 */
router.put('/scrims/matches/:matchId/override', async (req, res) => {
  const { matchId } = req.params;
  const { winner_team_id, score, notes } = req.body;

  try {
    const matchRes = await req.db.query(
      `SELECT match_id, challenger_team_id, challenged_team_id FROM scrim_match WHERE match_id = $1`,
      [matchId]
    );
    if (matchRes.rows.length === 0) {
      return sendError(res, 404, 'Match not found');
    }
    const match = matchRes.rows[0];

    if (winner_team_id !== null && winner_team_id !== undefined) {
      const winnerId = Number(winner_team_id);
      if (winnerId !== match.challenger_team_id && winnerId !== match.challenged_team_id) {
        return sendError(res, 400, 'Winner must be one of the two teams');
      }
    }

    // Replace any existing result record then insert the override
    await req.db.query(`DELETE FROM scrim_result WHERE match_id = $1`, [matchId]);
    await req.db.query(
      `INSERT INTO scrim_result (match_id, winner_team_id, score, notes, result_status, recorded_by)
       VALUES ($1, $2, $3, $4, 'confirmed', $5)`,
      [matchId, winner_team_id || null, score || null, notes || null, req.session.userId]
    );

    // Mark match completed
    await req.db.query(
      `UPDATE scrim_match SET status = 'completed' WHERE match_id = $1`,
      [matchId]
    );

    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'scrim_result_overridden', actionDetails: { matchId, winnerId: winner_team_id, score, notes } });
    res.json({ success: true });
  } catch (err) {
    logger.error('admin.scrims.override_failed', ctx(req, { matchId, error: err.message }));
    sendError(res, 500, 'Failed to override match result');
  }
});

/**
 * GET /api/admin/scrims/disputes
 */
router.get('/scrims/disputes', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT sd.dispute_id, sd.match_id, sd.reason, sd.status,
              sd.resolved_at, sd.resolution_note, sd.created_at,
              u.username AS disputed_by_username, u.display_name AS disputed_by_name,
              ru.display_name AS resolved_by_name,
              t1.team_name AS challenger_name, t2.team_name AS challenged_name,
              g.game_name
       FROM scrim_dispute sd
       JOIN "User" u ON u.user_id = sd.disputed_by
       LEFT JOIN "User" ru ON ru.user_id = sd.resolved_by
       JOIN scrim_match sm ON sm.match_id = sd.match_id
       JOIN team t1 ON t1.team_id = sm.challenger_team_id
       JOIN team t2 ON t2.team_id = sm.challenged_team_id
       JOIN game g ON g.game_id = sm.game_id
       ORDER BY sd.created_at DESC`
    );
    res.json({ disputes: result.rows });
  } catch (err) {
    logger.error('admin.scrims.disputes_failed', ctx(req, { error: err.message }));
    sendError(res, 500, 'Failed to fetch disputes');
  }
});

/**
 * PUT /api/admin/scrims/disputes/:disputeId/resolve
 */
router.put('/scrims/disputes/:disputeId/resolve', async (req, res) => {
  const { disputeId } = req.params;
  const { resolution_note } = req.body;
  try {
    const result = await req.db.query(
      `UPDATE scrim_dispute
       SET status = 'resolved', resolved_by = $1, resolved_at = NOW(), resolution_note = $2
       WHERE dispute_id = $3 AND status = 'open'
       RETURNING dispute_id`,
      [req.session.userId, resolution_note || null, disputeId]
    );
    if (result.rows.length === 0) {
      return sendError(res, 404, 'Dispute not found or already resolved');
    }
    logger.info('admin.scrim.dispute.resolved', ctx(req, { disputeId, resolvedBy: req.session.userId }));
    res.json({ success: true });
  } catch (err) {
    logger.error('admin.scrims.dispute_resolve_failed', ctx(req, { disputeId, error: err.message }));
    sendError(res, 500, 'Failed to resolve dispute');
  }
});

export default router;
