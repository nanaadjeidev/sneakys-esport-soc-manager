/**
 * Committee Trials Signup Management Routes
 *
 * Signup approval, rejection, no-show status
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES, sendDiscordAuditLog, trialAuditEmbed } from '../../utils/auditLog.js';

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniTrialParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  trial_session_id: z.coerce.number().int().positive(),
}).passthrough();

/**
 * GET /:uni_id/trials/:trial_session_id/signups
 * Get all signups for a specific trial
 */
router.get('/:trial_session_id/signups', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialCheck = await req.db.query('SELECT game_id FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialCheck.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const result = await req.db.query(
      `SELECT s.*, u.username, u.avatar_url, u.discord_id
       FROM TrialSignup s
       LEFT JOIN "User" u ON s.user_id = u.user_id
       WHERE s.trial_session_id = $1
       ORDER BY s.signed_up_at ASC`,
      [trial_session_id]
    );

    res.json({ signups: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch signups' });
  }
});

/**
 * PATCH /:uni_id/trials/:trial_session_id/signups/:signup_id/accept
 * Approve a player's signup
 */
router.patch('/:trial_session_id/signups/:signup_id/accept', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id, signup_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const signupResult = await req.db.query(
      `SELECT s.signup_id, s.player_name, ts.game_id, ts.title as trial_title
       FROM TrialSignup s
       JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
       WHERE s.signup_id = $1 AND s.trial_session_id = $2 AND ts.uni_id = $3`,
      [signup_id, trial_session_id, uni_id]
    );

    if (signupResult.rows.length === 0) return res.status(404).json({ error: 'Signup not found' });
    const signup = signupResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    await req.db.query(
      'UPDATE TrialSignup SET status = \'accepted\', processed_at = NOW(), processed_by = $1 WHERE signup_id = $2',
      [req.session.userId, signup_id]
    );

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.APPROVE_SIGNUP, TARGET_TYPES.SIGNUP, parseInt(signup_id), { player_name: signup.player_name, trial_title: signup.trial_title });
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id), trialAuditEmbed('Signup Accepted', { trialName: signup.trial_title, playerName: signup.player_name }));

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to accept signup' });
  }
});

/**
 * PATCH /:uni_id/trials/:trial_session_id/signups/:signup_id/reject
 * Reject a player's signup
 */
router.patch('/:trial_session_id/signups/:signup_id/reject', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id, signup_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const signupResult = await req.db.query(
      `SELECT s.signup_id, s.player_name, ts.game_id, ts.title as trial_title
       FROM TrialSignup s
       JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
       WHERE s.signup_id = $1 AND s.trial_session_id = $2 AND ts.uni_id = $3`,
      [signup_id, trial_session_id, uni_id]
    );

    if (signupResult.rows.length === 0) return res.status(404).json({ error: 'Signup not found' });
    const signup = signupResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    await req.db.query(
      'UPDATE TrialSignup SET status = \'rejected\', processed_at = NOW(), processed_by = $1 WHERE signup_id = $2',
      [req.session.userId, signup_id]
    );

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.REJECT_SIGNUP, TARGET_TYPES.SIGNUP, parseInt(signup_id), { player_name: signup.player_name, trial_title: signup.trial_title });
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id), trialAuditEmbed('Signup Rejected', { trialName: signup.trial_title, playerName: signup.player_name }));

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to reject signup' });
  }
});

/**
 * PATCH /:uni_id/trials/:trial_session_id/signups/:signup_id/no-show
 * Mark a signup as a no-show
 */
router.patch('/:trial_session_id/signups/:signup_id/no-show', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id, signup_id } = req.params;
  const { no_show = true } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const signupResult = await req.db.query(
      `SELECT s.signup_id, s.player_name, ts.game_id
       FROM TrialSignup s
       JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
       WHERE s.signup_id = $1 AND s.trial_session_id = $2 AND ts.uni_id = $3`,
      [signup_id, trial_session_id, uni_id]
    );

    if (signupResult.rows.length === 0) return res.status(404).json({ error: 'Signup not found' });
    const signup = signupResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    await req.db.query(
      `UPDATE TrialSignup
       SET no_show = $1,
           no_show_marked_at = CASE WHEN $1 THEN NOW() ELSE NULL END,
           no_show_marked_by = CASE WHEN $1 THEN $2::int ELSE NULL END
       WHERE signup_id = $3`,
      [no_show, req.session.userId, signup_id]
    );

    res.json({ success: true, no_show });
  } catch (error) {
    logger.error('committee.trial.update_no_show_failed', ctx(req, { event: 'committee.trial.update_no_show_failed', uniId: uni_id, signupId: signup_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update no-show status' });
  }
});

export default router;
