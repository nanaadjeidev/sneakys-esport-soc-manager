/**
 * Committee Team Categories Routes
 *
 * Team categories CRUD, discord role per team, category assignment
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { hasPermission } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniTeamParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  team_id: z.coerce.number().int().positive(),
});

const DiscordRoleBody = z.object({
  discord_role_id: z.string().min(1).max(100),
});

const TeamCategoryBody = z.object({
  name: z.string().min(1).max(100),
  game_id: z.coerce.number().int().optional().nullable(),
});

const TeamCategoryUpdateBody = z.object({
  name: z.string().min(1).max(100).optional(),
  display_order: z.coerce.number().int().optional(),
});

const TeamCategoryAssignBody = z.object({
  category_id: z.coerce.number().int().positive().nullable(),
  category_rank: z.coerce.number().int().positive().nullable(),
});

/**
 * GET /:uni_id/teams/:team_id/discord-role
 */
router.get('/teams/:team_id/discord-role', validate(UniTeamParams, 'params'), async (req, res) => {
  const { uni_id, team_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });
    const result = await req.db.query('SELECT team_id, team_name, discord_role_id FROM team WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Team not found' });
    res.json({ team: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /:uni_id/teams/:team_id/discord-role
 */
router.put('/teams/:team_id/discord-role', validate(UniTeamParams, 'params'), validate(DiscordRoleBody), async (req, res) => {
  const { uni_id, team_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'No permission' });
    await req.db.query('UPDATE team SET discord_role_id = $1 WHERE team_id = $2', [req.body.discord_role_id, team_id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/committee/:uni_id/team-categories
 */
router.get('/team-categories', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(`
      SELECT
        tc.category_id,
        tc.name,
        tc.display_order,
        tc.game_id,
        g.game_name AS scoped_game_name,
        g.image_url AS scoped_game_image,
        COALESCE(
          json_agg(
            json_build_object(
              'team_id', t.team_id,
              'team_name', t.team_name,
              'game_name', tg.game_name,
              'game_image_url', tg.image_url,
              'category_rank', t.category_rank
            )
          ) FILTER (WHERE t.team_id IS NOT NULL),
          '[]'::json
        ) AS teams
      FROM team_category tc
      LEFT JOIN game g ON tc.game_id = g.game_id
      LEFT JOIN team t ON t.category_id = tc.category_id AND t.uni_id = tc.uni_id
      LEFT JOIN game tg ON t.game_id = tg.game_id
      WHERE tc.uni_id = $1
      GROUP BY tc.category_id, tc.name, tc.display_order, tc.game_id, g.game_name, g.image_url
      ORDER BY tc.display_order
    `, [uni_id]);
    res.json({ categories: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/committee/:uni_id/team-categories
 */
router.post('/team-categories', validate(TeamCategoryBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'No permission' });
    const result = await req.db.query(`INSERT INTO team_category (uni_id, name, display_order, game_id) VALUES ($1, $2, (SELECT COUNT(*) FROM team_category WHERE uni_id=$1), $3) RETURNING *`, [uni_id, req.body.name, req.body.game_id]);
    res.json({ category: { ...result.rows[0], teams: [] } });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/category
 */
router.put('/teams/:team_id/category', validate(UniTeamParams, 'params'), validate(TeamCategoryAssignBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;
  const { category_id, category_rank } = req.body;
  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'No permission' });
    await req.db.query('UPDATE team SET category_id = $1, category_rank = $2 WHERE team_id = $3 AND uni_id = $4', [category_id, category_rank, team_id, uni_id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed' });
  }
});

export default router;
