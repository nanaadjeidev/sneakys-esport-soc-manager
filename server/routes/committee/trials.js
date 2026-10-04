/**
 * Committee Trials Setup & List Routes
 *
 * Trial CRUD, detail, active trial lookup
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { hasPermission, getUserPermissions } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES, sendDiscordAuditLog, trialAuditEmbed } from '../../utils/auditLog.js';

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });
const UniTrialParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  trial_session_id: z.coerce.number().int().positive(),
});
const UniGameParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  game_id: z.coerce.number().int().positive(),
});

const TrialBody = z.object({
  game_id: z.coerce.number().int().positive(),
  title: z.string().min(1).max(200),
  description: z.string().optional().nullable(),
  max_signups: z.coerce.number().int().positive().optional().nullable(),
  signup_deadline: z.string().optional().nullable(),
  custom_fields: z.array(z.any()).optional(),
  auto_accept: z.boolean().optional(),
  custom_role_config: z.record(z.string(), z.any()).optional().nullable(),
  character_role_mappings: z.record(z.string(), z.any()).optional().nullable(),
  template_id: z.coerce.number().int().positive().optional().nullable(),
  create_discord_scheduled_event: z.boolean().optional(),
});

const TrialUpdateBody = TrialBody.partial();

/**
 * GET /:uni_id/trials
 * Get all trials for the university
 */
router.get('/', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const permissions = await getUserPermissions(req.db, req.session.userId, parseInt(uni_id));
    if (!permissions || permissions.length === 0) return res.status(403).json({ error: 'Committee membership required' });

    const result = await req.db.query(
      `SELECT
        ts.trial_session_id, ts.game_id, g.game_name, u.url_slug, ts.title, ts.description, ts.status,
        ts.max_signups, ts.signup_deadline, ts.created_at, ts.started_at, ts.closed_at,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id) as signup_count,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id AND status = 'pending') as pending_count,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id AND status = 'accepted') as accepted_count,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id AND status = 'rejected') as rejected_count
      FROM TrialSession ts
      JOIN Game g ON ts.game_id = g.game_id
      JOIN University u ON ts.uni_id = u.uni_id
      WHERE ts.uni_id = $1 AND (ts.is_demo IS NULL OR ts.is_demo = FALSE)
      ORDER BY ts.created_at DESC`,
      [uni_id]
    );

    const trialsWithPermissions = await Promise.all(result.rows.map(async trial => ({
      ...trial,
      can_manage: await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id)
    })));

    res.json({ trials: trialsWithPermissions });
  } catch (error) {
    logger.error('committee.trial.fetch_failed', ctx(req, { event: 'committee.trial.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch trials' });
  }
});

/**
 * GET /:uni_id/trials/:game_id/active
 * Get the active trial for a specific game
 */
router.get('/:game_id/active', validate(UniGameParams, 'params'), async (req, res) => {
  const { uni_id, game_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', parseInt(game_id));
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions for this game' });

    const result = await req.db.query(
      `SELECT
        ts.trial_session_id, ts.uni_id, ts.game_id, g.game_name, u.url_slug, ts.title, ts.description,
        ts.status, ts.max_signups, ts.signup_deadline, ts.created_at, ts.started_at, ts.custom_fields, ts.custom_role_config,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id) as signup_count
      FROM TrialSession ts
      JOIN Game g ON ts.game_id = g.game_id
      JOIN University u ON ts.uni_id = u.uni_id
      WHERE ts.uni_id = $1 AND ts.game_id = $2 AND ts.status != 'closed'
        AND (ts.is_demo IS NULL OR ts.is_demo = FALSE)
      ORDER BY ts.created_at DESC LIMIT 1`,
      [uni_id, game_id]
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'No active trial found for this game' });

    const trial = result.rows[0];
    trial.public_url = `/university/${trial.url_slug}/${trial.game_name.toLowerCase().replace(/\s+/g, '-')}/trials`;
    res.json({ trial });
  } catch (error) {
    logger.error('committee.trial.fetch_active_failed', ctx(req, { event: 'committee.trial.fetch_active_failed', uniId: uni_id, gameId: game_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch trial' });
  }
});

/**
 * POST /:uni_id/trials
 * Create a new trial session
 */
router.post('/', validate(UniIdParams, 'params'), validate(TrialBody), async (req, res) => {
  const { uni_id } = req.params;
  const { game_id, title, description, max_signups, signup_deadline, custom_fields, auto_accept, custom_role_config, character_role_mappings, template_id, create_discord_scheduled_event } = req.body;

  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  if (create_discord_scheduled_event && !signup_deadline) return res.status(400).json({ error: 'signup_deadline is required when creating a Discord scheduled event' });

  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', parseInt(game_id));
    if (!canManage) return res.status(403).json({ error: 'You do not have permission to manage trials for this game' });

    const gameInfo = await req.db.query('SELECT game_name, team_size FROM Game WHERE game_id = $1', [game_id]);
    if (gameInfo.rows.length === 0) return res.status(400).json({ error: 'Invalid game selected' });
    const game = gameInfo.rows[0];

    if (custom_role_config && typeof custom_role_config === 'object') {
      const totalSlots = Object.values(custom_role_config).reduce((sum, role) => {
        const count = typeof role === 'number' ? role : (role.count || 0);
        return sum + count;
      }, 0);
      if (totalSlots > game.team_size) return res.status(400).json({ error: `Team composition exceeds maximum team size for ${game.game_name} (max ${game.team_size} players)` });
    }

    const uniPremiumRes = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
    if (!uniPremiumRes.rows[0]?.is_premium) {
      const activeCount = await req.db.query(`SELECT COUNT(*) FROM TrialSession WHERE uni_id = $1 AND status != 'closed' AND (is_demo IS NULL OR is_demo = FALSE)`, [uni_id]);
      if (parseInt(activeCount.rows[0].count) >= 1) return res.status(403).json({ premium_required: true, message: 'Free universities can only run one active trial at a time.' });
    }

    const existingTrial = await req.db.query(`SELECT trial_session_id FROM TrialSession WHERE uni_id = $1 AND game_id = $2 AND status != 'closed' AND (is_demo IS NULL OR is_demo = FALSE)`, [uni_id, game_id]);
    if (existingTrial.rows.length > 0) return res.status(400).json({ error: 'Active trial already exists' });

    const result = await req.db.query(
      `INSERT INTO TrialSession (
        uni_id, game_id, title, description, max_signups, signup_deadline, created_by, status, custom_fields, auto_accept, custom_role_config, template_id, character_role_mappings
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'open', $8, $9, $10, $11, $12)
      RETURNING *, (SELECT url_slug FROM University WHERE uni_id = $1) as url_slug,
                  (SELECT game_name FROM Game WHERE game_id = $2) as game_name`,
      [uni_id, game_id, title.trim(), description?.trim() || null, max_signups || null, signup_deadline || null, req.session.userId,
       custom_fields ? JSON.stringify(custom_fields) : '[]', auto_accept || false,
       custom_role_config ? JSON.stringify(custom_role_config) : null, template_id || null,
       character_role_mappings && Object.keys(character_role_mappings).length > 0 ? JSON.stringify(character_role_mappings) : null]
    );

    const trial = result.rows[0];
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.CREATE_TRIAL, TARGET_TYPES.TRIAL, trial.trial_session_id, { title, game_id });
    trial.public_url = `/university/${trial.url_slug}/${trial.game_name.toLowerCase().replace(/\s+/g, '-')}/trials`;
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id), trialAuditEmbed('Trial Created', { trialName: trial.title, gameName: trial.game_name }));

    if (create_discord_scheduled_event) {
      try {
        const uniRow = await req.db.query('SELECT discord_guild_id FROM university WHERE uni_id = $1', [uni_id]);
        const guildId = uniRow.rows[0]?.discord_guild_id;
        if (guildId) {
          const guild = req.app.locals.discordBot?.client?.guilds?.cache?.get(guildId);
          if (guild) {
            const startTime = new Date(signup_deadline);
            if (startTime > new Date()) {
              const evt = await guild.scheduledEvents.create({ name: title, scheduledStartTime: startTime, entityType: 3, entityMetadata: { location: 'TBA' }, privacyLevel: 2 });
              await req.db.query('UPDATE TrialSession SET discord_event_id=$1, discord_event_sync=TRUE WHERE trial_session_id=$2', [evt.id, trial.trial_session_id]);
            }
          }
        }
      } catch (discordErr) { logger.warn('committee.trial.discord_event_failed', ctx(req, { error: discordErr.message })); }
    }

    logger.info('committee.trial.session_created', ctx(req, { event: 'committee.trial.session_created', uniId: uni_id, sessionId: trial.trial_session_id, gameId: game_id }));
    res.status(201).json({ success: true, trial_session_id: trial.trial_session_id, public_url: trial.public_url, message: 'Trial created successfully' });
  } catch (error) {
    logger.error('committee.trial.create_failed', ctx(req, { event: 'committee.trial.create_failed', uniId: uni_id, gameId: game_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create trial' });
  }
});

/**
 * PUT /:uni_id/trials/:trial_session_id
 */
router.put('/:trial_session_id', validate(UniTrialParams, 'params'), validate(TrialUpdateBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { title, description, max_signups, signup_deadline, custom_role_config, custom_fields, character_role_mappings } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialCheck = await req.db.query('SELECT game_id, status FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const { game_id, status } = trialCheck.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    if (custom_role_config && typeof custom_role_config === 'object') {
      const gameInfo = await req.db.query('SELECT team_size FROM Game WHERE game_id = $1', [game_id]);
      if (gameInfo.rows.length > 0) {
        const totalSlots = Object.values(custom_role_config).reduce((sum, role) => {
          const count = typeof role === 'number' ? role : (role.count || 0);
          return sum + count;
        }, 0);
        if (totalSlots > gameInfo.rows[0].team_size) return res.status(400).json({ error: `Composition exceeds team size (max ${gameInfo.rows[0].team_size})` });
      }
    }

    const result = await req.db.query(
      `UPDATE TrialSession SET title = $1, description = $2, max_signups = $3, signup_deadline = $4, custom_role_config = $5, custom_fields = $6, character_role_mappings = $7
       WHERE trial_session_id = $8 AND uni_id = $9 RETURNING *`,
      [title.trim(), description?.trim() || null, max_signups || null, signup_deadline || null,
       custom_role_config ? JSON.stringify(custom_role_config) : null, custom_fields ? JSON.stringify(custom_fields) : '[]',
       character_role_mappings && Object.keys(character_role_mappings).length > 0 ? JSON.stringify(character_role_mappings) : null,
       trial_session_id, uni_id]
    );

    logger.info('committee.trial.updated', ctx(req, { event: 'committee.trial.updated', uniId: uni_id, trialId: trial_session_id, title: title.trim() }));
    res.json({ trial: result.rows[0], message: 'Trial updated successfully' });
  } catch (error) {
    logger.error('committee.trial.update_failed', ctx(req, { event: 'committee.trial.update_failed', uniId: uni_id, trialId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update trial' });
  }
});

/**
 * GET /:uni_id/trials/:trial_session_id/detail
 */
router.get('/:trial_session_id/detail', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const result = await req.db.query(
      `SELECT ts.*, g.game_name, g.team_size, g.role_config
       FROM TrialSession ts JOIN Game g ON g.game_id = ts.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`, [trial_session_id, uni_id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const trial = result.rows[0];
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) return res.status(403).json({ error: 'Permission denied' });
    res.json({ trial });
  } catch (error) {
    logger.error('committee.trial.detail_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to fetch trial detail' });
  }
});

/**
 * DELETE /:uni_id/trials/:trial_session_id
 * Hard-delete a trial session and all associated data.
 * Only the trial's game manager (manage_teams permission) may do this.
 * Active (in_progress) trials cannot be deleted - close them first.
 */
router.delete('/:trial_session_id', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  const client = await req.db.connect();
  try {
    const trialRes = await client.query(
      'SELECT game_id, status, title, is_demo FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );
    if (trialRes.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const trial = trialRes.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    if (trial.status === 'in_progress' && !trial.is_demo) {
      return res.status(400).json({ error: 'Cannot delete an active trial. Close it first.' });
    }

    await client.query('BEGIN');
    // TrialSignup, TrialLobbyState, and trial_observer_token all have ON DELETE CASCADE,
    // so deleting the parent row cascades automatically.
    await client.query('DELETE FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    await client.query('COMMIT');

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.DELETE_TRIAL, TARGET_TYPES.TRIAL, parseInt(trial_session_id), { title: trial.title });
    logger.info('committee.trial.deleted', ctx(req, { event: 'committee.trial.deleted', uniId: uni_id, trialId: trial_session_id }));

    res.json({ success: true });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('committee.trial.delete_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to delete trial' });
  } finally {
    client.release();
  }
});

export default router;
