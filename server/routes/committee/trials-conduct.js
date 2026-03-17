/**
 * Committee Trials Lifecycle & Conduct Routes
 *
 * Trial start, close, rankings, status management
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES, sendDiscordAuditLog, trialAuditEmbed } from '../../utils/auditLog.js';
import { sendPushToUser } from '../../utils/push.js';
import { sendDiscordDMToUser } from '../../utils/discordDm.js';

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniTrialParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  trial_session_id: z.coerce.number().int().positive(),
});

const TrialStartBody = z.object({
  lobby_count: z.coerce.number().int().min(1).max(8).optional(),
  max_rounds: z.coerce.number().int().min(1).max(100).optional().nullable(),
  match_mode: z.string().max(50).optional().nullable(),
  rank_bias: z.coerce.number().int().min(0).max(100).optional(),
  metric_weight: z.coerce.number().int().optional().nullable(),
  discord_category_id: z.string().max(30).optional().nullable(),
  discord_staging_voice_id: z.string().max(30).optional().nullable(),
  discord_announcements_channel_id: z.string().max(30).optional().nullable(),
  lobby_mode: z.boolean().optional(),
});

const RankingsBody = z.object({
  rankings: z.array(z.object({
    signup_id: z.coerce.number().int().positive(),
    rank: z.coerce.number().int(),
  })),
});

/**
 * POST /:uni_id/trials/:trial_session_id/start
 * Move trial from 'open' to 'in_progress' and initialize first lobbies
 */
router.post('/:trial_session_id/start', validate(UniTrialParams, 'params'), validate(TrialStartBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const {
    lobby_count = 1,
    max_rounds = null,
    match_mode = null,
    rank_bias = 50,
    metric_weight = null,
    discord_category_id,
    discord_staging_voice_id,
    discord_announcements_channel_id,
    lobby_mode = false
  } = req.body;

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const trialCheck = await req.db.query(
      `SELECT ts.status, ts.game_id, g.game_name, u.uni_name, u.url_slug
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       JOIN University u ON ts.uni_id = u.uni_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const { status, game_id, game_name, uni_name, url_slug } = trialCheck.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    if (status !== 'open') return res.status(400).json({ error: `Cannot start trial in ${status} state` });

    const signupsRes = await req.db.query(
      'SELECT signup_id, user_id FROM TrialSignup WHERE trial_session_id = $1 AND status = \'accepted\'',
      [trial_session_id]
    );

    if (signupsRes.rows.length === 0) {
      return res.status(400).json({ error: 'No accepted signups found. Cannot start trial without players.' });
    }

    await req.db.query(
      `UPDATE TrialSession
       SET status = 'in_progress',
           started_at = CURRENT_TIMESTAMP,
           lobby_count = $1,
           max_rounds = $2,
           match_mode = $3,
           rank_bias = $4,
           metric_weight = $5,
           discord_category_id = $6,
           discord_staging_voice_id = $7,
           discord_announcements_channel_id = $8,
           lobby_mode = $9,
           current_round = 1
       WHERE trial_session_id = $10`,
      [lobby_count, max_rounds, match_mode, rank_bias, metric_weight,
       discord_category_id || null, discord_staging_voice_id || null, discord_announcements_channel_id || null,
       lobby_mode, trial_session_id]
    );

    // Notifications logic
    (() => {
      (async () => {
        const trialUrl = url_slug ? `/university/${url_slug}/trials` : '/dashboard';
        const notifTitle = `${game_name} trials are starting!`;
        const notifBody  = `${uni_name} ${game_name} trials are now underway — good luck!`;

        const botClient = req.app.locals.discordBot?.client;
        const userIds = signupsRes.rows.map(r => r.user_id);
        if (userIds.length > 0) {
          await req.db.query(
            `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
             SELECT v.user_id, $2, 'trial_updates', $3, $4, $5
             FROM UNNEST($1::int[]) AS v(user_id)`,
            [userIds, parseInt(uni_id), notifTitle, notifBody, trialUrl]
          );
        }
        for (const { user_id } of signupsRes.rows) {
          sendPushToUser(req.db, user_id, { title: notifTitle, body: notifBody, url: trialUrl }, 'trial_updates');
          sendDiscordDMToUser(req.db, botClient, user_id, { title: notifTitle, body: notifBody, url: `${process.env.PLATFORM_URL || ''}${trialUrl}` }, 'trial_updates');
        }

        // Discord announcement
        if (discord_announcements_channel_id) {
          try {
            const channel = await botClient?.channels?.fetch(discord_announcements_channel_id);
            if (channel?.isTextBased()) {
              await channel.send({
                content: `🚀 **${game_name} Trials are starting!**\nLobbies are being formed. Check the trial page for your assignment: ${process.env.PLATFORM_URL || ''}${trialUrl}`
              });
            }
          } catch (err) { console.warn('[committee/start] Discord announcement failed:', err.message); }
        }
      })();
    })();

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.START_TRIAL, TARGET_TYPES.TRIAL, parseInt(trial_session_id), { lobby_count, lobby_mode });
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id), trialAuditEmbed('Trial Started', { trialName: trialCheck.rows[0].title, gameName }));

    res.json({ success: true, message: 'Trial started successfully' });
  } catch (error) {
    logger.error('committee.trial.start_failed', ctx(req, { event: 'committee.trial.start_failed', uniId: uni_id, trialId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to start trial' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/close
 * Close trial session and mark as 'closed'
 */
router.post('/:trial_session_id/close', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialCheck = await req.db.query(
      'SELECT game_id, title FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialCheck.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    await req.db.query(
      'UPDATE TrialSession SET status = \'closed\', closed_at = CURRENT_TIMESTAMP WHERE trial_session_id = $1',
      [trial_session_id]
    );

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.CLOSE_TRIAL, TARGET_TYPES.TRIAL, parseInt(trial_session_id), {});
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id), trialAuditEmbed('Trial Closed', { trialName: trialCheck.rows[0].title }));

    res.json({ success: true, message: 'Trial closed successfully' });
  } catch (error) {
    logger.error('committee.trial.close_failed', ctx(req, { event: 'committee.trial.close_failed', uniId: uni_id, trialId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to close trial' });
  }
});

/**
 * GET /:uni_id/trials/:trial_session_id/rankings
 * Get ranked accepted signups for TrueSkill seed or review
 */
router.get('/:trial_session_id/rankings', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialCheck = await req.db.query('SELECT game_id FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialCheck.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const result = await req.db.query(
      `SELECT ts.signup_id, ts.user_id, ts.player_name, ts.pre_trial_rank, ts.rating, u.username, u.avatar_url
       FROM TrialSignup ts
       LEFT JOIN "User" u ON ts.user_id = u.user_id
       WHERE ts.trial_session_id = $1 AND ts.status = 'accepted'
       ORDER BY ts.pre_trial_rank ASC NULLS LAST, ts.rating DESC`,
      [trial_session_id]
    );

    res.json({ signups: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch rankings' });
  }
});

/**
 * PUT /:uni_id/trials/:trial_session_id/rankings
 * Update player manual rankings
 */
router.put('/:trial_session_id/rankings', validate(UniTrialParams, 'params'), validate(RankingsBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { rankings } = req.body;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const trialCheck = await req.db.query('SELECT game_id FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialCheck.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const client = await req.db.connect();
    try {
      await client.query('BEGIN');
      for (const { signup_id, rank } of rankings) {
        await client.query(
          'UPDATE TrialSignup SET rank = $1 WHERE signup_id = $2 AND trial_session_id = $3',
          [rank, signup_id, trial_session_id]
        );
      }
      await client.query('COMMIT');
    } catch (err) { await client.query('ROLLBACK'); throw err; }
    finally { client.release(); }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update rankings' });
  }
});

export default router;
