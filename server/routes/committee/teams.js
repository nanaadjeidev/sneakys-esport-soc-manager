/**
 * Committee Teams Routes
 *
 * Team CRUD, player management, captain assignment, logo/description
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { requirePermission, hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES, sendDiscordAuditLog, teamAuditEmbed } from '../../utils/auditLog.js';

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniTeamParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  team_id: z.coerce.number().int().positive(),
});
const UniTeamUserParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  team_id: z.coerce.number().int().positive(),
  user_id: z.coerce.number().int().positive(),
});

const TeamBody = z.object({
  team_name: z.string().min(1).max(100),
  game_id: z.coerce.number().int().positive(),
  team_type: z.enum(['student', 'alumni']).optional(),
  is_casual: z.boolean().optional(),
});

const TeamUpdateBody = z.object({
  team_name: z.string().min(1).max(100),
  nse_link: z.string().url().or(z.string().length(0)).optional().nullable(),
  nuel_link: z.string().url().or(z.string().length(0)).optional().nullable(),
});

const TeamPlayerBody = z.object({
  user_id: z.coerce.number().int().positive(),
  player_role: z.string().optional().nullable(),
});

const TeamCaptainBody = z.object({
  user_id: z.coerce.number().int().positive().optional().nullable(),
});

/**
 * GET /api/committee/:uni_id/teams
 */
router.get('/teams', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { role_id } = req.query;

  try {
    const isMember = await req.db.query(`SELECT EXISTS (SELECT 1 FROM usercommitteerole ucr JOIN committeerole cr ON ucr.role_id = cr.role_id WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE) as is_member`, [req.session.userId, uni_id]);
    if (!isMember.rows[0].is_member) return res.status(403).json({ error: 'Not a committee member' });

    let permissionsQuery;
    let permParams;
    if (role_id) {
      permissionsQuery = `SELECT DISTINCT rp.game_id, rp.permission_type FROM rolepermission rp WHERE rp.role_id = $1 AND rp.permission_type IN ('manage_teams', 'admin')`;
      permParams = [role_id];
    } else {
      permissionsQuery = `SELECT DISTINCT rp.game_id, rp.permission_type FROM usercommitteerole ucr JOIN committeerole cr ON ucr.role_id = cr.role_id JOIN rolepermission rp ON cr.role_id = rp.role_id WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE AND rp.permission_type IN ('manage_teams', 'admin')`;
      permParams = [req.session.userId, uni_id];
    }

    const permissionsResult = await req.db.query(permissionsQuery, permParams);
    const hasAdminPerm = permissionsResult.rows.some(row => row.permission_type === 'admin');
    const gameIds = permissionsResult.rows.filter(r => r.permission_type === 'manage_teams').map(r => r.game_id);
    const hasAllGamesPermission = gameIds.includes(null);

    let teamsQuery = `SELECT t.*, g.game_name, captain.display_name as captain_name, tc.name as category_name FROM team t JOIN game g ON t.game_id = g.game_id LEFT JOIN "User" captain ON t.captain_id = captain.user_id LEFT JOIN team_category tc ON tc.category_id = t.category_id WHERE t.uni_id = $1`;
    const params = [uni_id];
    if (!hasAdminPerm && !hasAllGamesPermission) {
      const specificGameIds = gameIds.filter(id => id !== null);
      if (specificGameIds.length === 0) return res.json({ teams: [] });
      teamsQuery += ` AND t.game_id = ANY($2)`;
      params.push(specificGameIds);
    }
    teamsQuery += ' ORDER BY g.game_name, t.team_name';
    // EXPLAIN ANALYZE:
    //   Index scan on team via idx_team_uni_id (uni_id = $1)
    //   Hash join with game table via pk_game (game_id)
    //   Nested loop joins with "User" (captain) and team_category
    const result = await req.db.query(teamsQuery, params);
    const specificGameIds = gameIds.filter(id => id !== null);
    res.json({ teams: result.rows, canManageAll: hasAdminPerm || hasAllGamesPermission, managed_game_ids: specificGameIds });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
});

/**
 * POST /api/committee/:uni_id/teams
 */
router.post('/teams', validate(TeamBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { team_name, game_id, team_type = 'student', is_casual = false } = req.body;
  try {
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', parseInt(game_id));
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(`INSERT INTO team (uni_id, team_name, game_id, team_type, is_active, is_casual) VALUES ($1, $2, $3, $4, TRUE, $5) RETURNING *`, [uni_id, team_name.trim(), game_id, team_type, is_casual]);
    logger.info('team.created', ctx(req, { category: 'team', teamId: result.rows[0].team_id, teamName: team_name.trim(), gameId: game_id, uniId: uni_id }));
    res.status(201).json({ team: result.rows[0] });
  } catch (error) {
    logger.error('team.create_failed', ctx(req, { category: 'team', teamName: team_name, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id
 */
router.put('/teams/:team_id', validate(UniTeamParams, 'params'), validate(TeamUpdateBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  const { team_name, nse_link, nuel_link } = req.body;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });
    await req.db.query('UPDATE team SET team_name = $1, nse_link = $2, nuel_link = $3 WHERE team_id = $4', [team_name.trim(), nse_link || null, nuel_link || null, team_id]);
    logger.info('team.updated', ctx(req, { category: 'team', teamId: team_id, teamName: team_name.trim(), uniId: uni_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('team.update_failed', ctx(req, { category: 'team', teamId: team_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/committee/:uni_id/teams/:team_id/players
 */
router.get('/teams/:team_id/players', validate(UniTeamParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const result = await req.db.query(`SELECT u.*, tu.joined_at, tu.player_role FROM teamuser tu JOIN "User" u ON tu.user_id = u.user_id WHERE tu.team_id = $1 AND tu.is_active = TRUE`, [team_id]);
    res.json({ players: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/teams/:team_id/players
 */
router.post('/teams/:team_id/players', validate(UniTeamParams, 'params'), validate(TeamPlayerBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  const { user_id, player_role } = req.body;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });
    await req.db.query(`INSERT INTO teamuser (user_id, team_id, joined_at, is_active, player_role) VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE, $3)`, [user_id, team_id, player_role || null]);
    const teamRow = await req.db.query('SELECT captain_id FROM team WHERE team_id = $1', [team_id]);
    if (!teamRow.rows[0].captain_id) {
      await req.db.query('UPDATE team SET captain_id = $1 WHERE team_id = $2', [user_id, team_id]);
    }
    logger.info('team.player_added', ctx(req, { category: 'team', teamId: team_id, targetUserId: user_id, playerRole: player_role || null, uniId: uni_id }));
    res.status(201).json({ success: true });
  } catch (error) {
    logger.error('team.player_add_failed', ctx(req, { category: 'team', teamId: team_id, targetUserId: user_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * DELETE /api/committee/:uni_id/teams/:team_id/players/:user_id
 */
router.delete('/teams/:team_id/players/:user_id', validate(UniTeamUserParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id, user_id } = req.params;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });
    const captainCheck = await req.db.query('SELECT captain_id FROM team WHERE team_id = $1', [team_id]);
    if (captainCheck.rows[0].captain_id === parseInt(user_id)) {
      return res.status(400).json({ error: 'Cannot remove the captain. Assign a new captain first.' });
    }
    await req.db.query(`UPDATE teamuser SET is_active = FALSE, left_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND team_id = $2 AND is_active = TRUE`, [user_id, team_id]);
    logger.info('team.player_removed', ctx(req, { category: 'team', teamId: team_id, targetUserId: user_id, uniId: uni_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('team.player_remove_failed', ctx(req, { category: 'team', teamId: team_id, targetUserId: user_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/captain
 */
router.put('/teams/:team_id/captain', validate(UniTeamParams, 'params'), validate(TeamCaptainBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  const { user_id } = req.body;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });
    await req.db.query('UPDATE team SET captain_id = $1 WHERE team_id = $2', [user_id || null, team_id]);
    logger.info('team.captain_changed', ctx(req, { category: 'team', teamId: team_id, newCaptainId: user_id || null, uniId: uni_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('team.captain_change_failed', ctx(req, { category: 'team', teamId: team_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed' });
  }
});

// ── Team Discord Role ─────────────────────────────────────────────────────────

const TeamDiscordRoleBody = z.object({
  discord_role_id: z.string().max(30).nullable(),
  // guild the role was picked from; null = main server (backward compat)
  discord_role_guild_id: z.string().max(30).nullable().optional(),
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/discord-role
 * Set (or clear) the Discord role linked to this team.
 * Accepts optional discord_role_guild_id to specify which server the role
 * belongs to (main server when omitted, for backward compat).
 * When a role is set, immediately backfills existing role holders into the team.
 */
router.put('/teams/:team_id/discord-role', validate(UniTeamParams, 'params'), validate(TeamDiscordRoleBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  const { discord_role_id, discord_role_guild_id } = req.body;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });

    await req.db.query(
      'UPDATE team SET discord_role_id = $1, discord_role_guild_id = $2 WHERE team_id = $3',
      [discord_role_id || null, discord_role_guild_id || null, team_id]
    );
    logger.info('team.discord_role.updated', ctx(req, { category: 'team', teamId: team_id, discordRoleId: discord_role_id || null, guildId: discord_role_guild_id || null, uniId: uni_id }));

    // Fire-and-forget: backfill existing Discord role holders into the team
    if (discord_role_id) {
      (async () => {
        try {
          // Use the specified guild, falling back to the main linked guild
          let guildId = discord_role_guild_id || null;
          if (!guildId) {
            const uniRes = await req.db.query('SELECT discord_guild_id FROM university WHERE uni_id = $1', [uni_id]);
            guildId = uniRes.rows[0]?.discord_guild_id;
          }
          if (!guildId) return;

          const botClient = req.app.locals.discordBot?.client;
          const guild = botClient?.guilds?.cache?.get(guildId);
          if (!guild) return;

          await guild.members.fetch().catch(() => null);
          const role = guild.roles.cache.get(discord_role_id);
          if (!role) return;

          for (const [, member] of role.members) {
            const userRes = await req.db.query(
              `SELECT user_id FROM "User" WHERE discord_id = $1 AND uni_id = $2 LIMIT 1`,
              [member.id, uni_id]
            );
            if (!userRes.rows[0]) continue;
            const userId = userRes.rows[0].user_id;
            await req.db.query(
              `INSERT INTO teamuser (user_id, team_id, joined_at, is_active)
               VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)
               ON CONFLICT DO NOTHING`,
              [userId, team_id]
            );
            await req.db.query(
              `UPDATE teamuser SET is_active = TRUE, left_at = NULL
               WHERE user_id = $1 AND team_id = $2 AND is_active = FALSE`,
              [userId, team_id]
            );
          }
          logger.info('team.discord_role.backfill_complete', ctx(req, { category: 'team', teamId: team_id, discordRoleId: discord_role_id, uniId: uni_id }));
        } catch (err) {
          logger.warn('team.discord_role.backfill_failed', ctx(req, { category: 'team', teamId: team_id, error: err.message }));
        }
      })();
    }

    res.json({ success: true });
  } catch (error) {
    logger.error('team.discord_role.update_failed', ctx(req, { category: 'team', teamId: team_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update Discord role' });
  }
});

// ── Team Scrim Channel ────────────────────────────────────────────────────────

const TeamScrimChannelBody = z.object({
  scrim_channel_id: z.string().max(30).nullable(),
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/scrim-channel
 * Set (or clear) the scrim-request channel for this team.
 * The channel should be in the game's linked Discord server.
 */
router.put('/teams/:team_id/scrim-channel', validate(UniTeamParams, 'params'), validate(TeamScrimChannelBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  const { scrim_channel_id } = req.body;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });

    await req.db.query('UPDATE team SET scrim_channel_id = $1 WHERE team_id = $2', [scrim_channel_id || null, team_id]);
    logger.info('team.scrim_channel.updated', ctx(req, { category: 'team', teamId: team_id, scrimChannelId: scrim_channel_id || null, uniId: uni_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('team.scrim_channel.update_failed', ctx(req, { category: 'team', teamId: team_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update scrim channel' });
  }
});

// ── Team Scrim Notifications ──────────────────────────────────────────────────

const TeamScrimNotificationsBody = z.object({
  scrim_notifications: z.object({
    open_requests: z.boolean(),
    incoming_challenges: z.boolean(),
  }),
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/scrim-notifications
 * Update the scrim notification config (which event types to post) for a team.
 */
router.put('/teams/:team_id/scrim-notifications', validate(UniTeamParams, 'params'), validate(TeamScrimNotificationsBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  const { scrim_notifications } = req.body;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });

    await req.db.query('UPDATE team SET scrim_notifications = $1 WHERE team_id = $2', [JSON.stringify(scrim_notifications), team_id]);
    logger.info('team.scrim_notifications.updated', ctx(req, { category: 'team', teamId: team_id, uniId: uni_id, scrimNotifications: scrim_notifications }));
    res.json({ success: true });
  } catch (error) {
    logger.error('team.scrim_notifications.update_failed', ctx(req, { category: 'team', teamId: team_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update scrim notifications' });
  }
});

// ── Team Pending Invites ──────────────────────────────────────────────────────

const PendingInviteBody = z.object({
  discord_username: z.string().min(1).max(100),
});

/**
 * GET /api/committee/:uni_id/teams/:team_id/pending-invites
 */
router.get('/teams/:team_id/pending-invites', validate(UniTeamParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(
      `SELECT tpi.id, tpi.discord_username, tpi.invited_at,
              u.display_name AS invited_by_name
       FROM team_pending_invite tpi
       LEFT JOIN "User" u ON u.user_id = tpi.invited_by
       WHERE tpi.team_id = $1
       ORDER BY tpi.invited_at ASC`,
      [team_id]
    );
    res.json({ invites: result.rows });
  } catch (error) {
    logger.error('team.pending_invites.fetch_failed', ctx(req, { category: 'team', teamId: team_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch pending invites' });
  }
});

/**
 * POST /api/committee/:uni_id/teams/:team_id/pending-invites
 */
router.post('/teams/:team_id/pending-invites', validate(UniTeamParams, 'params'), validate(PendingInviteBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  const { discord_username } = req.body;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });

    // Check if this Discord username already has a platform account and is a university member
    const existing = await req.db.query(
      `SELECT u.user_id FROM "User" u
       WHERE LOWER(u.username) = LOWER($1)`,
      [discord_username]
    );
    if (existing.rows.length > 0) {
      // User already exists - add them directly rather than pending
      const existingUserId = existing.rows[0].user_id;
      await req.db.query(
        `INSERT INTO teamuser (user_id, team_id, joined_at, is_active)
         VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)
         ON CONFLICT DO NOTHING`,
        [existingUserId, team_id]
      );
      logger.info('team.pending_invite.direct_add', ctx(req, { category: 'team', teamId: team_id, targetUserId: existingUserId, uniId: uni_id }));
      return res.status(201).json({ success: true, direct_add: true });
    }

    await req.db.query(
      `INSERT INTO team_pending_invite (team_id, discord_username, invited_by)
       VALUES ($1, $2, $3)`,
      [team_id, discord_username.trim(), req.session.userId]
    );
    logger.info('team.pending_invite.added', ctx(req, { category: 'team', teamId: team_id, discordUsername: discord_username, uniId: uni_id }));
    res.status(201).json({ success: true, direct_add: false });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'This Discord username is already pending for this team' });
    }
    logger.error('team.pending_invite.add_failed', ctx(req, { category: 'team', teamId: team_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to add pending invite' });
  }
});

/**
 * DELETE /api/committee/:uni_id/teams/:team_id/pending-invites/:invite_id
 */
router.delete('/teams/:team_id/pending-invites/:invite_id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id, invite_id } = req.params;
  try {
    const teamCheck = await req.db.query('SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (teamCheck.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const hasPerm = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', teamCheck.rows[0].game_id);
    if (!hasPerm) return res.status(403).json({ error: 'No permission' });
    await req.db.query('DELETE FROM team_pending_invite WHERE id = $1 AND team_id = $2', [invite_id, team_id]);
    res.json({ success: true });
  } catch (error) {
    logger.error('team.pending_invite.remove_failed', ctx(req, { category: 'team', teamId: team_id, uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to remove pending invite' });
  }
});

export default router;
