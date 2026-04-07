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

export default router;
