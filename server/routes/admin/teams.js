/**
 * Admin Teams Management Routes
 * Team overview, member management, visibility controls
 * Mounted via server/routes/admin/index.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { createAuditLog } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';

const router = express.Router();

// --- Helpers ---

// Helper function to get client IP address
function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  return forwarded ? forwarded.split(',')[0].trim() : req.ip;
}

// --- Schemas ---

const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });
const GameIdParams = z.object({ game_id: z.coerce.number().int().positive() });
const TeamIdParams = z.object({ team_id: z.coerce.number().int().positive() });

const TeamBody = z.object({
  team_name: z.string().min(1),
  nse_link: z.string().url().or(z.string().length(0)).optional().nullable(),
  nuel_link: z.string().url().or(z.string().length(0)).optional().nullable(),
  uni_id: z.coerce.number().int().positive(),
  game_id: z.coerce.number().int().positive(),
  captain_id: z.coerce.number().int().optional().nullable(),
  team_rating: z.coerce.number().int().optional().nullable(),
});

const TeamUpdateBody = TeamBody.partial();

const TeamActiveBody = z.object({ is_active: z.boolean() });

// ============================================================================
// TEAM MANAGEMENT
// ============================================================================

/**
 * GET /api/admin/teams
 * List all teams with filters
 * Query params: uni_id, game_id, team_type, search
 */
router.get('/teams', async (req, res) => {
  const { uni_id, game_id, team_type, search, include_inactive } = req.query;

  try {
    const conditions = include_inactive === 'true' ? [] : ['t.is_active = TRUE'];
    const values = [];
    let paramCount = 1;

    if (uni_id) {
      conditions.push(`t.uni_id = $${paramCount++}`);
      values.push(uni_id);
    }
    if (game_id) {
      conditions.push(`t.game_id = $${paramCount++}`);
      values.push(game_id);
    }
    if (team_type) {
      conditions.push(`t.team_type = $${paramCount++}`);
      values.push(team_type);
    }
    if (search) {
      conditions.push(`t.team_name ILIKE $${paramCount++}`);
      values.push(`%${search}%`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await req.db.query(
      `SELECT
        t.team_id,
        t.team_name,
        t.is_active,
        CASE
          WHEN EXISTS (
            SELECT 1 FROM TeamUser tu
            JOIN "User" u ON tu.user_id = u.user_id
            WHERE tu.team_id = t.team_id AND tu.is_active = TRUE AND u.is_alumni = TRUE
          ) THEN 'alumni'
          ELSE 'student'
        END as team_type,
        t.team_rating,
        t.nse_link,
        t.nuel_link,
        t.created_at,
        t.uni_id,
        uni.uni_name,
        uni.society_name,
        t.game_id,
        g.game_name,
        t.captain_id,
        captain.username as captain_username,
        captain.display_name as captain_name,
        (SELECT COUNT(*) FROM TeamUser tm WHERE tm.team_id = t.team_id AND tm.is_active = TRUE) as member_count
      FROM Team t
      JOIN University uni ON t.uni_id = uni.uni_id
      JOIN Game g ON t.game_id = g.game_id
      LEFT JOIN "User" captain ON t.captain_id = captain.user_id
      ${whereClause}
      ORDER BY uni.uni_name, g.game_name, t.team_name`,
      values
    );

    res.json({ teams: result.rows });
  } catch (error) {
    logger.error('admin.teams.fetch_failed', ctx(req, { event: 'admin.teams.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch teams');
  }
});

/**
 * POST /api/admin/teams
 * Create a new team
 */
router.post('/teams', validate(TeamBody), async (req, res) => {
  const { team_name, nse_link, nuel_link, uni_id, game_id, captain_id, team_rating } = req.body;

  try {
    // Check if team name already exists for this uni/game combination
    const existing = await req.db.query(
      'SELECT team_id FROM Team WHERE uni_id = $1 AND game_id = $2 AND team_name = $3',
      [uni_id, game_id, team_name]
    );

    if (existing.rows.length > 0) {
      return res.status(409).json({
        error: 'A team with this name already exists for this university and game'
      });
    }

    const result = await req.db.query(
      `INSERT INTO Team (team_name, team_type, nse_link, nuel_link, uni_id, game_id, captain_id, team_rating)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [team_name, 'student', nse_link || null, nuel_link || null, uni_id, game_id, captain_id || null, team_rating || null]
    );

    const newTeam = result.rows[0];

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'create_team',
      targetUniId: parseInt(uni_id),
      actionDetails: { team_name, team_type: 'student', game_id },
      ipAddress: getClientIp(req)
    });

    res.status(201).json({ team: newTeam });
  } catch (error) {
    logger.error('admin.team.create_failed', ctx(req, { event: 'admin.team.create_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to create team');
  }
});

/**
 * PUT /api/admin/teams/:team_id
 * Update a team
 */
router.put('/teams/:team_id', validate(TeamIdParams, 'params'), validate(TeamUpdateBody), async (req, res) => {
  const { team_id } = req.params;
  const { team_name, nse_link, nuel_link, captain_id, team_rating } = req.body;

  try {
    // Check if team exists
    const existing = await req.db.query(
      'SELECT * FROM Team WHERE team_id = $1',
      [team_id]
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    // Build update query
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (team_name !== undefined) {
      updates.push(`team_name = $${paramCount++}`);
      values.push(team_name);
    }
    if (nse_link !== undefined) {
      updates.push(`nse_link = $${paramCount++}`);
      values.push(nse_link || null);
    }
    if (nuel_link !== undefined) {
      updates.push(`nuel_link = $${paramCount++}`);
      values.push(nuel_link || null);
    }
    if (captain_id !== undefined) {
      updates.push(`captain_id = $${paramCount++}`);
      values.push(captain_id || null);
    }
    if (team_rating !== undefined) {
      updates.push(`team_rating = $${paramCount++}`);
      values.push(team_rating || null);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(team_id);
    const result = await req.db.query(
      `UPDATE Team SET ${updates.join(', ')} WHERE team_id = $${paramCount} RETURNING *`,
      values
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'update_team',
      actionDetails: { team_id: parseInt(team_id), changes: req.body },
      ipAddress: getClientIp(req)
    });

    res.json({ team: result.rows[0] });
  } catch (error) {
    logger.error('admin.team.update_failed', ctx(req, { event: 'admin.team.update_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update team');
  }
});

/**
 * DELETE /api/admin/teams/:team_id
 * Delete a team
 */
router.delete('/teams/:team_id', validate(TeamIdParams, 'params'), async (req, res) => {
  const { team_id } = req.params;

  try {
    // Check if team exists
    const team = await req.db.query(
      `SELECT t.*, g.game_name, uni.uni_name
       FROM Team t
       JOIN Game g ON t.game_id = g.game_id
       JOIN University uni ON t.uni_id = uni.uni_id
       WHERE t.team_id = $1`,
      [team_id]
    );

    if (team.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const teamData = team.rows[0];

    // Delete the team
    await req.db.query('DELETE FROM Team WHERE team_id = $1', [team_id]);

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'delete_team',
      targetUniId: teamData.uni_id,
      actionDetails: {
        team_id: parseInt(team_id),
        team_name: teamData.team_name,
        game_name: teamData.game_name,
        university_name: teamData.uni_name
      },
      ipAddress: getClientIp(req)
    });

    res.json({ message: 'Team deleted successfully' });
  } catch (error) {
    logger.error('admin.team.delete_failed', ctx(req, { event: 'admin.team.delete_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to delete team');
  }
});

/**
 * PATCH /api/admin/teams/:team_id/active
 * Activate or deactivate a team.
 */
router.patch('/teams/:team_id/active', validate(TeamIdParams, 'params'), validate(TeamActiveBody), async (req, res) => {
  const { team_id } = req.params;
  const { is_active } = req.body;

  try {
    const result = await req.db.query(
      'UPDATE team SET is_active = $1 WHERE team_id = $2 RETURNING team_id, team_name, is_active',
      [is_active, team_id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Team not found' });

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: is_active ? 'activate_team' : 'deactivate_team',
      actionDetails: { team_id: parseInt(team_id), team_name: result.rows[0].team_name },
      ipAddress: getClientIp(req)
    });

    res.json({ team: result.rows[0] });
  } catch (error) {
    logger.error('admin.team.active_toggle_failed', ctx(req, { event: 'admin.team.active_toggle_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update team');
  }
});

/**
 * GET /api/admin/games
 * Get list of all games with configuration
 */
router.get('/games', async (req, res) => {
  try {
    const result = await req.db.query(
      'SELECT game_id, game_name, team_size, role_config FROM Game ORDER BY game_name ASC'
    );
    res.json({ games: result.rows });
  } catch (error) {
    logger.error('admin.games.fetch_failed', ctx(req, { event: 'admin.games.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch games');
  }
});

/**
 * GET /api/admin/games/:game_id
 * Get a single game with configuration
 */
router.get('/games/:game_id', validate(GameIdParams, 'params'), async (req, res) => {
  const { game_id } = req.params;
  try {
    const result = await req.db.query(
      'SELECT game_id, game_name, team_size, role_config FROM Game WHERE game_id = $1',
      [game_id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found' });
    }
    res.json({ game: result.rows[0] });
  } catch (error) {
    logger.error('admin.game.detail_failed', ctx(req, { event: 'admin.game.detail_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch game');
  }
});

/**
 * GET /api/admin/university-users/:uni_id
 * Get users for a specific university (for captain selection)
 */
router.get('/university-users/:uni_id', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        u.user_id,
        u.username,
        u.display_name,
        u.avatar_url
       FROM "User" u
       WHERE u.uni_id = $1
       ORDER BY u.display_name ASC`,
      [uni_id]
    );
    res.json({ users: result.rows });
  } catch (error) {
    logger.error('admin.university_users.fetch_failed', ctx(req, { event: 'admin.university_users.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch university users');
  }
});

export default router;
