/**
 * Admin Premium Management Routes
 * Premium membership grants, revocations, bulk operations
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
const UserIdParams = z.object({ user_id: z.coerce.number().int().positive() });

const GrantBody = z.object({ grant: z.boolean() });

const SecondaryUniBody = z.object({
  secondary_uni_id: z.coerce.number().int().positive().nullable(),
});

// ============================================================================
// PREMIUM MANAGEMENT
// ============================================================================

/**
 * PUT /api/admin/users/:user_id/premium
 * Grant or revoke premium for a user
 * body: { grant: boolean }
 */
router.put('/users/:user_id/premium', validate(UserIdParams, 'params'), validate(GrantBody), async (req, res) => {
  const { user_id } = req.params;
  const { grant } = req.body;

  try {
    const userResult = await req.db.query(
      'SELECT user_id, username, display_name, is_premium FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await req.db.query(
      `UPDATE "User"
       SET is_premium = $1,
           premium_since = CASE WHEN $1 = TRUE AND is_premium = FALSE THEN NOW() ELSE premium_since END
       WHERE user_id = $2`,
      [grant, user_id]
    );

    const actionType = grant ? 'grant_user_premium' : 'revoke_user_premium';
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType,
      targetUserId: parseInt(user_id),
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, is_premium: grant });
  } catch (error) {
    logger.error('admin.user.premium_toggle_failed', ctx(req, { event: 'admin.user.premium_toggle_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update user premium status');
  }
});

/**
 * PUT /api/admin/users/:user_id/secondary-university
 * Set or clear a user's secondary university enrollment (dual enrollment).
 * body: { secondary_uni_id: number | null }
 */
router.put('/users/:user_id/secondary-university', validate(UserIdParams, 'params'), validate(SecondaryUniBody), async (req, res) => {
  const { user_id } = req.params;
  const { secondary_uni_id } = req.body;

  try {
    const userRes = await req.db.query(
      'SELECT user_id, username, uni_id FROM "User" WHERE user_id = $1',
      [user_id]
    );
    if (!userRes.rows.length) return res.status(404).json({ error: 'User not found' });

    const user = userRes.rows[0];
    const newSecondaryId = secondary_uni_id || null;

    if (newSecondaryId !== null) {
      if (newSecondaryId === user.uni_id) {
        return res.status(400).json({ error: 'Secondary university cannot be the same as the primary university' });
      }
      const uniRes = await req.db.query(
        'SELECT uni_id FROM University WHERE uni_id = $1',
        [newSecondaryId]
      );
      if (!uniRes.rows.length) return res.status(404).json({ error: 'University not found' });
    }

    await req.db.query(
      `UPDATE "User" SET secondary_uni_id = $1, active_uni_id = NULL WHERE user_id = $2`,
      [newSecondaryId, user_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'set_secondary_university',
      targetUserId: parseInt(user_id),
      actionDetails: { username: user.username, secondary_uni_id: newSecondaryId },
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, secondary_uni_id: newSecondaryId });
  } catch (error) {
    logger.error('admin.user.secondary_uni_failed', ctx(req, { event: 'admin.user.secondary_uni_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update secondary university');
  }
});

/**
 * PUT /api/admin/universities/:uni_id/premium
 * Grant or revoke premium for a university
 * body: { grant: boolean }
 */
router.put('/universities/:uni_id/premium', validate(UniIdParams, 'params'), validate(GrantBody), async (req, res) => {
  const { uni_id } = req.params;
  const { grant } = req.body;

  try {
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name, is_premium FROM University WHERE uni_id = $1',
      [uni_id]
    );

    if (uniResult.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    await req.db.query(
      `UPDATE University
       SET is_premium = $1,
           premium_since = CASE WHEN $1 = TRUE AND is_premium = FALSE THEN NOW() ELSE premium_since END
       WHERE uni_id = $2`,
      [grant, uni_id]
    );

    const actionType = grant ? 'grant_uni_premium' : 'revoke_uni_premium';
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType,
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, is_premium: grant });
  } catch (error) {
    logger.error('admin.university.premium_toggle_failed', ctx(req, { event: 'admin.university.premium_toggle_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update university premium status');
  }
});

/**
 * PUT /api/admin/universities/:uni_id/hide
 * Toggle university visibility in scrim searches and the universities listing
 * body: { hide: boolean }
 */
router.put('/universities/:uni_id/hide', validate(UniIdParams, 'params'), validate(z.object({ hide: z.boolean() })), async (req, res) => {
  const { uni_id } = req.params;
  const { hide } = req.body;

  try {
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name FROM University WHERE uni_id = $1',
      [uni_id]
    );

    if (uniResult.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    await req.db.query(
      'UPDATE University SET is_hidden = $1 WHERE uni_id = $2',
      [hide, uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: hide ? 'hide_university' : 'unhide_university',
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, is_hidden: hide });
  } catch (error) {
    logger.error('admin.university.hide_toggle_failed', ctx(req, { event: 'admin.university.hide_toggle_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update university visibility');
  }
});

/**
 * PUT /api/admin/universities/:uni_id/disable
 * Toggle university disabled state - blocks committee portal, member dashboard, and public page
 * body: { disable: boolean }
 */
router.put('/universities/:uni_id/disable', validate(UniIdParams, 'params'), validate(z.object({ disable: z.boolean() })), async (req, res) => {
  const { uni_id } = req.params;
  const { disable } = req.body;

  try {
    const uniResult = await req.db.query(
      'SELECT uni_id, uni_name FROM University WHERE uni_id = $1',
      [uni_id]
    );

    if (uniResult.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    await req.db.query(
      'UPDATE University SET is_disabled = $1 WHERE uni_id = $2',
      [disable, uni_id]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: disable ? 'disable_university' : 'enable_university',
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, is_disabled: disable });
  } catch (error) {
    logger.error('admin.university.disable_toggle_failed', ctx(req, { event: 'admin.university.disable_toggle_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update university disabled state');
  }
});

export default router;
