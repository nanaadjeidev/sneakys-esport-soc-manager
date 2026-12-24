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
import { resolveTrialGuildId, getGuild, loadGuildMembers, listGuildRoles, filterMembers, serialiseMember, fetchGuildMember } from '../../services/discordGuildMembers.js';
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

const SignupUpdateBody = z.object({
  rating: z.number().min(1).max(10).nullable().optional(),
  status: z.enum(['pending', 'accepted', 'rejected', 'waitlist']).optional(),
  evaluator_notes: z.string().nullable().optional(),
  rank_id: z.coerce.number().int().positive().nullable().optional(),
}).refine(
  data => data.rating !== undefined || data.status !== undefined || data.evaluator_notes !== undefined || data.rank_id !== undefined,
  { message: 'Must provide at least one field to update' }
);

/**
 * GET /:uni_id/trials/:trial_session_id/signups
 * Get all signups for a specific trial
 */
router.get('/:trial_session_id/signups', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialCheck = await req.db.query('SELECT game_id, is_demo FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialCheck.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    if (trialCheck.rows[0].is_demo) {
      return res.json({ signups: [], is_demo: true });
    }

    const gameId = trialCheck.rows[0].game_id;

    const result = await req.db.query(
      `SELECT s.*, u.username, u.avatar_url, COALESCE(u.discord_id, s.discord_user_id) AS discord_id,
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
    let seedingSum = 0, seedingCount = 0;

    const signups = result.rows.map(signup => {
      if (signup.status === 'pending') pending++;
      else if (signup.status === 'accepted') accepted++;
      else if (signup.status === 'rejected') rejected++;
      else if (signup.status === 'waitlist') waitlist++;
      // Average pre-trial evaluation (initial_seeding); fall back to rating for signups not yet seeded
      const seedVal = signup.initial_seeding ?? signup.rating;
      if (seedVal != null) { seedingSum += parseFloat(seedVal); seedingCount++; }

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
      average_rating: seedingCount > 0 ? (seedingSum / seedingCount).toFixed(2) : null,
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
      'UPDATE TrialSignup SET status = \'accepted\', evaluated_at = NOW(), evaluated_by = $1 WHERE signup_id = $2',
      [req.session.userId, signup_id]
    );

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.UPDATE_SIGNUP_STATUS, TARGET_TYPES.SIGNUP, parseInt(signup_id), { player_name: signup.player_name, trial_title: signup.trial_title });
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
      'UPDATE TrialSignup SET status = \'rejected\', evaluated_at = NOW(), evaluated_by = $1 WHERE signup_id = $2',
      [req.session.userId, signup_id]
    );

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.UPDATE_SIGNUP_STATUS, TARGET_TYPES.SIGNUP, parseInt(signup_id), { player_name: signup.player_name, trial_title: signup.trial_title });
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
 * GET /:uni_id/trials/signups/:signup_id
 * Get full detail for a single signup, including character enrichment and comments.
 */
router.get('/signups/:signup_id', validate(UniSignupParams, 'params'), async (req, res) => {
  const { uni_id, signup_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const signupResult = await req.db.query(
      `SELECT s.*,
              ts.title as trial_title, ts.game_id,
              g.game_name,
              ev.username as evaluator_name,
              gr.rank_name, gr.rank_tier, gr.icon_url as rank_icon_url,
              CASE WHEN gr.rank_tier IS NOT NULL AND gr.rank_tier != ''
                   THEN gr.rank_name || ' ' || gr.rank_tier
                   ELSE gr.rank_name END as rank_display_name
       FROM TrialSignup s
       JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
       JOIN Game g ON ts.game_id = g.game_id
       LEFT JOIN "User" ev ON s.evaluated_by = ev.user_id
       LEFT JOIN GameRank gr ON s.rank_id = gr.rank_id
       WHERE s.signup_id = $1 AND ts.uni_id = $2`,
      [signup_id, uni_id]
    );

    if (signupResult.rows.length === 0) return res.status(404).json({ error: 'Signup not found' });
    const row = signupResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', row.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    // Character enrichment
    const charsResult = await req.db.query(
      `SELECT character_id, character_name, icon_url, icon_main_url
       FROM GameCharacter WHERE game_id = $1 AND is_active = TRUE`,
      [row.game_id]
    );
    const charMap = new Map(charsResult.rows.map(r => [r.character_id, r]));

    let characterIds = [];
    let mainCharacterId = null;
    const customResp = row.custom_responses || {};
    for (const value of Object.values(customResp)) {
      if (value && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.character_ids)) {
        characterIds = value.character_ids;
        mainCharacterId = value.main_character_id ?? null;
        break;
      }
    }
    if (characterIds.length === 0 && row.main_characters) {
      try {
        const parsed = typeof row.main_characters === 'string'
          ? JSON.parse(row.main_characters)
          : row.main_characters;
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
    const main_character_name = main_character_id ? (charMap.get(main_character_id)?.character_name ?? null) : null;

    // Comments
    const commentsResult = await req.db.query(
      `SELECT tc.comment_id, tc.user_id, u.username as user_name, tc.comment, tc.created_at
       FROM TrialComment tc
       JOIN "User" u ON tc.user_id = u.user_id
       WHERE tc.signup_id = $1
       ORDER BY tc.created_at ASC`,
      [signup_id]
    );

    const signup = { ...row, character_details, character_names: character_details.map(c => c.character_name), main_character_id, main_character_name };
    res.json({ signup, comments: commentsResult.rows });
  } catch (error) {
    logger.error('committee.trial.signup_detail_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to fetch signup details' });
  }
});

/**
 * POST /:uni_id/trials/signups/:signup_id/comments
 * Add a committee comment to a signup.
 */
router.post('/signups/:signup_id/comments', validate(UniSignupParams, 'params'), async (req, res) => {
  const { uni_id, signup_id } = req.params;
  const { comment } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  if (!comment || typeof comment !== 'string' || !comment.trim()) {
    return res.status(400).json({ error: 'Comment is required' });
  }

  try {
    const signupResult = await req.db.query(
      `SELECT ts.game_id FROM TrialSignup s
       JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
       WHERE s.signup_id = $1 AND ts.uni_id = $2`,
      [signup_id, uni_id]
    );
    if (signupResult.rows.length === 0) return res.status(404).json({ error: 'Signup not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signupResult.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    await req.db.query(
      `INSERT INTO TrialComment (signup_id, user_id, comment) VALUES ($1, $2, $3)`,
      [signup_id, req.session.userId, comment.trim()]
    );

    logger.info('committee.trial.signup_comment_added', ctx(req, {
      event: 'committee.trial.signup_comment_added',
      uniId: uni_id,
      signupId: signup_id,
    }));

    res.json({ success: true });
  } catch (error) {
    logger.error('committee.trial.signup_comment_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to add comment' });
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
  const { rating, status, evaluator_notes, rank_id } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const signupResult = await req.db.query(
      `SELECT s.signup_id, s.player_name, ts.game_id
       FROM TrialSignup s
       JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
       WHERE s.signup_id = $1 AND ts.uni_id = $2`,
      [signup_id, uni_id]
    );

    if (signupResult.rows.length === 0) return res.status(404).json({ error: 'Signup not found' });
    const signup = signupResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    // Dynamically build SET clause from provided fields
    const setClauses = [];
    const values = [];
    let idx = 1;

    if (rating !== undefined) {
      // null clears the seeding; a number sets it (also writes initial_seeding if non-null)
      setClauses.push(`rating = $${idx++}`);
      values.push(rating);
      if (rating !== null) {
        setClauses.push(`initial_seeding = $${idx++}`);
        values.push(rating);
      }
    }
    if (status !== undefined) {
      setClauses.push(`status = $${idx++}`);
      values.push(status);
    }
    if (evaluator_notes !== undefined) {
      setClauses.push(`evaluator_notes = $${idx++}`, `evaluated_by = $${idx++}`, `evaluated_at = NOW()`);
      values.push(evaluator_notes, req.session.userId);
    }
    if (rank_id !== undefined) {
      setClauses.push(`rank_id = $${idx++}`);
      values.push(rank_id ?? null);
    }

    values.push(signup_id);
    await req.db.query(
      `UPDATE TrialSignup SET ${setClauses.join(', ')} WHERE signup_id = $${idx}`,
      values
    );

    logger.info('committee.trial.signup_updated', ctx(req, {
      event: 'committee.trial.signup_updated',
      uniId: uni_id,
      signupId: signup_id,
      fields: Object.keys({ rating, status, evaluator_notes }).filter(k => req.body[k] !== undefined),
    }));

    res.json({ success: true });
  } catch (error) {
    logger.error('committee.trial.signup_update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update signup' });
  }
});

const SignupStatus = z.enum(['pending', 'accepted', 'rejected', 'waitlist']);
const DiscordSnowflake = z.string().regex(/^\d{17,20}$/, 'Invalid Discord user ID');

const UNIQUE_VIOLATION = '23505';

/**
 * Load the trial and confirm the caller can manage its game's signups.
 * Sends the error response and returns null when access is denied.
 */
async function loadManageableTrial(req, res) {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) {
    res.status(401).json({ error: 'Not authenticated' });
    return null;
  }
  const trialCheck = await req.db.query(
    'SELECT game_id, title FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
    [trial_session_id, uni_id]
  );
  if (trialCheck.rows.length === 0) {
    res.status(404).json({ error: 'Trial not found' });
    return null;
  }
  const trial = trialCheck.rows[0];
  const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
  if (!canManage) {
    res.status(403).json({ error: 'Insufficient permissions' });
    return null;
  }
  return trial;
}

/**
 * Resolve the Discord guild the trial runs in. Sends a 400/503 explaining
 * what is missing and returns null when the bot cannot reach it.
 */
async function loadTrialGuild(req, res) {
  const { uni_id, trial_session_id } = req.params;
  const guildId = await resolveTrialGuildId(req.db, uni_id, trial_session_id);
  if (!guildId) {
    res.status(400).json({ error: 'No Discord server is linked to this society. Link one in Discord settings first.' });
    return null;
  }
  const botClient = req.app.locals.discordBot?.client;
  if (!botClient) {
    res.status(503).json({ error: 'The Discord bot is currently offline. Try again shortly or add the player manually.' });
    return null;
  }
  const guild = getGuild(botClient, guildId);
  if (!guild) {
    res.status(400).json({ error: 'The bot is not in your linked Discord server. Re-invite it from Discord settings.' });
    return null;
  }
  return guild;
}

/**
 * POST /:uni_id/trials/:trial_session_id/signups/manual
 * Committee manually adds a player to a trial, filling in the form on their behalf.
 */
const ManualSignupBody = z.object({
  player_name: z.string().trim().min(1).max(100),
  player_email: z.string().email().max(255).optional().nullable(),
  discord_username: z.string().trim().max(100).optional().nullable(),
  rank_id: z.coerce.number().int().positive().optional().nullable(),
  status: SignupStatus.default('pending'),
  custom_responses: z.record(z.string(), z.unknown()).optional(),
  evaluator_notes: z.string().max(2000).optional().nullable(),
}).refine(
  data => Boolean(data.player_email) || Boolean(data.discord_username),
  { message: 'Provide an email or a Discord username so the player can be contacted', path: ['player_email'] }
);

router.post('/:trial_session_id/signups/manual', validate(UniTrialParams, 'params'), validate(ManualSignupBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { player_name, player_email, discord_username, rank_id, status, custom_responses, evaluator_notes } = req.body;

  try {
    const trial = await loadManageableTrial(req, res);
    if (!trial) return;

    const result = await req.db.query(
      `INSERT INTO TrialSignup (
        trial_session_id, player_name, player_email, discord_username,
        preferred_contact, custom_responses, status, rank_id,
        evaluator_notes, evaluated_by, evaluated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING signup_id`,
      [
        trial_session_id,
        player_name,
        player_email ? player_email.toLowerCase().trim() : null,
        discord_username || null,
        discord_username ? 'discord' : 'email',
        custom_responses ? JSON.stringify(custom_responses) : '{}',
        status,
        rank_id || null,
        evaluator_notes || null,
        evaluator_notes ? req.session.userId : null,
        evaluator_notes ? new Date() : null,
      ]
    );

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.ADD_SIGNUP, TARGET_TYPES.SIGNUP, result.rows[0].signup_id, {
      player_name,
      trial_title: trial.title,
      manual: true,
    });

    logger.info('committee.trial.manual_signup_created', ctx(req, {
      event: 'committee.trial.manual_signup_created',
      uniId: uni_id,
      trialSessionId: trial_session_id,
      signupId: result.rows[0].signup_id,
    }));

    res.status(201).json({ success: true, signup_id: result.rows[0].signup_id });
  } catch (error) {
    if (error.code === UNIQUE_VIOLATION) {
      return res.status(409).json({ error: 'A player with this email is already signed up for this trial' });
    }
    logger.error('committee.trial.manual_signup_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to create manual signup' });
  }
});

/**
 * GET /:uni_id/trials/:trial_session_id/discord-roles
 * Roles in the trial's Discord server, used to filter the member picker.
 */
router.get('/:trial_session_id/discord-roles', validate(UniTrialParams, 'params'), async (req, res) => {
  try {
    const trial = await loadManageableTrial(req, res);
    if (!trial) return;
    const guild = await loadTrialGuild(req, res);
    if (!guild) return;

    await guild.roles.fetch().catch(() => null);
    res.json({ roles: listGuildRoles(guild) });
  } catch (error) {
    logger.error('committee.trial.discord_roles_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to load Discord roles' });
  }
});

/**
 * GET /:uni_id/trials/:trial_session_id/discord-members?q=&role_id=
 * Search the trial's Discord server members, flagging anyone already on the trial.
 */
const DiscordMemberQuery = z.object({
  q: z.string().max(100).optional().default(''),
  role_id: DiscordSnowflake.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

router.get('/:trial_session_id/discord-members', validate(UniTrialParams, 'params'), validate(DiscordMemberQuery, 'query'), async (req, res) => {
  const { trial_session_id } = req.params;
  const { q, role_id, limit } = req.query;

  try {
    const trial = await loadManageableTrial(req, res);
    if (!trial) return;
    const guild = await loadTrialGuild(req, res);
    if (!guild) return;

    const members = await loadGuildMembers(guild);
    const { members: matched, total } = filterMembers(members, { query: q, roleId: role_id || null, limit });

    const ids = matched.map(m => m.id);
    const [existing, platformUsers] = await Promise.all([
      req.db.query(
        `SELECT COALESCE(u.discord_id, ts.discord_user_id) AS discord_id
         FROM TrialSignup ts
         LEFT JOIN "User" u ON ts.user_id = u.user_id
         WHERE ts.trial_session_id = $1 AND COALESCE(u.discord_id, ts.discord_user_id) = ANY($2)`,
        [trial_session_id, ids]
      ),
      req.db.query('SELECT discord_id FROM "User" WHERE discord_id = ANY($1)', [ids]),
    ]);
    const onTrial = new Set(existing.rows.map(r => r.discord_id));
    const onPlatform = new Set(platformUsers.rows.map(r => r.discord_id));

    res.json({
      members: matched.map(m => ({ ...m, already_added: onTrial.has(m.id), has_platform_account: onPlatform.has(m.id) })),
      total,
      truncated: total > matched.length,
    });
  } catch (error) {
    logger.error('committee.trial.discord_members_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to load Discord members' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/signups/discord
 * Add one or more Discord server members to a trial. Membership is verified
 * against the guild server-side; members with a platform account are linked to it.
 */
const DiscordSignupBody = z.object({
  discord_user_ids: z.array(DiscordSnowflake).min(1).max(50)
    .refine(ids => new Set(ids).size === ids.length, { message: 'Duplicate Discord users selected' }),
  status: SignupStatus.default('pending'),
  rank_id: z.coerce.number().int().positive().optional().nullable(),
  evaluator_notes: z.string().max(2000).optional().nullable(),
});

router.post('/:trial_session_id/signups/discord', validate(UniTrialParams, 'params'), validate(DiscordSignupBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { discord_user_ids, status, rank_id, evaluator_notes } = req.body;

  try {
    const trial = await loadManageableTrial(req, res);
    if (!trial) return;
    const guild = await loadTrialGuild(req, res);
    if (!guild) return;

    const skipped = [];
    const verified = [];
    for (const id of discord_user_ids) {
      const member = await fetchGuildMember(guild, id);
      if (!member || member.user.bot) skipped.push({ discord_user_id: id, reason: 'not_in_server' });
      else verified.push(serialiseMember(member));
    }

    const ids = verified.map(m => m.id);
    const usersResult = await req.db.query(
      `SELECT user_id, discord_id, display_name, COALESCE(university_email, personal_email) AS email
       FROM "User" WHERE discord_id = ANY($1)`,
      [ids]
    );
    const userByDiscord = new Map(usersResult.rows.map(r => [r.discord_id, r]));

    const added = [];
    const client = await req.db.connect();
    try {
      await client.query('BEGIN');
      for (const member of verified) {
        const user = userByDiscord.get(member.id);
        const existing = await client.query(
          `SELECT 1 FROM TrialSignup
           WHERE trial_session_id = $1 AND (discord_user_id = $2 OR ($3::int IS NOT NULL AND user_id = $3))`,
          [trial_session_id, member.id, user?.user_id ?? null]
        );
        if (existing.rows.length > 0) {
          skipped.push({ discord_user_id: member.id, reason: 'already_added' });
          continue;
        }

        const inserted = await client.query(
          `INSERT INTO TrialSignup (
            trial_session_id, player_name, player_email, user_id, discord_user_id, discord_username,
            preferred_contact, custom_responses, status, rank_id,
            evaluator_notes, evaluated_by, evaluated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, 'discord', '{}', $7, $8, $9, $10, $11)
          ON CONFLICT DO NOTHING
          RETURNING signup_id`,
          [
            trial_session_id,
            (user?.display_name || member.display_name).slice(0, 100),
            user?.email ? user.email.toLowerCase() : null,
            user?.user_id ?? null,
            member.id,
            member.username,
            status,
            rank_id || null,
            evaluator_notes || null,
            evaluator_notes ? req.session.userId : null,
            evaluator_notes ? new Date() : null,
          ]
        );
        if (inserted.rows.length === 0) {
          skipped.push({ discord_user_id: member.id, reason: 'already_added' });
          continue;
        }
        added.push({ signup_id: inserted.rows[0].signup_id, discord_user_id: member.id, player_name: member.display_name });
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    if (added.length > 0) {
      await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.ADD_SIGNUP, TARGET_TYPES.SIGNUP, null, {
        trial_title: trial.title,
        source: 'discord',
        players: added.map(a => a.player_name),
      });
    }

    logger.info('committee.trial.discord_signups_created', ctx(req, {
      event: 'committee.trial.discord_signups_created',
      uniId: uni_id,
      trialSessionId: trial_session_id,
      added: added.length,
      skipped: skipped.length,
    }));

    res.status(201).json({ success: true, added, skipped });
  } catch (error) {
    logger.error('committee.trial.discord_signups_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to add Discord members to the trial' });
  }
});

export default router;
