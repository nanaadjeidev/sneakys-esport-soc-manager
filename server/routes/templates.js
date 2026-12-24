/**
 * Trial Templates Routes
 *
 * Global trial templates that can be shared across universities.
 * Templates include role configurations, character-role mappings, and settings.
 */

import express from 'express';
import {
  validateTemplateName,
  validateTemplateDescription,
  containsOffensiveContent
} from '../utils/contentFilter.js';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';

const router = express.Router();

// ============================================================================
// Helper middleware
// ============================================================================

/**
 * Authentication middleware - requires user to be logged in
 */
const requireAuth = (req, res, next) => {
  if (!req.session.userId) {
    return res.status(401).json({
      error: 'Authentication required',
      message: 'You must be logged in to perform this action'
    });
  }
  next();
};

/**
 * Check if user is the template creator
 */
const requireTemplateOwner = async (req, res, next) => {
  const { id } = req.params;

  try {
    const result = await req.db.query(
      'SELECT created_by FROM TrialTemplate WHERE template_id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Template not found' });
    }

    if (result.rows[0].created_by !== req.session.userId) {
      // Check if user is platform admin
      const adminCheck = await req.db.query(
        'SELECT is_platform_admin FROM "User" WHERE user_id = $1',
        [req.session.userId]
      );

      if (!adminCheck.rows[0]?.is_platform_admin) {
        return res.status(403).json({
          error: 'Access denied',
          message: 'You can only modify your own templates'
        });
      }
    }

    next();
  } catch (error) {
    logger.error('templates.ownership.check_failed', ctx(req, { event: 'templates.ownership.check_failed', error: error.message }));
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ============================================================================
// Public endpoints (optional auth)
// ============================================================================

/**
 * GET /api/templates/games
 * Get all games (public endpoint for filtering)
 */
router.get('/games', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT game_id, game_name, image_url as game_image_url, team_size as max_team_size FROM Game ORDER BY game_name`
    );
    res.json({ games: result.rows });
  } catch (error) {
    logger.error('templates.games.fetch_failed', ctx(req, { event: 'templates.games.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch games' });
  }
});

/**
 * GET /api/templates/official
 * Get all official templates, optionally filtered by game_id
 */
router.get('/official', async (req, res) => {
  const { game_id } = req.query;

  try {
    let query = `
      SELECT
        t.template_id,
        t.template_name,
        t.template_description,
        t.game_id,
        g.game_name,
        t.custom_fields,
        t.custom_role_config,
        t.character_role_mappings,
        t.settings,
        t.is_featured,
        t.is_official,
        t.upvote_count,
        t.usage_count,
        t.created_at
        ${req.session.userId ? `, EXISTS(SELECT 1 FROM TemplateUpvote WHERE template_id = t.template_id AND user_id = ${req.session.userId}) as has_favourited` : ''}
      FROM TrialTemplate t
      JOIN Game g ON t.game_id = g.game_id
      WHERE t.is_official = TRUE AND t.is_active = TRUE
    `;
    const params = [];

    if (game_id) {
      query += ` AND t.game_id = $1`;
      params.push(parseInt(game_id));
    }

    query += ' ORDER BY t.template_name ASC';

    const result = await req.db.query(query, params);
    res.json({ templates: result.rows });
  } catch (error) {
    logger.error('templates.official.fetch_failed', ctx(req, { event: 'templates.official.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch official templates' });
  }
});

/**
 * GET /api/templates
 * Browse templates with filtering and pagination
 */
router.get('/', async (req, res) => {
  const {
    game_id,
    search,
    sort = 'popular', // 'popular', 'recent', 'most_used'
    page = 1,
    limit = 20,
    featured_only = false
  } = req.query;

  const offset = (parseInt(page) - 1) * parseInt(limit);
  const params = [];
  let paramIndex = 1;

  // Build WHERE clause
  let whereClause = 'WHERE t.is_active = TRUE';

  if (game_id) {
    whereClause += ` AND t.game_id = $${paramIndex++}`;
    params.push(parseInt(game_id));
  }

  if (search) {
    whereClause += ` AND (t.template_name ILIKE $${paramIndex} OR t.template_description ILIKE $${paramIndex})`;
    params.push(`%${search}%`);
    paramIndex++;
  }

  if (featured_only === 'true') {
    whereClause += ' AND t.is_featured = TRUE';
  }

  // Build ORDER BY clause
  let orderClause;
  switch (sort) {
    case 'recent':
      orderClause = 'ORDER BY t.created_at DESC';
      break;
    case 'most_used':
      orderClause = 'ORDER BY t.usage_count DESC, t.upvote_count DESC';
      break;
    case 'popular':
    default:
      orderClause = 'ORDER BY t.is_featured DESC, t.upvote_count DESC, t.usage_count DESC';
  }

  try {
    // Get total count
    const countResult = await req.db.query(
      `SELECT COUNT(*) FROM TrialTemplate t ${whereClause}`,
      params
    );
    const totalCount = parseInt(countResult.rows[0].count);

    // Get templates
    const templatesResult = await req.db.query(
      `SELECT
        t.template_id,
        t.template_name,
        t.template_description,
        t.game_id,
        g.game_name,
        t.custom_fields,
        t.custom_role_config,
        t.character_role_mappings,
        t.settings,
        t.is_featured,
        t.is_official,
        t.upvote_count,
        t.usage_count,
        t.created_at,
        u.username as creator_name,
        u.user_id as creator_id
        ${req.session.userId ? `, EXISTS(SELECT 1 FROM TemplateUpvote WHERE template_id = t.template_id AND user_id = ${req.session.userId}) as has_favourited` : ''}
      FROM TrialTemplate t
      JOIN Game g ON t.game_id = g.game_id
      LEFT JOIN "User" u ON t.created_by = u.user_id
      ${whereClause}
      ${orderClause}
      LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
      [...params, parseInt(limit), offset]
    );

    res.json({
      templates: templatesResult.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: totalCount,
        totalPages: Math.ceil(totalCount / parseInt(limit))
      }
    });
  } catch (error) {
    logger.error('templates.fetch_failed', ctx(req, { event: 'templates.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch templates' });
  }
});

// ============================================================================
// Import route - must be registered BEFORE /:id to prevent Express treating
// the literal string "import" as a template ID.
// ============================================================================

/**
 * POST /api/templates/import
 * Import a template from an exported JSON file.
 * The client reads the file and sends the parsed JSON in the request body.
 */
router.post('/import', requireAuth, async (req, res) => {
  const { template_data } = req.body;

  if (!template_data || typeof template_data !== 'object') {
    return res.status(400).json({ error: 'Missing or invalid template_data in request body' });
  }

  const {
    template_name,
    template_description,
    game_id,
    custom_fields,
    custom_role_config,
    character_role_mappings,
    settings,
  } = template_data;

  // Validate name
  const nameValidation = validateTemplateName(template_name);
  if (!nameValidation.valid) {
    return res.status(400).json({ error: nameValidation.error });
  }

  // Validate description
  const descValidation = validateTemplateDescription(template_description);
  if (!descValidation.valid) {
    return res.status(400).json({ error: descValidation.error });
  }

  // Validate game_id present
  if (!game_id) {
    return res.status(400).json({ error: 'Game is required' });
  }

  // Validate custom_fields is an array if provided
  if (custom_fields !== undefined && custom_fields !== null && !Array.isArray(custom_fields)) {
    return res.status(400).json({ error: 'custom_fields must be an array' });
  }

  // Validate custom_role_config is an object if provided
  if (custom_role_config !== undefined && custom_role_config !== null &&
      (typeof custom_role_config !== 'object' || Array.isArray(custom_role_config))) {
    return res.status(400).json({ error: 'custom_role_config must be an object' });
  }

  try {
    // Verify game exists and get team size
    const gameCheck = await req.db.query(
      'SELECT game_id, game_name, team_size FROM Game WHERE game_id = $1',
      [parseInt(game_id)]
    );

    if (gameCheck.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid game: the game referenced in this template does not exist on this platform' });
    }

    const game = gameCheck.rows[0];

    // Validate total role slots don't exceed game's max team size
    if (custom_role_config && typeof custom_role_config === 'object') {
      const totalSlots = Object.values(custom_role_config).reduce(
        (sum, role) => sum + (role.count || 0),
        0
      );

      if (totalSlots > game.team_size) {
        return res.status(400).json({
          error: `Team composition exceeds maximum team size for ${game.game_name} (max ${game.team_size} players)`
        });
      }
    }

    const result = await req.db.query(
      `INSERT INTO TrialTemplate (
        template_name,
        template_description,
        game_id,
        created_by,
        custom_fields,
        custom_role_config,
        character_role_mappings,
        settings,
        is_official
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)
      RETURNING template_id`,
      [
        template_name.trim(),
        template_description?.trim() || null,
        game.game_id,
        req.session.userId,
        custom_fields ? JSON.stringify(custom_fields) : '[]',
        custom_role_config ? JSON.stringify(custom_role_config) : '{}',
        character_role_mappings ? JSON.stringify(character_role_mappings) : null,
        settings ? JSON.stringify({ version: 1, ...settings }) : '{"version": 1}',
      ]
    );

    const templateId = result.rows[0].template_id;

    logger.info('templates.import.success', ctx(req, {
      event: 'templates.import.success',
      template_id: templateId,
      template_name: template_name.trim(),
      game_id: game.game_id,
    }));

    res.status(201).json({
      success: true,
      template_id: templateId,
      message: 'Template imported successfully',
    });
  } catch (error) {
    logger.error('templates.import.failed', ctx(req, { event: 'templates.import.failed', error: error.message }));
    res.status(500).json({ error: 'Failed to import template' });
  }
});

/**
 * GET /api/templates/:id
 * Get a single template's full details
 */
router.get('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        t.*,
        g.game_name,
        u.username as creator_name,
        u.display_name as creator_display_name
        ${req.session.userId ? `, EXISTS(SELECT 1 FROM TemplateUpvote WHERE template_id = t.template_id AND user_id = ${req.session.userId}) as has_favourited` : ''}
      FROM TrialTemplate t
      JOIN Game g ON t.game_id = g.game_id
      LEFT JOIN "User" u ON t.created_by = u.user_id
      WHERE t.template_id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const template = result.rows[0];

    // Don't return inactive templates to non-owners/non-admins
    if (!template.is_active && template.created_by !== req.session.userId) {
      return res.status(404).json({ error: 'Template not found' });
    }

    res.json({ template });
  } catch (error) {
    logger.error('templates.detail_failed', ctx(req, { event: 'templates.detail_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch template' });
  }
});

/**
 * GET /api/templates/:id/export
 * Download a template as a JSON file.
 * No auth required - templates are public.
 */
router.get('/:id/export', async (req, res) => {
  const { id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        t.template_name,
        t.template_description,
        t.game_id,
        g.game_name,
        t.custom_fields,
        t.custom_role_config,
        t.character_role_mappings,
        t.settings,
        t.is_active,
        t.created_by
      FROM TrialTemplate t
      JOIN Game g ON t.game_id = g.game_id
      WHERE t.template_id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const row = result.rows[0];

    // Don't expose inactive templates to non-owners/non-admins
    if (!row.is_active && row.created_by !== req.session.userId) {
      return res.status(404).json({ error: 'Template not found' });
    }

    const exportData = {
      schema_version: 1,
      exported_at: new Date().toISOString(),
      template_name: row.template_name,
      template_description: row.template_description || null,
      game_id: row.game_id,
      game_name: row.game_name,
      custom_fields: row.custom_fields || [],
      custom_role_config: row.custom_role_config || {},
      character_role_mappings: row.character_role_mappings || null,
      settings: row.settings || { version: 1 },
    };

    // Sanitise filename - strip characters that are unsafe in Content-Disposition
    const safeName = row.template_name.replace(/[^\w\s\-().]/g, '').trim() || 'template';
    const filename = `${safeName}.trial-template.json`;

    logger.info('templates.export.success', ctx(req, {
      event: 'templates.export.success',
      template_id: id,
      template_name: row.template_name,
    }));

    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(exportData, null, 2));
  } catch (error) {
    logger.error('templates.export.failed', ctx(req, { event: 'templates.export.failed', error: error.message }));
    res.status(500).json({ error: 'Failed to export template' });
  }
});

/**
 * GET /api/templates/games/:game_id/character-roles
 * Get global character-role mappings for a game
 */
router.get('/games/:game_id/character-roles', async (req, res) => {
  const { game_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        gcr.mapping_id,
        gcr.character_id,
        gcr.role_name,
        gcr.is_primary,
        gc.character_name,
        gc.character_type,
        gc.icon_url
      FROM GameCharacterRole gcr
      JOIN GameCharacter gc ON gcr.character_id = gc.character_id
      WHERE gcr.game_id = $1
      ORDER BY gcr.role_name, gc.character_name`,
      [game_id]
    );

    // Group by role
    const roleMap = {};
    for (const row of result.rows) {
      if (!roleMap[row.role_name]) {
        roleMap[row.role_name] = [];
      }
      roleMap[row.role_name].push({
        character_id: row.character_id,
        character_name: row.character_name,
        character_type: row.character_type,
        icon_url: row.icon_url,
        is_primary: row.is_primary
      });
    }

    res.json({
      game_id: parseInt(game_id),
      roles: roleMap
    });
  } catch (error) {
    logger.error('templates.character_roles.fetch_failed', ctx(req, { event: 'templates.character_roles.fetch_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to fetch character roles' });
  }
});

// ============================================================================
// Protected endpoints (require auth)
// ============================================================================

/**
 * POST /api/templates
 * Create a new template
 */
router.post('/', requireAuth, async (req, res) => {
  const {
    template_name,
    template_description,
    game_id,
    custom_fields,
    custom_role_config,
    character_role_mappings,
    settings
  } = req.body;

  // Validate name
  const nameValidation = validateTemplateName(template_name);
  if (!nameValidation.valid) {
    return res.status(400).json({ error: nameValidation.error });
  }

  // Validate description
  const descValidation = validateTemplateDescription(template_description);
  if (!descValidation.valid) {
    return res.status(400).json({ error: descValidation.error });
  }

  // Validate game exists
  if (!game_id) {
    return res.status(400).json({ error: 'Game is required' });
  }

  try {
    // Verify game exists and get team size
    const gameCheck = await req.db.query(
      'SELECT game_id, game_name, team_size FROM Game WHERE game_id = $1',
      [game_id]
    );

    if (gameCheck.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid game selected' });
    }

    const game = gameCheck.rows[0];

    // Validate total role slots don't exceed game's max team size
    if (custom_role_config && typeof custom_role_config === 'object') {
      const totalSlots = Object.values(custom_role_config).reduce(
        (sum, role) => sum + (role.count || 0),
        0
      );

      if (totalSlots > game.team_size) {
        return res.status(400).json({
          error: `Team composition exceeds maximum team size for ${game.game_name} (max ${game.team_size} players)`
        });
      }
    }

    const result = await req.db.query(
      `INSERT INTO TrialTemplate (
        template_name,
        template_description,
        game_id,
        created_by,
        custom_fields,
        custom_role_config,
        character_role_mappings,
        settings
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING template_id`,
      [
        template_name.trim(),
        template_description?.trim() || null,
        game_id,
        req.session.userId,
        custom_fields ? JSON.stringify(custom_fields) : '[]',
        custom_role_config ? JSON.stringify(custom_role_config) : '{}',
        character_role_mappings ? JSON.stringify(character_role_mappings) : null,
        settings ? JSON.stringify({ version: 1, ...settings }) : '{"version": 1}'
      ]
    );

    res.status(201).json({
      success: true,
      template_id: result.rows[0].template_id,
      message: 'Template created successfully'
    });
  } catch (error) {
    logger.error('templates.create_failed', ctx(req, { event: 'templates.create_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to create template' });
  }
});

/**
 * PUT /api/templates/:id
 * Update an existing template (owner only)
 */
router.put('/:id', requireAuth, requireTemplateOwner, async (req, res) => {
  const { id } = req.params;
  const {
    template_name,
    template_description,
    custom_fields,
    custom_role_config,
    character_role_mappings,
    settings
  } = req.body;

  // Validate name if provided
  if (template_name !== undefined) {
    const nameValidation = validateTemplateName(template_name);
    if (!nameValidation.valid) {
      return res.status(400).json({ error: nameValidation.error });
    }
  }

  // Validate description if provided
  if (template_description !== undefined) {
    const descValidation = validateTemplateDescription(template_description);
    if (!descValidation.valid) {
      return res.status(400).json({ error: descValidation.error });
    }
  }

  try {
    // Build dynamic update query
    const updates = [];
    const params = [];
    let paramIndex = 1;

    if (template_name !== undefined) {
      updates.push(`template_name = $${paramIndex++}`);
      params.push(template_name.trim());
    }
    if (template_description !== undefined) {
      updates.push(`template_description = $${paramIndex++}`);
      params.push(template_description?.trim() || null);
    }
    if (custom_fields !== undefined) {
      updates.push(`custom_fields = $${paramIndex++}`);
      params.push(JSON.stringify(custom_fields));
    }
    if (custom_role_config !== undefined) {
      updates.push(`custom_role_config = $${paramIndex++}`);
      params.push(JSON.stringify(custom_role_config));
    }
    if (character_role_mappings !== undefined) {
      updates.push(`character_role_mappings = $${paramIndex++}`);
      params.push(character_role_mappings ? JSON.stringify(character_role_mappings) : null);
    }
    if (settings !== undefined) {
      updates.push(`settings = $${paramIndex++}`);
      params.push(JSON.stringify({ version: 1, ...settings }));
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    params.push(id);
    await req.db.query(
      `UPDATE TrialTemplate SET ${updates.join(', ')} WHERE template_id = $${paramIndex}`,
      params
    );

    res.json({ success: true, message: 'Template updated successfully' });
  } catch (error) {
    logger.error('templates.update_failed', ctx(req, { event: 'templates.update_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to update template' });
  }
});

/**
 * DELETE /api/templates/:id
 * Delete a template (owner only; official templates require admin + confirm_delete_official flag)
 */
router.delete('/:id', requireAuth, requireTemplateOwner, async (req, res) => {
  const { id } = req.params;
  const { confirm_delete_official } = req.body;

  try {
    const templateCheck = await req.db.query(
      'SELECT is_official FROM TrialTemplate WHERE template_id = $1',
      [id]
    );

    if (templateCheck.rows[0]?.is_official) {
      const adminCheck = await req.db.query(
        'SELECT is_platform_admin FROM "User" WHERE user_id = $1',
        [req.session.userId]
      );
      if (!adminCheck.rows[0]?.is_platform_admin) {
        return res.status(403).json({ error: 'Official templates cannot be deleted.' });
      }
      if (!confirm_delete_official) {
        return res.status(403).json({ error: 'Set confirm_delete_official: true to delete an official template.' });
      }
    }

    await req.db.query('DELETE FROM TrialTemplate WHERE template_id = $1', [id]);
    res.json({ success: true, message: 'Template deleted successfully' });
  } catch (error) {
    logger.error('templates.delete_failed', ctx(req, { event: 'templates.delete_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to delete template' });
  }
});

/**
 * POST /api/templates/:id/favourite
 * Toggle favourite on a template
 */
router.post('/:id/favourite', requireAuth, async (req, res) => {
  const { id } = req.params;

  try {
    // Check if template exists
    const templateCheck = await req.db.query(
      'SELECT template_id FROM TrialTemplate WHERE template_id = $1 AND is_active = TRUE',
      [id]
    );

    if (templateCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Template not found' });
    }

    // Check if user already favourited
    const existingFavourite = await req.db.query(
      'SELECT upvote_id FROM TemplateUpvote WHERE template_id = $1 AND user_id = $2',
      [id, req.session.userId]
    );

    if (existingFavourite.rows.length > 0) {
      // Remove favourite
      await req.db.query(
        'DELETE FROM TemplateUpvote WHERE template_id = $1 AND user_id = $2',
        [id, req.session.userId]
      );
      res.json({ favourited: false, message: 'Favourite removed' });
    } else {
      // Add favourite
      await req.db.query(
        'INSERT INTO TemplateUpvote (template_id, user_id) VALUES ($1, $2)',
        [id, req.session.userId]
      );
      res.json({ favourited: true, message: 'Favourite added' });
    }
  } catch (error) {
    logger.error('templates.favourite.toggle_failed', ctx(req, { event: 'templates.favourite.toggle_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to toggle favourite' });
  }
});

/**
 * POST /api/templates/:id/report
 * Report a template for moderation
 */
router.post('/:id/report', requireAuth, async (req, res) => {
  const { id } = req.params;
  const { reason, description } = req.body;

  // Validate reason
  const validReasons = ['offensive', 'spam', 'misleading', 'other'];
  if (!reason || !validReasons.includes(reason)) {
    return res.status(400).json({
      error: 'Invalid reason',
      message: 'Please select a valid report reason'
    });
  }

  try {
    // Check if template exists
    const templateCheck = await req.db.query(
      'SELECT template_id FROM TrialTemplate WHERE template_id = $1',
      [id]
    );

    if (templateCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Template not found' });
    }

    // Check if user already reported
    const existingReport = await req.db.query(
      'SELECT report_id FROM TemplateReport WHERE template_id = $1 AND reported_by = $2',
      [id, req.session.userId]
    );

    if (existingReport.rows.length > 0) {
      return res.status(409).json({
        error: 'Already reported',
        message: 'You have already reported this template'
      });
    }

    await req.db.query(
      `INSERT INTO TemplateReport (template_id, reported_by, reason, description)
       VALUES ($1, $2, $3, $4)`,
      [id, req.session.userId, reason, description?.trim() || null]
    );

    res.status(201).json({
      success: true,
      message: 'Report submitted. Thank you for helping keep our community safe.'
    });
  } catch (error) {
    logger.error('templates.report.submit_failed', ctx(req, { event: 'templates.report.submit_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to submit report' });
  }
});

/**
 * POST /api/templates/from-trial/:trial_id
 * Create a template from an existing trial configuration
 */
router.post('/from-trial/:trial_id', requireAuth, async (req, res) => {
  const { trial_id } = req.params;
  const { template_name, template_description } = req.body;

  // Validate name
  const nameValidation = validateTemplateName(template_name);
  if (!nameValidation.valid) {
    return res.status(400).json({ error: nameValidation.error });
  }

  // Validate description
  const descValidation = validateTemplateDescription(template_description);
  if (!descValidation.valid) {
    return res.status(400).json({ error: descValidation.error });
  }

  try {
    // Get trial configuration
    const trialResult = await req.db.query(
      `SELECT
        t.game_id,
        t.custom_fields,
        t.custom_role_config,
        t.uni_id
      FROM TrialSession t
      WHERE t.trial_session_id = $1`,
      [trial_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Verify user has access to this trial (committee member with manage_teams)
    const permissionCheck = await req.db.query(
      `SELECT 1 FROM UserCommitteeRole ucr
       JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1
       AND cr.uni_id = $2
       AND ucr.is_active = TRUE
       AND (cr.manage_teams = TRUE OR cr.is_admin = TRUE)`,
      [req.session.userId, trial.uni_id]
    );

    if (permissionCheck.rows.length === 0) {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You do not have permission to create a template from this trial'
      });
    }

    // Create the template
    const result = await req.db.query(
      `INSERT INTO TrialTemplate (
        template_name,
        template_description,
        game_id,
        created_by,
        custom_fields,
        custom_role_config
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING template_id`,
      [
        template_name.trim(),
        template_description?.trim() || null,
        trial.game_id,
        req.session.userId,
        trial.custom_fields || '[]',
        trial.custom_role_config || '{}'
      ]
    );

    res.status(201).json({
      success: true,
      template_id: result.rows[0].template_id,
      message: 'Template created from trial configuration'
    });
  } catch (error) {
    logger.error('templates.from_trial.create_failed', ctx(req, { event: 'templates.from_trial.create_failed', error: error.message }));
    res.status(500).json({ error: 'Failed to create template' });
  }
});

export default router;
