/**
 * Admin Analytics & Audit Log Routes
 * Report handling, platform analytics, audit log retrieval
 * Mounted via server/routes/admin/index.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { createAuditLog, requirePlatformAdmin } from '../../middleware/adminAuth.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { sendError } from '../../utils/errorResponse.js';
import { sendEmailIfPreferred, buildReportReceivedEmail } from '../../utils/email.js';

const router = express.Router();

// --- Helpers ---

// Helper function to get client IP address
function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  return forwarded ? forwarded.split(',')[0].trim() : req.ip;
}

// --- Schemas ---

const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });
const ReportIdParams = z.object({ report_id: z.coerce.number().int().positive() });

const ReportUpdateBody = z.object({
  status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']),
  resolution_note: z.string().optional().nullable(),
});

// ============================================================================
// ANALYTICS & AUDIT LOGS
// ============================================================================

/**
 * GET /api/admin/stats
 * Platform-wide statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const stats = {};

    // Total universities
    const uniCount = await req.db.query('SELECT COUNT(*) FROM University');
    stats.universities = parseInt(uniCount.rows[0].count);

    // Total users
    const userCount = await req.db.query('SELECT COUNT(*) FROM "User"');
    stats.users = parseInt(userCount.rows[0].count);

    // Verified users
    const verifiedCount = await req.db.query('SELECT COUNT(*) FROM "User" WHERE verified = TRUE');
    stats.verifiedUsers = parseInt(verifiedCount.rows[0].count);

    // Platform admins
    const adminCount = await req.db.query('SELECT COUNT(*) FROM "User" WHERE is_platform_admin = TRUE');
    stats.admins = parseInt(adminCount.rows[0].count);

    // Teams
    const teamCount = await req.db.query('SELECT COUNT(*) FROM Team');
    stats.teams = parseInt(teamCount.rows[0].count);

    // Active committee members
    const committeeCount = await req.db.query('SELECT COUNT(DISTINCT user_id) FROM UserCommitteeRole WHERE is_active = TRUE');
    stats.activeCommitteeMembers = parseInt(committeeCount.rows[0].count);

    // Premium counts
    const premiumUsersCount = await req.db.query('SELECT COUNT(*) FROM "User" WHERE is_premium = TRUE');
    stats.premium_users = parseInt(premiumUsersCount.rows[0].count);

    const premiumUnisCount = await req.db.query('SELECT COUNT(*) FROM University WHERE is_premium = TRUE');
    stats.premium_universities = parseInt(premiumUnisCount.rows[0].count);

    res.json({ stats });
  } catch (error) {
    logger.error('admin.stats.fetch_failed', ctx(req, { event: 'admin.stats.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch statistics');
  }
});

/**
 * GET /api/admin/audit-logs
 * View admin action audit logs
 * Query params: admin_user_id, action_type, start_date, end_date, page, limit
 */
router.get('/audit-logs', async (req, res) => {
  const {
    admin_user_id,
    action_type,
    start_date,
    end_date,
    page = 1,
    limit = 50
  } = req.query;

  try {
    const conditions = [];
    const values = [];
    let paramCount = 1;

    if (admin_user_id) {
      conditions.push(`admin_user_id = $${paramCount++}`);
      values.push(admin_user_id);
    }
    if (action_type) {
      conditions.push(`action_type = $${paramCount++}`);
      values.push(action_type);
    }
    if (start_date) {
      conditions.push(`created_at >= $${paramCount++}`);
      values.push(start_date);
    }
    if (end_date) {
      conditions.push(`created_at <= $${paramCount++}`);
      values.push(end_date);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count
    const countResult = await req.db.query(
      `SELECT COUNT(*) FROM AdminAuditLog ${whereClause}`,
      values
    );
    const total = parseInt(countResult.rows[0].count);

    // Get paginated logs
    const offset = (page - 1) * limit;
    values.push(limit, offset);

    const result = await req.db.query(
      `SELECT
        aal.log_id,
        aal.admin_user_id,
        au.username as admin_username,
        au.display_name as admin_display_name,
        aal.action_type,
        aal.target_user_id,
        tu.username as target_username,
        aal.target_uni_id,
        uni.uni_name as target_uni_name,
        aal.action_details,
        aal.ip_address,
        aal.created_at
      FROM AdminAuditLog aal
      LEFT JOIN "User" au ON aal.admin_user_id = au.user_id
      LEFT JOIN "User" tu ON aal.target_user_id = tu.user_id
      LEFT JOIN University uni ON aal.target_uni_id = uni.uni_id
      ${whereClause}
      ORDER BY aal.created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}`,
      values
    );

    res.json({
      logs: result.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error('admin.audit_logs.fetch_failed', ctx(req, { event: 'admin.audit_logs.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch audit logs');
  }
});

/**
 * GET /api/admin/reports
 * Paginated list of platform reports, filterable by status and type.
 */
router.get('/reports', requirePlatformAdmin, async (req, res) => {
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
router.put('/reports/:report_id', requirePlatformAdmin, validate(ReportIdParams, 'params'), validate(ReportUpdateBody), async (req, res) => {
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
    if (!result.rows.length) return res.status(404).json({ error: 'Report not found' });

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

export default router;
