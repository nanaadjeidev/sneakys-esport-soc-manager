/**
 * Admin Users Routes
 * User search, detail, banning, verification, role management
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

const UserIdParams = z.object({ user_id: z.coerce.number().int().positive() });
const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });

const UserAlumniBody = z.object({ is_alumni: z.boolean() });

const SetStudentEmailBody = z.object({
  university_email: z.string().trim().toLowerCase().email('Must be a valid email address').max(255),
  uni_id: z.coerce.number().int().positive(),
});

const ChangeEmailBody = z.object({
  university_email: z.string().trim().toLowerCase().email('Must be a valid email address').max(255),
});

const UserUniversityBody = z.object({
  uni_id: z.coerce.number().int().positive().nullable(),
});

const AssignManagerBody = z.object({
  uni_id: z.coerce.number().int().positive(),
});

// ============================================================================
// USER MANAGEMENT
// ============================================================================

/**
 * GET /api/admin/users
 * Search and list users with filters
 * Query params: search, uni_id, verified, is_admin, page, limit
 */
router.get('/users', async (req, res) => {
  const {
    search = '',
    uni_id,
    no_uni,
    verified,
    is_admin,
    page = 1,
    limit = 50
  } = req.query;

  try {
    const conditions = [];
    const values = [];
    let paramCount = 1;

    // Search by username, display_name, or email
    if (search) {
      conditions.push(`(
        username ILIKE $${paramCount} OR
        display_name ILIKE $${paramCount} OR
        university_email ILIKE $${paramCount}
      )`);
      values.push(`%${search}%`);
      paramCount++;
    }

    // Filter by university
    if (uni_id) {
      conditions.push(`uni_id = $${paramCount}`);
      values.push(uni_id);
      paramCount++;
    } else if (no_uni === 'true') {
      conditions.push(`uni_id IS NULL`);
    }

    // Filter by verified status
    if (verified !== undefined) {
      conditions.push(`verified = $${paramCount}`);
      values.push(verified === 'true');
      paramCount++;
    }

    // Filter by admin status
    if (is_admin !== undefined) {
      conditions.push(`is_platform_admin = $${paramCount}`);
      values.push(is_admin === 'true');
      paramCount++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count
    const countResult = await req.db.query(
      `SELECT COUNT(*) FROM "User" ${whereClause}`,
      values
    );
    const total = parseInt(countResult.rows[0].count);

    // Get paginated results
    const offset = (page - 1) * limit;
    values.push(limit, offset);

    const result = await req.db.query(
      `SELECT
        user_id,
        username,
        display_name,
        discord_id,
        avatar_url,
        university_email,
        personal_email,
        uni_id,
        verified,
        is_alumni,
        is_platform_admin,
        created_at,
        (SELECT uni_name FROM University WHERE University.uni_id = "User".uni_id) as university_name,
        (SELECT COUNT(DISTINCT team_id) FROM TeamUser WHERE TeamUser.user_id = "User".user_id AND TeamUser.is_active = TRUE) as team_count,
        (SELECT COUNT(DISTINCT role_id) FROM UserCommitteeRole WHERE UserCommitteeRole.user_id = "User".user_id AND UserCommitteeRole.is_active = TRUE) as committee_count
      FROM "User"
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}`,
      values
    );

    res.json({
      users: result.rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error('admin.users.fetch_failed', ctx(req, { event: 'admin.users.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch users');
  }
});

/**
 * GET /api/admin/users/:user_id
 * Get detailed user information including roles and teams
 */
router.get('/users/:user_id', validate(UserIdParams, 'params'), async (req, res) => {
  const { user_id } = req.params;

  try {
    // Get user info
    const userResult = await req.db.query(
      `SELECT
        user_id,
        username,
        display_name,
        discord_id,
        avatar_url,
        university_email,
        personal_email,
        uni_id,
        secondary_uni_id,
        active_uni_id,
        verified,
        is_alumni,
        is_platform_admin,
        is_premium,
        created_at,
        (SELECT uni_name FROM University WHERE University.uni_id = "User".uni_id) as university_name,
        (SELECT uni_name FROM University WHERE University.uni_id = "User".secondary_uni_id) as secondary_university_name
      FROM "User"
      WHERE user_id = $1`,
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get current roles
    const rolesResult = await req.db.query(
      `SELECT
        ucr.role_id,
        cr.role_name as committee_role,
        u.uni_name as committee_name,
        ucr.assigned_at as start_date
      FROM UserCommitteeRole ucr
      JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
      JOIN University u ON cr.uni_id = u.uni_id
      WHERE ucr.user_id = $1 AND ucr.is_active = TRUE
      ORDER BY cr.role_order`,
      [user_id]
    );

    // Get team memberships (if Team table exists - simplified query)
    const teamsResult = await req.db.query(
      `SELECT
        t.team_id,
        t.team_name,
        g.game_name
      FROM Team t
      LEFT JOIN Game g ON t.game_id = g.game_id
      WHERE t.is_active = TRUE AND t.team_id IN (
        SELECT DISTINCT team_id FROM TeamUser WHERE user_id = $1 AND is_active = TRUE
      )`,
      [user_id]
    ).catch(() => ({ rows: [] })); // Gracefully handle if TeamUser doesn't exist

    // Combine user data with teams and committees
    const userWithDetails = {
      ...userResult.rows[0],
      teams: teamsResult.rows,
      committees: rolesResult.rows
    };

    res.json({
      user: userWithDetails
    });
  } catch (error) {
    logger.error('admin.user.detail_failed', ctx(req, { event: 'admin.user.detail_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch user details');
  }
});

/**
 * POST /api/admin/users/:user_id/promote-admin
 * Promote user to platform admin
 */
router.post('/users/:user_id/promote-admin', validate(UserIdParams, 'params'), async (req, res) => {
  const { user_id } = req.params;

  try {
    const result = await req.db.query(
      `UPDATE "User"
       SET is_platform_admin = TRUE
       WHERE user_id = $1 AND is_platform_admin = FALSE
       RETURNING user_id, username, display_name, is_platform_admin`,
      [user_id]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'User not found or already admin' });
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'promote_admin',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username },
      ipAddress: getClientIp(req)
    });

    // Re-sync support server roles to assign admin role
    req.app.locals.discordBot?.getFeature?.('supportServerSync')
      ?.syncUserByPlatformId(parseInt(user_id));

    res.json({ user: result.rows[0] });
  } catch (error) {
    logger.error('admin.user.promote_failed', ctx(req, { event: 'admin.user.promote_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to promote admin');
  }
});

/**
 * POST /api/admin/users/:user_id/demote-admin
 * Remove platform admin status
 */
router.post('/users/:user_id/demote-admin', validate(UserIdParams, 'params'), async (req, res) => {
  const { user_id } = req.params;

  try {
    // Prevent self-demotion
    if (parseInt(user_id) === req.adminUser.userId) {
      return res.status(400).json({ error: 'Cannot demote yourself' });
    }

    const result = await req.db.query(
      `UPDATE "User"
       SET is_platform_admin = FALSE
       WHERE user_id = $1 AND is_platform_admin = TRUE
       RETURNING user_id, username, display_name, is_platform_admin`,
      [user_id]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'User not found or not admin' });
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'demote_admin',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username },
      ipAddress: getClientIp(req)
    });

    // Re-sync support server roles to remove admin role
    req.app.locals.discordBot?.getFeature?.('supportServerSync')
      ?.syncUserByPlatformId(parseInt(user_id));

    res.json({ user: result.rows[0] });
  } catch (error) {
    logger.error('admin.user.demote_failed', ctx(req, { event: 'admin.user.demote_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to demote admin');
  }
});

/**
 * PATCH /api/admin/users/:user_id/unverify
 * Revoke a user's email verification status.
 */
router.patch('/users/:user_id/unverify', validate(UserIdParams, 'params'), async (req, res) => {
  const { user_id } = req.params;

  try {
    const result = await req.db.query(
      `UPDATE "User"
       SET verified = FALSE
       WHERE user_id = $1
       RETURNING user_id, username, display_name, verified`,
      [user_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'revoke_verification',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.user.verification_revoked', ctx(req, { event: 'admin.user.verification_revoked', userId: user_id }));
    res.json({ user: result.rows[0] });
  } catch (error) {
    logger.error('admin.user.unverify_failed', ctx(req, { event: 'admin.user.unverify_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to revoke verification');
  }
});

/**
 * PATCH /api/admin/users/:user_id/toggle-alumni
 * Toggle user's alumni status
 */
router.patch('/users/:user_id/toggle-alumni', validate(UserIdParams, 'params'), validate(UserAlumniBody), async (req, res) => {
  const { user_id } = req.params;
  const { is_alumni } = req.body;

  try {
    const result = await req.db.query(
      `UPDATE "User"
       SET is_alumni = $2
       WHERE user_id = $1
       RETURNING user_id, username, display_name, is_alumni`,
      [user_id, is_alumni]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: is_alumni ? 'mark_as_alumni' : 'mark_as_student',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username, is_alumni },
      ipAddress: getClientIp(req)
    });

    res.json({ user: result.rows[0] });
  } catch (error) {
    logger.error('admin.user.alumni_toggle_failed', ctx(req, { event: 'admin.user.alumni_toggle_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to update alumni status');
  }
});

/**
 * PATCH /api/admin/users/:user_id/verify-student
 * Manually set a user's student email and mark them as verified.
 * The DB trigger will reject the email if it doesn't match the university domain.
 */
router.patch('/users/:user_id/verify-student', validate(UserIdParams, 'params'), validate(SetStudentEmailBody), async (req, res) => {
  const { user_id } = req.params;
  const { university_email, uni_id } = req.body;

  try {
    // Verify university exists
    const uniCheck = await req.db.query(
      'SELECT uni_name FROM University WHERE uni_id = $1',
      [uni_id]
    );
    if (uniCheck.rows.length === 0) {
      return res.status(404).json({ error: 'University not found' });
    }

    const result = await req.db.query(
      `UPDATE "User"
       SET university_email = $2, uni_id = $3, verified = TRUE, is_alumni = FALSE, needs_reverification = FALSE
       WHERE user_id = $1
       RETURNING user_id, username, display_name, university_email, uni_id, verified, is_alumni`,
      [user_id, university_email, uni_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'manually_verify_student',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username, university_email },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.user.student_verified', ctx(req, { event: 'admin.user.student_verified', userId: user_id, university_email }));
    res.json({ user: result.rows[0] });
  } catch (error) {
    if (error.message?.includes('Email domain does not match')) {
      return res.status(400).json({ error: error.message });
    }
    logger.error('admin.user.verify_student_failed', ctx(req, { event: 'admin.user.verify_student_failed', userId: user_id, error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to verify student');
  }
});

/**
 * PATCH /api/admin/users/:user_id/university-email
 * Change a user's university email without verifying them.
 * Sets verified=FALSE so the user must re-verify their email.
 */
router.patch('/users/:user_id/university-email', validate(UserIdParams, 'params'), validate(ChangeEmailBody), async (req, res) => {
  const { user_id } = req.params;
  const { university_email } = req.body;

  try {
    const result = await req.db.query(
      `UPDATE "User"
       SET university_email = $2, verified = FALSE, needs_reverification = FALSE
       WHERE user_id = $1
       RETURNING user_id, username, university_email, verified`,
      [user_id, university_email]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'change_university_email',
      targetUserId: parseInt(user_id),
      actionDetails: { username: result.rows[0].username, university_email },
      ipAddress: getClientIp(req)
    });

    logger.info('admin.user.email_changed', ctx(req, { event: 'admin.user.email_changed', userId: user_id, university_email }));
    res.json({ user: result.rows[0] });
  } catch (error) {
    if (error.message?.includes('domain')) {
      return res.status(400).json({ error: error.message });
    }
    logger.error('admin.user.email_change_failed', ctx(req, { event: 'admin.user.email_change_failed', userId: user_id, error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to change university email');
  }
});

/**
 * DELETE /api/admin/users/:user_id
 * Delete (unregister) a user from the platform
 */
router.delete('/users/:user_id', validate(UserIdParams, 'params'), async (req, res) => {
  const { user_id } = req.params;

  // Prevent self-deletion
  if (parseInt(user_id) === req.adminUser.userId) {
    return res.status(400).json({ error: 'You cannot delete your own account' });
  }

  try {
    const userResult = await req.db.query(
      'SELECT user_id, username, display_name, is_platform_admin FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const targetUser = userResult.rows[0];

    // Prevent deleting other admins without elevated context
    if (targetUser.is_platform_admin) {
      return res.status(400).json({ error: 'Cannot delete a platform admin. Demote them first.' });
    }

    // Check for trial templates created by this user - they use ON DELETE RESTRICT
    // and must be deleted or transferred before the user can be removed.
    const templateCheck = await req.db.query(
      'SELECT COUNT(*) AS count FROM TrialTemplate WHERE created_by = $1',
      [user_id]
    );
    if (parseInt(templateCheck.rows[0].count) > 0) {
      return res.status(400).json({
        error: `User has ${templateCheck.rows[0].count} trial template(s). Delete or transfer them before removing this account.`
      });
    }

    // Audit log must be written before the DELETE so the FK reference is still valid.
    // ON DELETE SET NULL will nullify target_user_id once the user row is removed.
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'delete_user',
      targetUserId: parseInt(user_id),
      actionDetails: { username: targetUser.username, display_name: targetUser.display_name },
      ipAddress: getClientIp(req)
    });

    await req.db.query('DELETE FROM "User" WHERE user_id = $1', [user_id]);

    res.json({ success: true });
  } catch (error) {
    logger.error('admin.user.delete_failed', ctx(req, { event: 'admin.user.delete_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to delete user');
  }
});

/**
 * PATCH /api/admin/users/:user_id/university
 * Switch a user's university. Marks them inactive on active teams from the old university.
 * Pass uni_id: null to remove from all universities.
 */
router.patch('/users/:user_id/university', validate(UserIdParams, 'params'), validate(UserUniversityBody), async (req, res) => {
  const { user_id } = req.params;
  const { uni_id } = req.body; // null to clear, or a uni_id number

  try {
    const userResult = await req.db.query(
      'SELECT user_id, username, display_name, uni_id FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const oldUniId = userResult.rows[0].uni_id;

    // If switching to the same university, no-op
    if ((uni_id || null) === (oldUniId || null)) {
      return res.status(400).json({ error: 'User is already in this university' });
    }

    // If user had a previous university, mark them inactive on those teams
    if (oldUniId) {
      await req.db.query(
        `UPDATE TeamUser tu
         SET is_active = FALSE, left_at = NOW()
         FROM Team t
         WHERE tu.team_id = t.team_id
           AND tu.user_id = $1
           AND tu.is_active = TRUE
           AND t.uni_id = $2`,
        [user_id, oldUniId]
      );
    }

    // Update user's university - clear email, verification, and any stale active_uni_id
    // so the user isn't silently routed back to their old university's committee portal.
    await req.db.query(
      `UPDATE "User"
       SET uni_id = $2,
           university_email = NULL,
           verified = FALSE,
           active_uni_id = NULL
       WHERE user_id = $1`,
      [user_id, uni_id || null]
    );

    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'switch_university',
      targetUserId: parseInt(user_id),
      actionDetails: {
        username: userResult.rows[0].username,
        old_uni_id: oldUniId,
        new_uni_id: uni_id || null
      },
      ipAddress: getClientIp(req)
    });

    // Re-sync support server roles: removes old university role, assigns new one
    req.app.locals.discordBot?.getFeature?.('supportServerSync')
      ?.syncUserByPlatformId(parseInt(user_id));

    res.json({ success: true });
  } catch (error) {
    logger.error('admin.user.uni_switch_failed', ctx(req, { event: 'admin.user.uni_switch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to switch university');
  }
});

/**
 * POST /api/admin/users/:user_id/assign-manager
 * Assign user as university manager
 */
router.post('/users/:user_id/assign-manager', validate(UserIdParams, 'params'), validate(AssignManagerBody), async (req, res) => {
  const { user_id } = req.params;
  const { uni_id } = req.body;

  try {
    // Check if already assigned
    const existing = await req.db.query(
      'SELECT * FROM UniversityManager WHERE manager_id = $1 AND uni_id = $2 AND is_active = TRUE',
      [user_id, uni_id]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'User is already a manager for this university' });
    }

    // Insert manager assignment
    const result = await req.db.query(
      `INSERT INTO UniversityManager (manager_id, uni_id, assigned_by)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [user_id, uni_id, req.adminUser.userId]
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'assign_university_manager',
      targetUserId: parseInt(user_id),
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req)
    });

    res.status(201).json({ manager: result.rows[0] });
  } catch (error) {
    logger.error('admin.manager.assign_failed', ctx(req, { event: 'admin.manager.assign_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to assign manager');
  }
});

/**
 * DELETE /api/admin/users/:user_id/university-manager/:uni_id
 * Remove university manager assignment
 */
router.delete('/users/:user_id/university-manager/:uni_id', validate(UserIdParams.merge(UniIdParams), 'params'), async (req, res) => {
  const { user_id, uni_id } = req.params;

  try {
    const result = await req.db.query(
      `UPDATE UniversityManager
       SET is_active = FALSE
       WHERE manager_id = $1 AND uni_id = $2 AND is_active = TRUE
       RETURNING *`,
      [user_id, uni_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Manager assignment not found' });
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'remove_university_manager',
      targetUserId: parseInt(user_id),
      targetUniId: parseInt(uni_id),
      ipAddress: getClientIp(req)
    });

    res.json({ message: 'Manager assignment removed' });
  } catch (error) {
    logger.error('admin.manager.remove_failed', ctx(req, { event: 'admin.manager.remove_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to remove manager');
  }
});

export default router;
