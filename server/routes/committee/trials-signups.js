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

const UniSignupParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  signup_id: z.coerce.number().int().positive(),
});

const SignupRatingBody = z.object({
  rating: z.number().min(1).max(10),
});

const SignupUpdateBody = z.union([
  z.object({ rating: z.number().min(1).max(10) }),
  z.object({ status: z.enum(['pending', 'accepted', 'rejected']) }),
]);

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

    const gameId = trialCheck.rows[0].game_id;

    const result = await req.db.query(
      `SELECT s.*, u.username, u.avatar_url, u.discord_id,
              gr.rank_name, gr.rank_tier, gr.icon_url as rank_icon_url, gr.rank_order,
              CASE WHEN gr.rank_tier IS NOT NULL AND gr.rank_tier != ''
                   THEN gr.rank_name || ' ' || gr.rank_tier
                   ELSE gr.rank_name END as rank_display_name
       FROM TrialSignup s
       LEFT JOIN "User" u ON s.user_id = u.user_id
       LEFT JOIN GameRank gr ON s.rank_id = gr.rank_id
       WHERE s.trial_session_id = $1
       ORDER BY s.signed_up_at ASC`,
      [trial_session_id]
    );

    // Build character lookup for enrichment
    const charsResult = await req.db.query(
      `SELECT character_id, character_name, icon_url, icon_main_url
       FROM GameCharacter WHERE game_id = $1 AND is_active = TRUE`,
      [gameId]
    );
    const charMap = new Map(charsResult.rows.map(r => [r.character_id, r]));

    // Enrich signups with character_details and compute stats
    let pending = 0, accepted = 0, rejected = 0, waitlist = 0;
    let ratingSum = 0, ratingCount = 0;

    const signups = result.rows.map(signup => {
      if (signup.status === 'pending') pending++;
      else if (signup.status === 'accepted') accepted++;
      else if (signup.status === 'rejected') rejected++;
      else if (signup.status === 'waitlist') waitlist++;
      if (signup.rating != null) { ratingSum += parseFloat(signup.rating); ratingCount++; }

      const customResp = signup.custom_responses || {};

      // Find character selection from custom_responses (modern format)
      let characterIds = [];
      let mainCharacterId = null;
      for (const value of Object.values(customResp)) {
        if (value && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.character_ids)) {
          characterIds = value.character_ids;
          mainCharacterId = value.main_character_id ?? null;
          break;
        }
      }

      // Fallback: parse main_characters text column (legacy JSON)
      if (characterIds.length === 0 && signup.main_characters) {
        try {
          const parsed = typeof signup.main_characters === 'string'
            ? JSON.parse(signup.main_characters)
            : signup.main_characters;
          if (parsed?.character_ids) {
            characterIds = parsed.character_ids;
            mainCharacterId = parsed.main_character_id ?? null;
          }
        } catch {}
      }

      const character_details = characterIds
        .map(id => charMap.get(parseInt(id)))
        .filter(Boolean)
        .map(char => ({
          character_id: char.character_id,
          character_name: char.character_name,
          icon_url: char.icon_url,
          icon_main_url: char.icon_main_url,
        }));

      const main_character_id = mainCharacterId != null ? parseInt(mainCharacterId) : null;
      const main_character_name = main_character_id
        ? (charMap.get(main_character_id)?.character_name ?? null)
        : null;

      return {
        ...signup,
        character_details,
        character_names: character_details.map(c => c.character_name),
        main_character_id,
        main_character_name,
      };
    });

    const stats = {
      total: signups.length,
      pending,
      accepted,
      rejected,
      waitlist,
      average_rating: ratingCount > 0 ? (ratingSum / ratingCount).toFixed(2) : null,
    };

    res.json({ signups, stats });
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

/**
 * PUT /:uni_id/trials/signups/:signup_id
 * Set the committee seeding (1-10) for a signup.
 *
 * Writes either:
 *   - { rating } → seeding (writes both `rating` and `initial_seeding`)
 *   - { status } → acceptance status ('pending' | 'accepted' | 'rejected')
 * Route omits trial_session_id because signup_id is globally unique.
 */
router.put('/signups/:signup_id', validate(UniSignupParams, 'params'), validate(SignupUpdateBody), async (req, res) => {
  const { uni_id, signup_id } = req.params;
  const { rating, status } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const signupResult = await req.db.query(
      `SELECT s.signup_id, s.player_name, ts.game_id, ts.trial_session_id, ts.status
       FROM TrialSignup s
       JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
       WHERE s.signup_id = $1 AND ts.uni_id = $2`,
      [signup_id, uni_id]
    );

    if (signupResult.rows.length === 0) return res.status(404).json({ error: 'Signup not found' });
    const signup = signupResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    if (rating !== undefined) {
      await req.db.query(
        `UPDATE TrialSignup SET rating = $1, initial_seeding = $1 WHERE signup_id = $2`,
        [rating, signup_id]
      );
      logger.info('committee.trial.signup_seeding_set', ctx(req, {
        event: 'committee.trial.signup_seeding_set',
        uniId: uni_id,
        signupId: signup_id,
        rating,
      }));
    } else {
      await req.db.query(
        `UPDATE TrialSignup SET status = $1 WHERE signup_id = $2`,
        [status, signup_id]
      );
      logger.info('committee.trial.signup_status_set', ctx(req, {
        event: 'committee.trial.signup_status_set',
        uniId: uni_id,
        signupId: signup_id,
        status,
      }));
    }

    res.json({ success: true });
  } catch (error) {
    logger.error('committee.trial.signup_update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update signup' });
  }
});

export default router;
