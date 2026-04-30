/**
 * Admin Committee Management Routes
 * Committee overview, role assignments, manager changes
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
const RoleIdParams = z.object({ role_id: z.coerce.number().int().positive() });
const PermissionIdParams = z.object({ permission_id: z.coerce.number().int().positive() });

const CommitteeEndBody = z.object({
  user_id: z.coerce.number().int().positive(),
  role_id: z.coerce.number().int().positive(),
});

const CommitteeRoleBody = z.object({
  role_name: z.string().min(1),
  role_description: z.string().optional().nullable(),
  role_order: z.coerce.number().int().optional(),
  is_president: z.boolean().optional(),
});

const PermissionBody = z.object({
  permission_type: z.string().min(1),
  game_id: z.coerce.number().int().optional().nullable(),
});

const AssignRoleBody = z.object({
  user_id: z.coerce.number().int().positive(),
  role_id: z.coerce.number().int().positive(),
});

// ============================================================================
// COMMITTEE MANAGEMENT
// ============================================================================

/**
 * GET /api/admin/universities/:uni_id/committee
 * View active committee structure for a university
 */
router.get('/universities/:uni_id/committee', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        ucr.user_id,
        ucr.role_id,
        u.username,
        u.display_name,
        u.avatar_url,
        cr.role_name as committee_role,
        uni.uni_name as committee_name,
        cr.role_order,
        cr.role_description,
        ucr.assigned_at as start_date,
        EXTRACT(DAY FROM (CURRENT_TIMESTAMP - ucr.assigned_at))::INTEGER as days_in_role,
        ucr.is_active
      FROM UserCommitteeRole ucr
      JOIN "User" u ON ucr.user_id = u.user_id
      JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
      JOIN University uni ON cr.uni_id = uni.uni_id
      WHERE cr.uni_id = $1 AND ucr.is_active = TRUE
      ORDER BY cr.role_order, ucr.assigned_at`,
      [uni_id]
    );

    res.json({ committee: result.rows });
  } catch (error) {
    logger.error('admin.committee.fetch_failed', ctx(req, { event: 'admin.committee.fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch committee');
  }
});

/**
 * POST /api/admin/committee-roles/end
 * Manually end a committee role assignment (for term endings)
 * Body: { user_id, role_id }
 */
router.post('/committee-roles/end', validate(CommitteeEndBody), async (req, res) => {
  const { user_id, role_id } = req.body;

  try {
    // Find the active assignment
    const activeRole = await req.db.query(
      `SELECT ucr.*, cr.role_name, u.username
       FROM UserCommitteeRole ucr
       JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
       JOIN "User" u ON ucr.user_id = u.user_id
       WHERE ucr.user_id = $1 AND ucr.role_id = $2 AND ucr.is_active = TRUE`,
      [user_id, role_id]
    );

    if (activeRole.rows.length === 0) {
      return res.status(404).json({ error: 'Active role assignment not found' });
    }

    // End the role
    await req.db.query(
      `UPDATE UserCommitteeRole
       SET is_active = FALSE, ended_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE`,
      [user_id, role_id]
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'end_committee_role',
      targetUserId: parseInt(user_id),
      actionDetails: {
        role_name: activeRole.rows[0].role_name,
        username: activeRole.rows[0].username,
        assigned_at: activeRole.rows[0].assigned_at
      },
      ipAddress: getClientIp(req)
    });

    res.json({ message: 'Role assignment ended successfully' });
  } catch (error) {
    logger.error('admin.committee.role_end_failed', ctx(req, { event: 'admin.committee.role_end_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to end role assignment');
  }
});

/**
 * GET /api/admin/committee-roles/history
 * View role assignment history
 * Query params: user_id, role_id, uni_id
 */
router.get('/committee-roles/history', async (req, res) => {
  const { user_id, role_id, uni_id } = req.query;

  try {
    const conditions = [];
    const values = [];
    let paramCount = 1;

    if (user_id) {
      conditions.push(`ucr.user_id = $${paramCount++}`);
      values.push(user_id);
    }
    if (role_id) {
      conditions.push(`ucr.role_id = $${paramCount++}`);
      values.push(role_id);
    }
    if (uni_id) {
      conditions.push(`cr.uni_id = $${paramCount++}`);
      values.push(uni_id);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await req.db.query(
      `SELECT
        ucr.user_id,
        ucr.role_id,
        u.username,
        u.display_name,
        cr.role_name AS committee_role,
        uni.uni_name AS committee_name,
        ucr.assigned_at AS start_date,
        ucr.ended_at AS end_date,
        ucr.is_active,
        EXTRACT(DAY FROM (COALESCE(ucr.ended_at, NOW()) - ucr.assigned_at))::int AS days_served
      FROM UserCommitteeRole ucr
      JOIN "User" u ON ucr.user_id = u.user_id
      JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
      JOIN University uni ON cr.uni_id = uni.uni_id
      ${whereClause}
      ORDER BY ucr.assigned_at DESC
      LIMIT 100`,
      values
    );

    res.json({ history: result.rows });
  } catch (error) {
    logger.error('admin.committee.role_history_failed', ctx(req, { event: 'admin.committee.role_history_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch role history');
  }
});

/**
 * GET /api/admin/universities/:uni_id/roles
 * Get all committee roles for a university
 */
router.get('/universities/:uni_id/roles', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  try {
    const result = await req.db.query(
      `SELECT
        cr.role_id,
        cr.role_name,
        cr.role_order,
        cr.role_description,
        cr.created_at,
        (SELECT COUNT(*) FROM UserCommitteeRole ucr
         WHERE ucr.role_id = cr.role_id AND ucr.is_active = TRUE) as active_members,
        COALESCE(
          json_agg(
            json_build_object(
              'permission_id', rp.permission_id,
              'permission_type', rp.permission_type,
              'game_id', rp.game_id,
              'game_name', g.game_name
            )
          ) FILTER (WHERE rp.permission_id IS NOT NULL),
          '[]'
        ) as permissions
      FROM CommitteeRole cr
      LEFT JOIN rolepermission rp ON rp.role_id = cr.role_id
      LEFT JOIN game g ON g.game_id = rp.game_id
      WHERE cr.uni_id = $1
      GROUP BY cr.role_id, cr.role_name, cr.role_order, cr.role_description, cr.created_at
      ORDER BY cr.role_order, cr.role_name`,
      [uni_id]
    );

    res.json({ roles: result.rows });
  } catch (error) {
    logger.error('admin.committee.roles_fetch_failed', ctx(req, { event: 'admin.committee.roles_fetch_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to fetch roles');
  }
});

/**
 * POST /api/admin/universities/:uni_id/roles
 * Create a new committee role for a university
 * Body: { role_name, role_description, role_order, is_president }
 */
router.post('/universities/:uni_id/roles', validate(UniIdParams, 'params'), validate(CommitteeRoleBody), async (req, res) => {
  const { uni_id } = req.params;
  const { role_name, role_description, role_order, is_president } = req.body;

  try {
    // Check if role name already exists for this university
    const existing = await req.db.query(
      'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND role_name = $2',
      [uni_id, role_name.trim()]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'A role with this name already exists for this university' });
    }

    // Insert the new role
    const result = await req.db.query(
      `INSERT INTO CommitteeRole (role_name, role_description, role_order, uni_id, is_president)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING role_id, role_name, role_description, role_order, is_president, created_at`,
      [role_name.trim(), role_description || null, role_order || 999, uni_id, Boolean(is_president)]
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'create_committee_role',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        role_id: result.rows[0].role_id,
        role_name: result.rows[0].role_name
      },
      ipAddress: getClientIp(req)
    });

    res.status(201).json({
      message: 'Role created successfully',
      role: result.rows[0]
    });
  } catch (error) {
    logger.error('admin.committee.role_create_failed', ctx(req, { event: 'admin.committee.role_create_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to create role');
  }
});

/**
 * POST /api/admin/universities/:uni_id/roles/:role_id/permissions
 * Add a permission to a role
 * Body: { permission_type, game_id }
 */
router.post('/universities/:uni_id/roles/:role_id/permissions', validate(UniIdParams.merge(RoleIdParams), 'params'), validate(PermissionBody), async (req, res) => {
  const { uni_id, role_id } = req.params;
  const { permission_type, game_id } = req.body;

  try {
    // Verify role exists and belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_id, role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    // Check if permission already exists
    const existingPerm = await req.db.query(
      `SELECT permission_id FROM rolepermission
       WHERE role_id = $1 AND permission_type = $2
       AND (game_id = $3 OR (game_id IS NULL AND $3 IS NULL))`,
      [role_id, permission_type, game_id || null]
    );

    if (existingPerm.rows.length > 0) {
      return res.status(400).json({ error: 'This permission is already assigned to this role' });
    }

    // Add permission
    const result = await req.db.query(
      `INSERT INTO rolepermission (role_id, permission_type, game_id)
       VALUES ($1, $2, $3)
       RETURNING permission_id, permission_type, game_id`,
      [role_id, permission_type, game_id || null]
    );

    // Get game name for response/audit
    let gameName = null;
    if (game_id) {
      const gameInfo = await req.db.query('SELECT game_name FROM game WHERE game_id = $1', [game_id]);
      if (gameInfo.rows.length > 0) {
        gameName = gameInfo.rows[0].game_name;
      }
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'add_role_permission',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        role_id: parseInt(role_id),
        role_name: roleCheck.rows[0].role_name,
        permission_type,
        game_id: game_id || null,
        game_name: gameName
      },
      ipAddress: getClientIp(req)
    });

    res.status(201).json({
      success: true,
      message: 'Permission added to role',
      permission: {
        ...result.rows[0],
        game_name: gameName
      }
    });
  } catch (error) {
    logger.error('admin.committee.permission_add_failed', ctx(req, { event: 'admin.committee.permission_add_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to add permission');
  }
});

/**
 * DELETE /api/admin/universities/:uni_id/roles/:role_id/permissions/:permission_id
 * Remove a permission from a role
 */
router.delete('/universities/:uni_id/roles/:role_id/permissions/:permission_id', validate(UniIdParams.merge(RoleIdParams).merge(PermissionIdParams), 'params'), async (req, res) => {
  const { uni_id, role_id, permission_id } = req.params;

  try {
    // Verify role belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_name, is_president FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    // Prevent removing permissions from President role
    if (roleCheck.rows[0].is_president === true) {
      return res.status(400).json({ error: 'Cannot remove permissions from President role' });
    }

    // Delete permission
    const result = await req.db.query(
      'DELETE FROM rolepermission WHERE permission_id = $1 AND role_id = $2 RETURNING *',
      [permission_id, role_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Permission not found' });
    }

    // Get game name for audit log
    let gameName = null;
    if (result.rows[0].game_id) {
      const gameInfo = await req.db.query('SELECT game_name FROM game WHERE game_id = $1', [result.rows[0].game_id]);
      if (gameInfo.rows.length > 0) {
        gameName = gameInfo.rows[0].game_name;
      }
    }

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'remove_role_permission',
      targetUniId: parseInt(uni_id),
      actionDetails: {
        role_id: parseInt(role_id),
        role_name: roleCheck.rows[0].role_name,
        permission_type: result.rows[0].permission_type,
        game_id: result.rows[0].game_id,
        game_name: gameName
      },
      ipAddress: getClientIp(req)
    });

    res.json({
      success: true,
      message: 'Permission removed from role'
    });
  } catch (error) {
    logger.error('admin.committee.permission_remove_failed', ctx(req, { event: 'admin.committee.permission_remove_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to remove permission');
  }
});

/**
 * POST /api/admin/committee-roles/assign
 * Assign a committee role to a user
 * Body: { user_id, role_id }
 */
router.post('/committee-roles/assign', validate(AssignRoleBody), async (req, res) => {
  const { user_id, role_id } = req.body;

  try {
    // Check if user exists and get their info
    const userResult = await req.db.query(
      'SELECT user_id, username, display_name, uni_id FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    // Check if role exists and get its info (join uni_name for notification body)
    const roleResult = await req.db.query(
      `SELECT cr.role_id, cr.role_name, cr.uni_id, cr.is_president, u.uni_name
       FROM CommitteeRole cr
       JOIN University u ON u.uni_id = cr.uni_id
       WHERE cr.role_id = $1`,
      [role_id]
    );

    if (roleResult.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    const role = roleResult.rows[0];

    // Verify user belongs to the same university as the role
    if (user.uni_id !== role.uni_id) {
      return res.status(400).json({
        error: 'User and role must belong to the same university'
      });
    }

    // Check if user already has this role actively assigned
    const activeAssignment = await req.db.query(
      'SELECT * FROM UserCommitteeRole WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE',
      [user_id, role_id]
    );

    if (activeAssignment.rows.length > 0) {
      return res.status(400).json({
        error: 'User is already assigned to this role'
      });
    }

    // Check if role is President and if there's already an active president
    if (role.is_president === true) {
      const existingPresident = await req.db.query(
        `SELECT u.user_id, u.username, u.display_name, ucr.assigned_at
         FROM UserCommitteeRole ucr
         JOIN "User" u ON ucr.user_id = u.user_id
         JOIN CommitteeRole cr ON ucr.role_id = cr.role_id
         WHERE cr.uni_id = $1
           AND cr.is_president = TRUE
           AND ucr.is_active = TRUE
           AND ucr.user_id != $2`,
        [role.uni_id, user_id]
      );

      if (existingPresident.rows.length > 0) {
        const current = existingPresident.rows[0];
        return res.status(400).json({
          error: 'Only one president allowed per society',
          message: `${current.display_name} (@${current.username}) is already serving as President. Please end their term before assigning a new president.`,
          currentPresident: {
            user_id: current.user_id,
            username: current.username,
            display_name: current.display_name,
            assigned_at: current.assigned_at
          }
        });
      }
    }

    // Assign the role
    await req.db.query(
      `INSERT INTO UserCommitteeRole (user_id, role_id, assigned_at, is_active)
       VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)`,
      [user_id, role_id]
    );

    // Notify the user they've been added to the committee
    await req.db.query(
      `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
       VALUES ($1, $2, 'committee_added', $3, $4, '/committee')`,
      [
        user_id,
        role.uni_id,
        `You've been added to the committee`,
        `You've been assigned the role of ${role.role_name} at ${role.uni_name}. Click to access your committee portal.`
      ]
    );

    // Create audit log
    await createAuditLog(req.db, {
      adminUserId: req.adminUser.userId,
      actionType: 'assign_committee_role',
      targetUserId: parseInt(user_id),
      targetUniId: role.uni_id,
      actionDetails: {
        role_name: role.role_name,
        username: user.username
      },
      ipAddress: getClientIp(req)
    });

    res.status(201).json({
      message: 'Role assigned successfully',
      assignment: {
        user_id,
        role_id,
        username: user.username,
        display_name: user.display_name,
        role_name: role.role_name
      }
    });
  } catch (error) {
    logger.error('admin.committee.role_assign_failed', ctx(req, { event: 'admin.committee.role_assign_failed', error: error?.message || String(error) }));
    sendError(res, 500, 'Failed to assign role');
  }
});

export default router;
