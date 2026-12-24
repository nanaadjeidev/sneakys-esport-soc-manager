/**
 * Admin Characters Management Routes
 * Game character CRUD, character mappings per game, reports and server logs
 * Mounted via server/routes/admin/index.js
 */
import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';
import { createAuditLog } from '../../middleware/adminAuth.js';
import { sendEmailIfPreferred, buildReportReceivedEmail } from '../../utils/email.js';

const router = express.Router();

const GameIdParams = z.object({ game_id: z.coerce.number().int().positive() });
const CharacterIdParams = z.object({ character_id: z.coerce.number().int().positive() });
const ReportIdParams = z.object({ report_id: z.coerce.number().int().positive() });

const CharacterBody = z.object({
  character_name: z.string().min(1),
  character_type: z.string().optional().nullable(),
  icon_url: z.string().optional().nullable(),
  icon_main_url: z.string().optional().nullable(),
  display_order: z.coerce.number().int().optional(),
});

const CharacterUpdateBody = CharacterBody.partial().extend({
  is_active: z.boolean().optional(),
});

const ReportUpdateBody = z.object({
  status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']),
  resolution_note: z.string().optional().nullable(),
});

// Helper function to get client IP address
const getClientIp = (req) => {
  return req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket.remoteAddress ||
    req.ip;
};

// ============================================================================
// Game Characters Management
// ============================================================================

/**
 * GET /api/admin/games/:game_id/characters
 * Get all characters for a game (admin view - includes inactive)
 */
router.get('/games/:game_id/characters', validate(GameIdParams, 'params'), async (req, res) => {
  const { game_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        gc.character_id,
        gc.character_name,
        gc.character_type,
        gc.icon_url,
        gc.icon_main_url,
        gc.is_active,
        gc.display_order,
        gc.created_at,
        g.game_name
       FROM GameCharacter gc
       JOIN Game g ON gc.game_id = g.game_id
       WHERE gc.game_id = $1
       ORDER BY gc.display_order, gc.character_name`,
      [game_id]
    );

    res.json({ characters: result.rows });
  } catch (error) {
    logger.error('admin.characters.fetch_failed', ctx(req, { event: 'admin.characters.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch characters');
  }
});

/**
 * POST /api/admin/games/:game_id/characters
 * Add new character to a game
 */
router.post('/games/:game_id/characters', validate(GameIdParams, 'params'), validate(CharacterBody), async (req, res) => {
  const { game_id } = req.params;
  const { character_name, character_type, icon_url, icon_main_url, display_order } = req.body;

  try {
    // Check if game exists
    const gameCheck = await req.db.query(
      'SELECT game_id, game_name FROM Game WHERE game_id = $1',
      [game_id]
    );

    if (gameCheck.rows.length === 0) {
      return sendError(res, 404, 'Game not found');
    }

    const game = gameCheck.rows[0];

    // Insert new character
    const result = await req.db.query(
      `INSERT INTO GameCharacter (
        game_id,
        character_name,
        character_type,
        icon_url,
        icon_main_url,
        display_order,
        is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, TRUE)
      RETURNING character_id, character_name, character_type, icon_url, icon_main_url, display_order, is_active, created_at`,
      [
        game_id,
        character_name.trim(),
        character_type?.trim() || null,
        icon_url?.trim() || null,
        icon_main_url?.trim() || null,
        display_order || 0
      ]
    );

    const character = result.rows[0];

    // Log to audit trail
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'create_game_character', actionDetails: { character_id: character.character_id, character_name: character.character_name, game_name: game.game_name }, ipAddress: getClientIp(req) });

    res.status(201).json({
      success: true,
      character
    });
  } catch (error) {
    logger.error('admin.character.create_failed', ctx(req, { event: 'admin.character.create_failed', error: error?.message || String(error) }));

    // Handle unique constraint violation
    if (error.code === '23505') {
      return sendError(res, 409, 'Character already exists');
    }

    sendError(res, 500, 'Failed to create character');
  }
});

/**
 * PUT /api/admin/games/:game_id/characters/:character_id
 * Update an existing character
 */
router.put('/games/:game_id/characters/:character_id', validate(GameIdParams.merge(CharacterIdParams), 'params'), validate(CharacterUpdateBody), async (req, res) => {
  const { game_id, character_id } = req.params;
  const { character_name, character_type, icon_url, icon_main_url, display_order, is_active } = req.body;

  try {
    // Get existing character data
    const existingResult = await req.db.query(
      `SELECT gc.*, g.game_name
       FROM GameCharacter gc
       JOIN Game g ON gc.game_id = g.game_id
       WHERE gc.character_id = $1 AND gc.game_id = $2`,
      [character_id, game_id]
    );

    if (existingResult.rows.length === 0) {
      return sendError(res, 404, 'Character not found');
    }

    const oldData = existingResult.rows[0];

    // Build update query dynamically
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (character_name !== undefined) {
      updates.push(`character_name = $${paramCount}`);
      values.push(character_name.trim());
      paramCount++;
    }

    if (character_type !== undefined) {
      updates.push(`character_type = $${paramCount}`);
      values.push(character_type?.trim() || null);
      paramCount++;
    }

    if (icon_url !== undefined) {
      updates.push(`icon_url = $${paramCount}`);
      values.push(icon_url?.trim() || null);
      paramCount++;
    }

    if (icon_main_url !== undefined) {
      updates.push(`icon_main_url = $${paramCount}`);
      values.push(icon_main_url?.trim() || null);
      paramCount++;
    }

    if (display_order !== undefined) {
      updates.push(`display_order = $${paramCount}`);
      values.push(display_order);
      paramCount++;
    }

    if (is_active !== undefined) {
      updates.push(`is_active = $${paramCount}`);
      values.push(is_active);
      paramCount++;
    }

    if (updates.length === 0) {
      return sendError(res, 400, 'No fields to update');
    }

    // Add character_id and game_id to values
    values.push(character_id);
    values.push(game_id);

    const result = await req.db.query(
      `UPDATE GameCharacter
       SET ${updates.join(', ')}
       WHERE character_id = $${paramCount} AND game_id = $${paramCount + 1}
       RETURNING character_id, character_name, character_type, icon_url, icon_main_url, display_order, is_active, created_at`,
      values
    );

    const updatedCharacter = result.rows[0];

    // Log to audit trail
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'update_game_character', actionDetails: { character_id, character_name: updatedCharacter.character_name, game_name: oldData.game_name }, ipAddress: getClientIp(req) });

    res.json({
      success: true,
      character: updatedCharacter
    });
  } catch (error) {
    logger.error('admin.character.update_failed', ctx(req, { event: 'admin.character.update_failed', error: error?.message || String(error) }));

    // Handle unique constraint violation
    if (error.code === '23505') {
      return sendError(res, 409, 'Character name already exists');
    }

    sendError(res, 500, 'Failed to update character');
  }
});

/**
 * DELETE /api/admin/games/:game_id/characters/:character_id
 * Soft delete a character (set is_active = false)
 */
router.delete('/games/:game_id/characters/:character_id', validate(GameIdParams.merge(CharacterIdParams), 'params'), async (req, res) => {
  const { game_id, character_id } = req.params;

  try {
    // Get character data before deletion
    const existingResult = await req.db.query(
      `SELECT gc.*, g.game_name
       FROM GameCharacter gc
       JOIN Game g ON gc.game_id = g.game_id
       WHERE gc.character_id = $1 AND gc.game_id = $2`,
      [character_id, game_id]
    );

    if (existingResult.rows.length === 0) {
      return sendError(res, 404, 'Character not found');
    }

    const character = existingResult.rows[0];

    // Soft delete (set is_active = false)
    await req.db.query(
      'UPDATE GameCharacter SET is_active = FALSE WHERE character_id = $1 AND game_id = $2',
      [character_id, game_id]
    );

    // Log to audit trail
    await createAuditLog(req.db, { adminUserId: req.session.userId, actionType: 'delete_game_character', actionDetails: { character_id, character_name: character.character_name, game_name: character.game_name }, ipAddress: getClientIp(req) });

    res.json({
      success: true,
      message: 'Character deactivated successfully'
    });
  } catch (error) {
    logger.error('admin.character.delete_failed', ctx(req, { event: 'admin.character.delete_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to delete character');
  }
});

/**
 * GET /api/admin/reports
 * Paginated list of platform reports, filterable by status and type.
 */
router.get('/reports', async (req, res) => {
  const { status, type, page = '1', limit = '25' } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`pr.status = $${params.length}`);
  }
  if (type) {
    params.push(type);
    conditions.push(`pr.report_type = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const countRes = await req.db.query(
      `SELECT COUNT(*) FROM platform_report pr ${where}`,
      params
    );
    const total = parseInt(countRes.rows[0].count);

    const paramsCopy = [...params];
    paramsCopy.push(parseInt(limit), offset);

    const result = await req.db.query(
      `SELECT
         pr.report_id, pr.report_type, pr.target_id, pr.reason, pr.description,
         pr.status, pr.created_at, pr.resolved_at, pr.resolution_note,
         reporter.user_id AS reporter_id, reporter.username AS reporter_username,
         reporter.display_name AS reporter_display_name,
         resolver.username AS resolver_username
       FROM platform_report pr
       JOIN "User" reporter ON reporter.user_id = pr.reported_by
       LEFT JOIN "User" resolver ON resolver.user_id = pr.resolved_by
       ${where}
       ORDER BY pr.created_at DESC
       LIMIT $${paramsCopy.length - 1} OFFSET $${paramsCopy.length}`,
      paramsCopy
    );
    res.json({ reports: result.rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (error) {
    logger.error('admin.reports.fetch_failed', ctx(req, { event: 'admin.reports.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch reports');
  }
});

/**
 * PUT /api/admin/reports/:report_id
 * Update report status / resolution note.
 */
router.put('/reports/:report_id', validate(ReportIdParams, 'params'), validate(ReportUpdateBody), async (req, res) => {
  const { report_id } = req.params;
  const { status, resolution_note } = req.body;

  try {
    const isClosing = status === 'resolved' || status === 'dismissed';
    const result = await req.db.query(
      `UPDATE platform_report
       SET status = $1,
           resolution_note = $2,
           resolved_by = CASE WHEN $3 THEN $4 ELSE resolved_by END,
           resolved_at  = CASE WHEN $3 THEN NOW() ELSE resolved_at END
       WHERE report_id = $5
       RETURNING *`,
      [status, resolution_note || null, isClosing, req.session.userId, report_id]
    );
    if (!result.rows.length) return sendError(res, 404, 'Report not found');

    if (isClosing) {
      const rep = result.rows[0];
      sendEmailIfPreferred(req.db, rep.reported_by, 'report_received', () =>
        buildReportReceivedEmail({ reportType: rep.report_type, status: rep.status, resolutionNote: rep.resolution_note || null })
      );
    }

    res.json({ report: result.rows[0] });
  } catch (error) {
    logger.error('admin.report.update_failed', ctx(req, { event: 'admin.report.update_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update report');
  }
});

/**
 * GET /api/admin/server-logs
 * View application-level server logs (warn/error) captured by Winston.
 * Query params: level, category, search, start_date, end_date, status_code, method, page, limit
 */
router.get('/server-logs', async (req, res) => {
  const {
    level,
    category,
    search,
    start_date,
    end_date,
    status_code,
    method,
    page = 1,
    limit = 50,
  } = req.query;

  const safeLimit = Math.min(Math.max(parseInt(limit) || 50, 1), 200);
  const safePage = Math.max(parseInt(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  try {
    const conditions = [];
    const values = [];
    let p = 1;

    const VALID_LEVELS = ['error', 'warn', 'info', 'http', 'debug'];
    if (level && VALID_LEVELS.includes(level)) {
      conditions.push(`level = $${p++}`);
      values.push(level);
    }
    const VALID_CATEGORIES = ['discord', 'http', 'trial', 'team', 'auth', 'welfare', 'system', 'scrim'];
    if (category && VALID_CATEGORIES.includes(category)) {
      conditions.push(`category = $${p++}`);
      values.push(category);
    }
    if (search) {
      conditions.push(`(message ILIKE $${p} OR meta::text ILIKE $${p})`);
      p++;
      values.push(`%${search.slice(0, 100)}%`);
    }
    if (start_date) {
      conditions.push(`created_at >= $${p++}`);
      values.push(start_date);
    }
    if (end_date) {
      conditions.push(`created_at <= $${p++}`);
      values.push(end_date);
    }
    // status_code: exact match ("404") or range prefix ("4xx", "5xx")
    if (status_code) {
      const exact = parseInt(status_code);
      const rangeMatch = /^([2-5])xx$/i.exec(status_code);
      if (!isNaN(exact) && exact >= 100 && exact <= 599) {
        conditions.push(`(meta->>'status')::int = $${p++}`);
        values.push(exact);
      } else if (rangeMatch) {
        const base = parseInt(rangeMatch[1]) * 100;
        conditions.push(`(meta->>'status')::int BETWEEN $${p} AND $${p + 1}`);
        p += 2;
        values.push(base, base + 99);
      }
    }
    // method: exact HTTP verb filter (uppercase enforced)
    const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
    if (method && HTTP_METHODS.includes(method.toUpperCase())) {
      conditions.push(`meta->>'method' = $${p++}`);
      values.push(method.toUpperCase());
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await req.db.query(
      `SELECT COUNT(*) FROM server_log ${where}`,
      values
    );
    const total = parseInt(countResult.rows[0].count);

    values.push(safeLimit, offset);
    const result = await req.db.query(
      `SELECT id, level, category, message, meta, created_at
       FROM server_log
       ${where}
       ORDER BY created_at DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      values
    );

    res.json({
      logs: result.rows,
      pagination: { page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) },
    });
  } catch (error) {
    logger.error('admin.server_logs.fetch_failed', ctx(req, { event: 'admin.server_logs.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch server logs');
  }
});

/**
 * DELETE /api/admin/server-logs
 * Clear all server logs (or logs older than N days via ?older_than_days=7).
 */
router.delete('/server-logs', async (req, res) => {
  const days = parseInt(req.query.older_than_days);
  try {
    if (days && days > 0) {
      await req.db.query(
        `DELETE FROM server_log WHERE created_at < NOW() - ($1 || ' days')::interval`,
        [days]
      );
    } else {
      await req.db.query('TRUNCATE server_log');
    }
    res.json({ success: true });
  } catch (error) {
    logger.error('admin.server_logs.clear_failed', ctx(req, { event: 'admin.server_logs.clear_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to clear server logs');
  }
});

export default router;
