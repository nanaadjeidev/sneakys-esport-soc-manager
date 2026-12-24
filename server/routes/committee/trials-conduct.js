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
  discord_guild_id: z.string().max(30).optional().nullable(),
  discord_category_id: z.string().max(30).optional().nullable(),
  discord_staging_voice_id: z.string().max(30).optional().nullable(),
  discord_announcements_channel_id: z.string().max(30).optional().nullable(),
  lobby_mode: z.boolean().optional(),
  metrics_config: z.array(z.any()).optional(),
});

const RankingsBody = z.object({
  rankings: z.array(z.object({
    signup_id: z.coerce.number().int().positive(),
    rank: z.coerce.number().int(),
  })),
});

/**
 * POST /:uni_id/trials/:trial_session_id/start
 * Move trial from 'open' to 'in_progress' and initialise first lobbies
 */
router.post('/:trial_session_id/start', validate(UniTrialParams, 'params'), validate(TrialStartBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const {
    lobby_count = 1,
    max_rounds = null,
    match_mode = null,
    rank_bias = 50,
    metric_weight = null,
    discord_guild_id,
    discord_category_id,
    discord_staging_voice_id,
    discord_announcements_channel_id,
    lobby_mode = false,
    metrics_config = [],
  } = req.body;

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const trialCheck = await req.db.query(
      `SELECT ts.status, ts.game_id, ts.is_demo, g.game_name, u.uni_name, u.url_slug
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       JOIN University u ON ts.uni_id = u.uni_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const { status, game_id, is_demo, game_name, uni_name, url_slug } = trialCheck.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    if (status !== 'open') return res.status(400).json({ error: `Cannot start trial in ${status} state` });

    const signupsRes = is_demo ? { rows: [] } : await req.db.query(
      'SELECT signup_id, user_id FROM TrialSignup WHERE trial_session_id = $1 AND status = \'accepted\'',
      [trial_session_id]
    );

    if (!is_demo && signupsRes.rows.length === 0) {
      return res.status(400).json({ error: 'No accepted signups found. Cannot start trial without players.' });
    }

    await req.db.query(
      `UPDATE TrialSession
       SET status = 'in_progress',
           started_at = CURRENT_TIMESTAMP,
           started_by = $1,
           lobby_count = $2,
           max_rounds = $3,
           match_mode = $4,
           rank_bias = $5,
           metric_weight = $6,
           discord_guild_id = $7,
           discord_category_id = $8,
           discord_staging_voice_id = $9,
           discord_announcements_channel_id = $10,
           lobby_mode = $11,
           current_round = 1
       WHERE trial_session_id = $12`,
      [req.session.userId, lobby_count, max_rounds, match_mode, rank_bias, metric_weight,
       // Demo sessions never touch Discord, so no channel config is stored for them
       ...(is_demo
         ? [null, null, null, null]
         : [discord_guild_id || null, discord_category_id || null, discord_staging_voice_id || null, discord_announcements_channel_id || null]),
       lobby_mode, trial_session_id]
    );

    // Notifications logic - fire-and-forget, must catch to avoid unhandled rejection crashing process
    // Skipped for demo sessions: no real players to notify.
    if (is_demo) {
      await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.START_TRIAL, TARGET_TYPES.TRIAL, parseInt(trial_session_id), { lobby_count, lobby_mode, is_demo: true });
      const seedWeight = metric_weight != null ? metric_weight : 50;
      await req.db.query(
        `INSERT INTO TrialLobbyState (trial_session_id, lobbies, current_round, metrics_config, metric_weight)
         VALUES ($1, '[]'::jsonb, 1, $2, $3)
         ON CONFLICT (trial_session_id) DO UPDATE SET
           metrics_config = EXCLUDED.metrics_config,
           metric_weight = EXCLUDED.metric_weight,
           updated_at = CURRENT_TIMESTAMP`,
        [trial_session_id, JSON.stringify(metrics_config), seedWeight]
      );
      return res.json({ success: true, message: 'Demo trial started' });
    }

    (async () => {
      try {
        const trialUrl = url_slug ? `/university/${url_slug}/trials` : '/dashboard';
        const notifTitle = `${game_name} trials are starting!`;
        const notifBody  = `${uni_name} ${game_name} trials are now underway - good luck!`;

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
                content: `**${game_name} Trials are starting!**\nLobbies are being formed. Check the trial page for your assignment: ${process.env.PLATFORM_URL || ''}${trialUrl}`
              });
            }
          } catch (err) { logger.warn('committee.trial.start.discord_announce_failed', { error: err.message }); }
        }
      } catch (err) {
        logger.error('committee.trial.start.notifications_failed', ctx(req, { event: 'committee.trial.start.notifications_failed', error: err.message }));
      }
    })();

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId, ACTION_TYPES.START_TRIAL, TARGET_TYPES.TRIAL, parseInt(trial_session_id), { lobby_count, lobby_mode });
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id), trialAuditEmbed('Trial Started', { trialName: trialCheck.rows[0].title, gameName: game_name }))
      .catch(err => logger.error('committee.trial.start.audit_log_failed', { error: err.message }));

    // Seed TrialLobbyState with metrics config and default weight so TrialsPage picks it up immediately
    {
      const seedWeight = metric_weight != null ? metric_weight : 50;
      await req.db.query(
        `INSERT INTO TrialLobbyState (trial_session_id, lobbies, current_round, metrics_config, metric_weight)
         VALUES ($1, '[]'::jsonb, 1, $2, $3)
         ON CONFLICT (trial_session_id) DO UPDATE SET
           metrics_config = EXCLUDED.metrics_config,
           metric_weight = EXCLUDED.metric_weight,
           updated_at = CURRENT_TIMESTAMP`,
        [trial_session_id, JSON.stringify(metrics_config), seedWeight]
      );
    }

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
 * GET /:uni_id/trials/:trial_session_id/pre-trial
 * Return everything the PreTrialPage needs to render:
 *   - trial metadata
 *   - accepted/pending signups enriched with characters and rank icons
 *   - teamSize from the game
 *   - templateSettings (numeric metric fields + metric_weight)
 *   - discordConfig (uni guild/channel defaults)
 *
 * The `seeding` field on each signup is initial_seeding - the committee's 1-10
 * score that is never overwritten by TrueSkill. Falls back to rating when
 * initial_seeding is not yet set (fresh signup that hasn't been rated).
 */
router.get('/:trial_session_id/pre-trial', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    // --- Fetch trial + game info ---
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.title, ts.status, ts.game_id, ts.template_id,
              ts.custom_fields, ts.metric_weight, ts.custom_role_config,
              ts.is_demo, ts.demo_players,
              g.game_name, g.team_size, g.role_config
       FROM TrialSession ts
       JOIN Game g ON g.game_id = ts.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );
    if (trialResult.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });
    const trialRow = trialResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialRow.game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    // --- For demo sessions, serve synthetic players from demo_players JSONB ---
    if (trialRow.is_demo) {
      const demoPlayers = Array.isArray(trialRow.demo_players) ? trialRow.demo_players : [];
      const signups = demoPlayers.map(p => ({
        signup_id: p.id,
        player_name: p.name,
        in_game_name: p.name,
        current_rank: p.rank,
        roles: (p.roles || []).join(', '),
        seeding: null,
        pre_trial_rank: null,
        mains: [],
        signed_up_at: new Date().toISOString(),
        gameRank: null,
      }));

      const parseJson = (raw, fallback) => {
        if (raw == null) return fallback;
        if (typeof raw === 'string') { try { return JSON.parse(raw) ?? fallback; } catch { return fallback; } }
        return raw;
      };
      const customRoleConfig = parseJson(trialRow.custom_role_config, {});
      const fallbackRoleConfig = parseJson(trialRow.role_config, {});
      const roleConfig = Object.keys(customRoleConfig).length > 0 ? customRoleConfig : fallbackRoleConfig;
      const roleNames = Object.keys(roleConfig);

      const discordResult = await req.db.query(
        `SELECT discord_guild_id FROM University WHERE uni_id = $1`, [uni_id]
      );
      const discordConfig = discordResult.rows[0]?.discord_guild_id ? {
        guildId: discordResult.rows[0].discord_guild_id,
        defaultGuildId: null, defaultCategoryId: '', defaultStagingVoiceId: '', defaultAnnouncementsId: '',
      } : null;

      // Read metrics from the source template if one was attached to this demo
      let demoTemplateSettings = { metrics: [], metric_weight: 50 };
      if (trialRow.template_id) {
        const tmplResult = await req.db.query(
          'SELECT settings FROM TrialTemplate WHERE template_id = $1',
          [trialRow.template_id]
        );
        if (tmplResult.rows.length > 0) {
          const tmplSettings = parseJson(tmplResult.rows[0].settings, {});
          const settingMetrics = Array.isArray(tmplSettings.metrics) ? tmplSettings.metrics : [];
          demoTemplateSettings = {
            metrics: settingMetrics,
            metric_weight: tmplSettings.metric_weight ?? 50,
          };
        }
      }

      return res.json({
        trial: {
          trial_session_id: trialRow.trial_session_id,
          title: trialRow.title,
          status: trialRow.status,
          game_id: trialRow.game_id,
          game_name: trialRow.game_name,
          is_demo: true,
        },
        teamSize: trialRow.team_size,
        roleNames,
        hasPrimaryRank: false,
        templateSettings: demoTemplateSettings,
        discordConfig,
        signups,
      });
    }

    // --- Accepted/pending signups with rank join ---
    const signupsResult = await req.db.query(
      `SELECT s.signup_id, s.player_name, s.custom_responses, s.rank_id, s.signed_up_at,
              s.pre_trial_rank, s.rating, s.initial_seeding,
              gr.rank_name, gr.rank_tier, gr.icon_url AS rank_icon_url, gr.rank_order
       FROM TrialSignup s
       LEFT JOIN GameRank gr ON s.rank_id = gr.rank_id
       WHERE s.trial_session_id = $1
         AND s.status IN ('accepted', 'pending')
         AND (s.no_show IS NULL OR s.no_show = FALSE)
       ORDER BY
         CASE WHEN s.pre_trial_rank IS NOT NULL THEN 0 ELSE 1 END,
         s.pre_trial_rank NULLS LAST,
         s.initial_seeding DESC NULLS LAST,
         s.rating DESC NULLS LAST,
         s.signed_up_at ASC`,
      [trial_session_id]
    );

    // --- Character lookup for main enrichment ---
    const charsResult = await req.db.query(
      `SELECT character_id, character_name, icon_url, icon_main_url
       FROM GameCharacter WHERE game_id = $1 AND is_active = TRUE`,
      [trialRow.game_id]
    );
    const charMap = new Map(charsResult.rows.map(r => [r.character_id, r]));

    // --- Parse custom_fields to find role_selector and character fields ---
    const parseJson = (raw, fallback) => {
      if (raw == null) return fallback;
      if (typeof raw === 'string') { try { return JSON.parse(raw) ?? fallback; } catch { return fallback; } }
      return raw;
    };
    const customFields = parseJson(trialRow.custom_fields, []);
    const hasPrimaryRank = customFields.some(f => f.type === 'rank_selector' && f.isPrimaryRank === true);
    const roleSelectorIds = customFields.filter(f => f.type === 'role_selector').map(f => f.field_id);
    const charSelectorIds = customFields.filter(f => f.type === 'multiselect_characters').map(f => f.field_id);
    const metricFields = customFields.filter(f => f.type === 'number');

    // --- Enrich signups ---
    const signups = signupsResult.rows.map(row => {
      const cr = parseJson(row.custom_responses, {});

      // in_game_name
      const in_game_name = cr.in_game_name || row.player_name;

      // current_rank (text label from GameRank, or stored free-text, or 'Unranked')
      const current_rank = row.rank_tier
        ? `${row.rank_name} ${row.rank_tier}`.trim()
        : row.rank_name || cr.current_rank || 'Unranked';

      // roles from role_selector fields
      let roleValues = [];
      for (const fid of roleSelectorIds) {
        const v = cr[fid];
        if (Array.isArray(v) && v.length > 0) { roleValues = v.filter(r => typeof r === 'string'); break; }
        if (v && typeof v === 'string') { roleValues = [v]; break; }
      }
      // legacy fallback
      if (roleValues.length === 0 && cr.roles_positions) {
        roleValues = typeof cr.roles_positions === 'string'
          ? cr.roles_positions.split(',').map(r => r.trim())
          : Array.isArray(cr.roles_positions) ? cr.roles_positions : [];
      }
      const roles = roleValues.filter(r => r && r.trim()).join(', ');

      // mains from character fields
      let charIds = [];
      let mainCharId = null;
      for (const fid of charSelectorIds) {
        const sel = cr[fid];
        if (sel?.character_ids && Array.isArray(sel.character_ids)) {
          charIds = sel.character_ids;
          mainCharId = sel.main_character_id ?? null;
          break;
        }
      }
      if (charIds.length === 0 && cr.main_characters?.character_ids) {
        charIds = cr.main_characters.character_ids;
        mainCharId = cr.main_characters.main_character_id ?? null;
      }
      const mains = charIds
        .map(id => charMap.get(parseInt(id)))
        .filter(Boolean)
        .map((char, idx) => ({
          id: String(charIds[idx]),
          name: char.character_name,
          icon: char.icon_url || '',
          icon_main: char.icon_main_url || '',
        }));

      // gameRank
      const gameRank = row.rank_id ? {
        rank_id: row.rank_id,
        rank_name: row.rank_name,
        rank_tier: row.rank_tier || null,
        icon_url: row.rank_icon_url || null,
        display_name: row.rank_tier
          ? `${row.rank_name} ${row.rank_tier}`.trim()
          : row.rank_name,
      } : null;

      // seeding: prefer initial_seeding (never overwritten by TrueSkill);
      // fall back to rating only if initial_seeding is not set yet
      const rawSeeding = row.initial_seeding ?? row.rating;
      const seeding = rawSeeding != null ? parseFloat(rawSeeding) : null;

      return {
        signup_id: row.signup_id,
        player_name: row.player_name,
        in_game_name,
        current_rank,
        roles,
        seeding,
        pre_trial_rank: row.pre_trial_rank,
        mains,
        signed_up_at: row.signed_up_at,
        gameRank,
      };
    });

    // --- templateSettings: numeric metric fields and saved metric_weight ---
    let templateSettings = { metrics: [], metric_weight: trialRow.metric_weight ?? 50 };
    if (trialRow.template_id && metricFields.length === 0) {
      // If the trial's own custom_fields have no metric fields, check the source template settings first.
      const tmplResult = await req.db.query(
        'SELECT custom_fields, settings FROM TrialTemplate WHERE template_id = $1',
        [trialRow.template_id]
      );
      if (tmplResult.rows.length > 0) {
        const tmplFields = parseJson(tmplResult.rows[0].custom_fields, []);
        const tmplSettings = parseJson(tmplResult.rows[0].settings, {});
        const settingMetrics = Array.isArray(tmplSettings.metrics) ? tmplSettings.metrics : [];
        templateSettings.metrics = settingMetrics.length > 0
          ? settingMetrics
          : tmplFields.filter(f => f.type === 'number');
        if (trialRow.metric_weight == null) {
          templateSettings.metric_weight = tmplSettings.metric_weight ?? 50;
        }
      }
    } else {
      templateSettings.metrics = metricFields;
    }

    // --- discordConfig: university guild + channel defaults ---
    const uniResult = await req.db.query(
      `SELECT discord_guild_id, discord_default_guild_id, discord_default_category_id,
              discord_staging_voice_id, discord_announcements_channel_id
       FROM University WHERE uni_id = $1`,
      [uni_id]
    );
    const uniRow = uniResult.rows[0];
    const discordConfig = uniRow?.discord_guild_id ? {
      guildId: uniRow.discord_guild_id,
      defaultGuildId: uniRow.discord_default_guild_id || null,
      defaultCategoryId: uniRow.discord_default_category_id || '',
      defaultStagingVoiceId: uniRow.discord_staging_voice_id || '',
      defaultAnnouncementsId: uniRow.discord_announcements_channel_id || '',
    } : null;

    logger.info('committee.trial.pre_trial_loaded', ctx(req, {
      event: 'committee.trial.pre_trial_loaded',
      uniId: uni_id,
      trialId: trial_session_id,
      signupCount: signups.length,
    }));

    const trialRoleConfig = parseJson(trialRow.custom_role_config, {});
    const roleNames = Object.keys(trialRoleConfig);

    res.json({
      trial: {
        trial_session_id: trialRow.trial_session_id,
        title: trialRow.title,
        status: trialRow.status,
        game_id: trialRow.game_id,
        game_name: trialRow.game_name,
      },
      teamSize: trialRow.team_size,
      roleNames,
      hasPrimaryRank,
      templateSettings,
      discordConfig,
      signups,
    });
  } catch (error) {
    logger.error('committee.trial.pre_trial_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to load pre-trial data' });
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
    const trialCheck = await req.db.query('SELECT game_id, is_demo, demo_players FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialCheck.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    if (trialCheck.rows[0].is_demo) {
      const demoPlayers = (trialCheck.rows[0].demo_players || []).map((p, i) => ({
        signup_id: p.id,
        player_name: p.name,
        pre_trial_rank: i + 1,
        rating: null,
        username: null,
        avatar_url: null,
      }));
      return res.json({ signups: demoPlayers });
    }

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
    const trialCheck = await req.db.query('SELECT game_id, is_demo FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2', [trial_session_id, uni_id]);
    if (trialCheck.rows.length === 0) return res.status(404).json({ error: 'Trial not found' });

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trialCheck.rows[0].game_id);
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    if (trialCheck.rows[0].is_demo) {
      return res.json({ success: true });
    }

    const client = await req.db.connect();
    try {
      await client.query('BEGIN');
      for (const { signup_id, rank } of rankings) {
        await client.query(
          'UPDATE TrialSignup SET pre_trial_rank = $1 WHERE signup_id = $2 AND trial_session_id = $3',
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
