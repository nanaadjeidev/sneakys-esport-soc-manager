/**
 * Admin Templates Management Routes
 * University page template management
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

const IdParams = z.object({ id: z.coerce.number().int().positive() });

const TemplateFlagsBody = z.object({
  is_official: z.boolean().optional(),
  is_featured: z.boolean().optional(),
});

// Helper function to get client IP address
const getClientIp = (req) => {
  return req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket.remoteAddress ||
    req.ip;
};

/**
 * GET /api/admin/templates
 * List all templates with pagination, search, and filtering.
 */
router.get('/templates', async (req, res) => {
  const {
    search,
    game_id,
    official_only,
    featured_only,
    page = 1,
    limit = 20,
  } = req.query;

  const offset = (parseInt(page) - 1) * parseInt(limit);
  const params = [];
  let paramIndex = 1;
  let whereClause = 'WHERE 1=1';

  if (search) {
    whereClause += ` AND (t.template_name ILIKE $${paramIndex} OR t.template_description ILIKE $${paramIndex})`;
    params.push(`%${search}%`);
    paramIndex++;
  }
  if (game_id) {
    whereClause += ` AND t.game_id = $${paramIndex++}`;
    params.push(parseInt(game_id));
  }
  if (official_only === 'true') {
    whereClause += ' AND t.is_official = TRUE';
  }
  if (featured_only === 'true') {
    whereClause += ' AND t.is_featured = TRUE';
  }

  try {
    const countResult = await req.db.query(
      `SELECT COUNT(*) FROM TrialTemplate t ${whereClause}`,
      params
    );
    const totalCount = parseInt(countResult.rows[0].count);

    const result = await req.db.query(
      `SELECT
        t.template_id,
        t.template_name,
        t.template_description,
        t.game_id,
        g.game_name,
        t.is_official,
        t.is_featured,
        t.is_active,
        t.upvote_count,
        t.usage_count,
        t.created_at,
        u.username AS creator_name,
        u.user_id AS creator_id
      FROM TrialTemplate t
      JOIN Game g ON t.game_id = g.game_id
      LEFT JOIN "User" u ON t.created_by = u.user_id
      ${whereClause}
      ORDER BY t.is_official DESC, t.is_featured DESC, t.created_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
      [...params, parseInt(limit), offset]
    );

    res.json({
      templates: result.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: totalCount,
        totalPages: Math.ceil(totalCount / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error('admin.templates.fetch_failed', ctx(req, { event: 'admin.templates.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch templates');
  }
});

/**
 * PUT /api/admin/templates/:id/flags
 * Set is_official and/or is_featured flags on a template.
 * Body: { is_official?: boolean, is_featured?: boolean }
 */
router.put('/templates/:id/flags', validate(IdParams, 'params'), validate(TemplateFlagsBody), async (req, res) => {
  const { id } = req.params;
  const { is_official, is_featured } = req.body;

  if (is_official === undefined && is_featured === undefined) {
    return sendError(res, 400, 'Provide at least one flag to update (is_official or is_featured)');
  }

  try {
    const templateCheck = await req.db.query(
      'SELECT template_id, template_name, is_official, is_featured FROM TrialTemplate WHERE template_id = $1',
      [id]
    );

    if (templateCheck.rows.length === 0) {
      return sendError(res, 404, 'Template not found');
    }

    const current = templateCheck.rows[0];
    const updates = [];
    const params = [];
    let paramIndex = 1;

    if (is_official !== undefined) {
      updates.push(`is_official = $${paramIndex++}`);
      params.push(Boolean(is_official));
    }
    if (is_featured !== undefined) {
      updates.push(`is_featured = $${paramIndex++}`);
      params.push(Boolean(is_featured));
    }

    params.push(id);
    await req.db.query(
      `UPDATE TrialTemplate SET ${updates.join(', ')} WHERE template_id = $${paramIndex}`,
      params
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'update_template_flags',
      actionDetails: {
        template_id: parseInt(id),
        template_name: current.template_name,
        changes: { is_official, is_featured },
        previous: { is_official: current.is_official, is_featured: current.is_featured },
      },
      ipAddress: getClientIp(req),
    });

    logger.info('admin.templates.flags_updated', ctx(req, {
      event: 'admin.templates.flags_updated',
      template_id: id,
      is_official,
      is_featured,
    }));

    res.json({ success: true, message: 'Template flags updated' });
  } catch (error) {
    logger.error('admin.templates.flags_update_failed', ctx(req, { event: 'admin.templates.flags_update_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update template flags');
  }
});

/**
 * DELETE /api/admin/templates/:id
 * Force-delete any template (including official ones). Requires platform admin.
 */
router.delete('/templates/:id', validate(IdParams, 'params'), async (req, res) => {
  const { id } = req.params;

  try {
    const templateCheck = await req.db.query(
      'SELECT template_id, template_name, is_official FROM TrialTemplate WHERE template_id = $1',
      [id]
    );

    if (templateCheck.rows.length === 0) {
      return sendError(res, 404, 'Template not found');
    }

    const template = templateCheck.rows[0];

    await req.db.query('DELETE FROM TrialTemplate WHERE template_id = $1', [id]);

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'delete_template',
      actionDetails: {
        template_id: parseInt(id),
        template_name: template.template_name,
        was_official: template.is_official,
      },
      ipAddress: getClientIp(req),
    });

    logger.info('admin.templates.deleted', ctx(req, {
      event: 'admin.templates.deleted',
      template_id: id,
      template_name: template.template_name,
      was_official: template.is_official,
    }));

    res.json({ success: true, message: 'Template deleted' });
  } catch (error) {
    logger.error('admin.templates.delete_failed', ctx(req, { event: 'admin.templates.delete_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to delete template');
  }
});

export default router;
