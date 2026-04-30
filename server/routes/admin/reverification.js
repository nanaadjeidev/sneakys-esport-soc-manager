/**
 * Admin Reverification Routes
 * Student email reverification and platform-wide reverification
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

const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });

// Helper function to get client IP address
const getClientIp = (req) => {
  return req.headers['x-forwarded-for']?.split(',')[0] ||
    req.socket.remoteAddress ||
    req.ip;
};

// ─── Student Reverification (single university) ──────────────────────────────

/**
 * GET /api/admin/universities/:uni_id/reverification
 * Get current reverification campaign status for a university.
 */
router.get('/universities/:uni_id/reverification', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
         COUNT(*) FILTER (WHERE needs_reverification = TRUE) AS pending_count,
         COUNT(*) FILTER (WHERE needs_reverification = FALSE AND is_alumni = FALSE) AS verified_count,
         COUNT(*) FILTER (WHERE is_alumni = TRUE) AS alumni_count,
         COUNT(*) AS total_count
       FROM "User"
       WHERE uni_id = $1 OR secondary_uni_id = $1`,
      [uni_id]
    );

    res.json({ stats: result.rows[0] });
  } catch (error) {
    logger.error('admin.reverification.stats_failed', ctx(req, { uniId: uni_id, error: error?.message }));
    sendError(res, 500, 'Failed to fetch reverification stats');
  }
});

/**
 * POST /api/admin/universities/:uni_id/reverification/start
 * Start a reverification campaign - flags all non-alumni students.
 */
router.post('/universities/:uni_id/reverification/start', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const uniCheck = await req.db.query('SELECT uni_name FROM university WHERE uni_id = $1', [uni_id]);
    if (uniCheck.rows.length === 0) return sendError(res, 404, 'University not found');

    const updateResult = await req.db.query(
      `UPDATE "User"
       SET needs_reverification = TRUE
       WHERE (uni_id = $1 OR secondary_uni_id = $1)
         AND is_alumni = FALSE
         AND needs_reverification = FALSE
       RETURNING user_id`,
      [uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_started',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        uni_name: uniCheck.rows[0].uni_name,
        flagged_count: updateResult.rowCount,
      },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.reverification.started', ctx(req, {
      event: 'admin.reverification.started',
      uniId: uni_id,
      flaggedCount: updateResult.rowCount,
    }));

    res.json({ success: true, flagged_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.start_failed', ctx(req, { uniId: uni_id, error: error?.message }));
    sendError(res, 500, 'Failed to start reverification campaign');
  }
});

/**
 * POST /api/admin/universities/:uni_id/reverification/convert
 * Convert all users who still need reverification to alumni.
 */
router.post('/universities/:uni_id/reverification/convert', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const uniCheck = await req.db.query('SELECT uni_name FROM university WHERE uni_id = $1', [uni_id]);
    if (uniCheck.rows.length === 0) return sendError(res, 404, 'University not found');

    const updateResult = await req.db.query(
      `UPDATE "User"
       SET is_alumni = TRUE, needs_reverification = FALSE
       WHERE (uni_id = $1 OR secondary_uni_id = $1)
         AND needs_reverification = TRUE
       RETURNING user_id`,
      [uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_converted',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        uni_name: uniCheck.rows[0].uni_name,
        converted_count: updateResult.rowCount,
      },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.reverification.converted', ctx(req, {
      event: 'admin.reverification.converted',
      uniId: uni_id,
      convertedCount: updateResult.rowCount,
    }));

    res.json({ success: true, converted_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.convert_failed', ctx(req, { uniId: uni_id, error: error?.message }));
    sendError(res, 500, 'Failed to convert users to alumni');
  }
});

/**
 * POST /api/admin/universities/:uni_id/reverification/clear
 * Cancel the current reverification campaign (clears all pending flags).
 */
router.post('/universities/:uni_id/reverification/clear', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const updateResult = await req.db.query(
      `UPDATE "User"
       SET needs_reverification = FALSE
       WHERE (uni_id = $1 OR secondary_uni_id = $1)
         AND needs_reverification = TRUE
       RETURNING user_id`,
      [uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_cleared',
      targetUniId: parseInt(uni_id),
      actionDetails: { cleared_count: updateResult.rowCount },
      ipAddress: getClientIp(req)
    });

    res.json({ success: true, cleared_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.clear_failed', ctx(req, { uniId: uni_id, error: error?.message }));
    sendError(res, 500, 'Failed to clear reverification campaign');
  }
});

// ─── Platform-wide Reverification (all universities) ──────────────────────────

router.get('/reverification/all', async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT
         COUNT(*) FILTER (WHERE needs_reverification = TRUE) AS pending_count,
         COUNT(*) FILTER (WHERE needs_reverification = FALSE AND is_alumni = FALSE) AS verified_count,
         COUNT(*) FILTER (WHERE is_alumni = TRUE) AS alumni_count,
         COUNT(*) AS total_count
       FROM "User"
       WHERE uni_id IS NOT NULL`
    );
    res.json({ stats: result.rows[0] });
  } catch (error) {
    logger.error('admin.reverification.all_stats_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to fetch platform-wide reverification stats');
  }
});

router.post('/reverification/all/start', async (req, res) => {
  try {
    const updateResult = await req.db.query(
      `UPDATE "User"
       SET needs_reverification = TRUE
       WHERE uni_id IS NOT NULL
         AND is_alumni = FALSE
         AND needs_reverification = FALSE
       RETURNING user_id`
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_started',
      actionDetails: { scope: 'platform_wide', flagged_count: updateResult.rowCount },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.reverification.all_started', ctx(req, { event: 'admin.reverification.all_started', flaggedCount: updateResult.rowCount }));
    res.json({ success: true, flagged_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.all_start_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to start platform-wide reverification campaign');
  }
});

router.post('/reverification/all/convert', async (req, res) => {
  try {
    const updateResult = await req.db.query(
      `UPDATE "User"
       SET is_alumni = TRUE, needs_reverification = FALSE
       WHERE needs_reverification = TRUE
       RETURNING user_id`
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_converted',
      targetUniId: null,
      actionDetails: { scope: 'platform_wide', converted_count: updateResult.rowCount },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.reverification.all_converted', ctx(req, { event: 'admin.reverification.all_converted', convertedCount: updateResult.rowCount }));
    res.json({ success: true, converted_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.all_convert_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to convert platform-wide users to alumni');
  }
});

router.post('/reverification/all/clear', async (req, res) => {
  try {
    const updateResult = await req.db.query(
      `UPDATE "User"
       SET needs_reverification = FALSE
       WHERE needs_reverification = TRUE
       RETURNING user_id`
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'reverification_campaign_cleared',
      actionDetails: { scope: 'platform_wide', cleared_count: updateResult.rowCount },
      ipAddress: getClientIp(req)
    });

    res.json({ success: true, cleared_count: updateResult.rowCount });
  } catch (error) {
    logger.error('admin.reverification.all_clear_failed', ctx(req, { error: error?.message }));
    sendError(res, 500, 'Failed to clear platform-wide reverification campaign');
  }
});

export default router;
