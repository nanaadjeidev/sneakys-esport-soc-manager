/**
 * Committee Management Routes
 *
 * Routes for presidents and committee members to manage their university's committee
 */

import express from 'express';
import { requirePermission, requirePresident, hasPermission, getUserPermissions } from '../middleware/permissions.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES } from '../utils/auditLog.js';

const router = express.Router();

// ============================================================================
// COMMITTEE MEMBERS
// ============================================================================

/**
 * GET /api/committee/:uni_id/members
 * Get all committee members for a university
 */
router.get('/:uni_id/members', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id } = req.params;

  try {
    // Check if user is part of this university's committee
    const isMember = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
      ) as is_member`,
      [req.session.userId, uni_id]
    );

    if (!isMember.rows[0].is_member) {
      return res.status(403).json({ error: 'Not a committee member' });
    }

    // Get all committee members with their roles
    const result = await req.db.query(
      `SELECT
        u.user_id,
        u.username,
        u.display_name,
        u.avatar_url,
        cr.role_id,
        cr.role_name,
        cr.role_description,
        cr.role_order,
        ucr.assigned_at,
        EXTRACT(DAY FROM (CURRENT_TIMESTAMP - ucr.assigned_at))::INTEGER as days_in_role,
        -- Check if this is the president
        (LOWER(cr.role_name) = 'president') as is_president
      FROM usercommitteerole ucr
      JOIN "User" u ON ucr.user_id = u.user_id
      JOIN committeerole cr ON ucr.role_id = cr.role_id
      WHERE cr.uni_id = $1 AND ucr.is_active = TRUE
      ORDER BY cr.role_order, ucr.assigned_at`,
      [uni_id]
    );

    res.json({ members: result.rows });
  } catch (error) {
    console.error('Error fetching committee members:', error);
    res.status(500).json({ error: 'Failed to fetch committee members' });
  }
});

/**
 * POST /api/committee/:uni_id/members
 * Assign a user to a committee role (President only)
 */
router.post('/:uni_id/members', requirePresident(), async (req, res) => {
  const { uni_id } = req.params;
  const { user_id, role_id } = req.body;

  if (!user_id || !role_id) {
    return res.status(400).json({ error: 'user_id and role_id are required' });
  }

  try {
    // Verify user belongs to this university
    const userCheck = await req.db.query(
      'SELECT uni_id FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userCheck.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (userCheck.rows[0].uni_id !== parseInt(uni_id)) {
      return res.status(400).json({ error: 'User does not belong to this university' });
    }

    // Verify role belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found for this university' });
    }

    const roleName = roleCheck.rows[0].role_name;

    // Check if user already has this role
    const existingRole = await req.db.query(
      'SELECT * FROM usercommitteerole WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE',
      [user_id, role_id]
    );

    if (existingRole.rows.length > 0) {
      return res.status(400).json({ error: 'User already has this role' });
    }

    // Check if assigning president role
    if (roleName.toLowerCase() === 'president') {
      // Check if there's already a president
      const existingPresident = await req.db.query(
        `SELECT u.user_id, u.display_name, u.username
         FROM usercommitteerole ucr
         JOIN "User" u ON ucr.user_id = u.user_id
         JOIN committeerole cr ON ucr.role_id = cr.role_id
         WHERE cr.uni_id = $1 AND LOWER(cr.role_name) = 'president' AND ucr.is_active = TRUE AND ucr.user_id != $2`,
        [uni_id, user_id]
      );

      if (existingPresident.rows.length > 0) {
        return res.status(400).json({
          error: 'Only one president allowed per society',
          message: `${existingPresident.rows[0].display_name} (@${existingPresident.rows[0].username}) is already president. Please remove their role first.`
        });
      }
    }

    // Assign the role
    await req.db.query(
      `INSERT INTO usercommitteerole (user_id, role_id, assigned_at, is_active)
       VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)`,
      [user_id, role_id]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.ASSIGN_ROLE,
      TARGET_TYPES.USER,
      parseInt(user_id),
      {
        role_id: parseInt(role_id),
        role_name: roleName
      }
    );

    res.status(201).json({
      success: true,
      message: `User assigned to ${roleName} role`
    });
  } catch (error) {
    console.error('Error assigning committee role:', error);
    res.status(500).json({ error: 'Failed to assign committee role' });
  }
});

/**
 * DELETE /api/committee/:uni_id/members/:user_id/:role_id
 * Remove a user from a committee role (President only)
 */
router.delete('/:uni_id/members/:user_id/:role_id', requirePresident(), async (req, res) => {
  const { uni_id, user_id, role_id } = req.params;

  try {
    // Verify the role exists and belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    // Prevent president from removing themselves
    if (parseInt(user_id) === req.session.userId && roleCheck.rows[0].role_name.toLowerCase() === 'president') {
      return res.status(400).json({ error: 'Cannot remove yourself as president' });
    }

    // End the role assignment
    const result = await req.db.query(
      `UPDATE usercommitteerole
       SET is_active = FALSE, ended_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE
       RETURNING *`,
      [user_id, role_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Active role assignment not found' });
    }

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.REMOVE_ROLE_ASSIGNMENT,
      TARGET_TYPES.USER,
      parseInt(user_id),
      {
        role_id: parseInt(role_id),
        role_name: roleCheck.rows[0].role_name
      }
    );

    res.json({
      success: true,
      message: 'User removed from committee role'
    });
  } catch (error) {
    console.error('Error removing committee role:', error);
    res.status(500).json({ error: 'Failed to remove committee role' });
  }
});

// ============================================================================
// ROLES MANAGEMENT
// ============================================================================

/**
 * GET /api/committee/:uni_id/roles
 * Get all roles for a university
 */
router.get('/:uni_id/roles', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id } = req.params;

  try {
    // Check if user is committee member
    const isMember = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
      ) as is_member`,
      [req.session.userId, uni_id]
    );

    if (!isMember.rows[0].is_member) {
      return res.status(403).json({ error: 'Not a committee member' });
    }

    // Get all roles with their permissions
    const result = await req.db.query(
      `SELECT
        cr.role_id,
        cr.role_name,
        cr.role_description,
        cr.role_order,
        cr.created_at,
        -- Get permissions as JSON array
        COALESCE(
          json_agg(
            json_build_object(
              'permission_type', rp.permission_type,
              'game_id', rp.game_id,
              'game_name', g.game_name
            )
          ) FILTER (WHERE rp.permission_id IS NOT NULL),
          '[]'
        ) as permissions,
        -- Count active members
        (SELECT COUNT(*) FROM usercommitteerole ucr
         WHERE ucr.role_id = cr.role_id AND ucr.is_active = TRUE) as member_count
      FROM committeerole cr
      LEFT JOIN rolepermission rp ON cr.role_id = rp.role_id
      LEFT JOIN game g ON rp.game_id = g.game_id
      WHERE cr.uni_id = $1
      GROUP BY cr.role_id
      ORDER BY cr.role_order, cr.role_name`,
      [uni_id]
    );

    res.json({ roles: result.rows });
  } catch (error) {
    console.error('Error fetching roles:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

/**
 * POST /api/committee/:uni_id/roles
 * Create a new custom role (President only)
 */
router.post('/:uni_id/roles', requirePresident(), async (req, res) => {
  const { uni_id } = req.params;
  const { role_name, role_description, role_order } = req.body;

  if (!role_name || !role_name.trim()) {
    return res.status(400).json({ error: 'role_name is required' });
  }

  try {
    // Check if role name already exists
    const existing = await req.db.query(
      'SELECT role_id FROM committeerole WHERE uni_id = $1 AND LOWER(role_name) = LOWER($2)',
      [uni_id, role_name.trim()]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'A role with this name already exists' });
    }

    // Create the role
    const result = await req.db.query(
      `INSERT INTO committeerole (role_name, role_description, role_order, uni_id)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [role_name.trim(), role_description || null, role_order || 999, uni_id]
    );

    res.status(201).json({
      success: true,
      role: result.rows[0]
    });
  } catch (error) {
    console.error('Error creating role:', error);
    res.status(500).json({ error: 'Failed to create role' });
  }
});

/**
 * PUT /api/committee/:uni_id/roles/:role_id
 * Update a role (President only)
 */
router.put('/:uni_id/roles/:role_id', requirePresident(), async (req, res) => {
  const { uni_id, role_id } = req.params;
  const { role_name, role_description, role_order } = req.body;

  try {
    // Verify role exists and belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    // Prevent editing President role name
    if (roleCheck.rows[0].role_name.toLowerCase() === 'president' && role_name && role_name.toLowerCase() !== 'president') {
      return res.status(400).json({ error: 'Cannot rename President role' });
    }

    // Build update query
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (role_name !== undefined && role_name.trim()) {
      updates.push(`role_name = $${paramCount++}`);
      values.push(role_name.trim());
    }
    if (role_description !== undefined) {
      updates.push(`role_description = $${paramCount++}`);
      values.push(role_description);
    }
    if (role_order !== undefined) {
      updates.push(`role_order = $${paramCount++}`);
      values.push(role_order);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(role_id);
    const result = await req.db.query(
      `UPDATE committeerole SET ${updates.join(', ')} WHERE role_id = $${paramCount} RETURNING *`,
      values
    );

    res.json({
      success: true,
      role: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating role:', error);
    res.status(500).json({ error: 'Failed to update role' });
  }
});

/**
 * DELETE /api/committee/:uni_id/roles/:role_id
 * Delete a custom role (President only)
 */
router.delete('/:uni_id/roles/:role_id', requirePresident(), async (req, res) => {
  const { uni_id, role_id } = req.params;

  try {
    // Check if role exists and belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    // Prevent deleting core roles
    const coreRoles = ['president', 'vice president', 'treasurer', 'secretary', 'events coordinator'];
    if (coreRoles.includes(roleCheck.rows[0].role_name.toLowerCase())) {
      return res.status(400).json({ error: 'Cannot delete core committee roles' });
    }

    // Check if role has active members
    const membersCheck = await req.db.query(
      'SELECT COUNT(*) as count FROM usercommitteerole WHERE role_id = $1 AND is_active = TRUE',
      [role_id]
    );

    if (parseInt(membersCheck.rows[0].count) > 0) {
      return res.status(400).json({
        error: 'Cannot delete role with active members',
        message: 'Please remove all members from this role before deleting it'
      });
    }

    // Delete the role (cascade will remove permissions)
    await req.db.query('DELETE FROM committeerole WHERE role_id = $1', [role_id]);

    res.json({
      success: true,
      message: 'Role deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting role:', error);
    res.status(500).json({ error: 'Failed to delete role' });
  }
});

// ============================================================================
// PERMISSIONS MANAGEMENT
// ============================================================================

/**
 * POST /api/committee/:uni_id/roles/:role_id/permissions
 * Add a permission to a role (President only)
 */
router.post('/:uni_id/roles/:role_id/permissions', requirePresident(), async (req, res) => {
  const { uni_id, role_id } = req.params;
  const { permission_type, game_id } = req.body;

  if (!permission_type) {
    return res.status(400).json({ error: 'permission_type is required' });
  }

  try {
    // Verify role exists and belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_id FROM committeerole WHERE role_id = $1 AND uni_id = $2',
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
    await req.db.query(
      `INSERT INTO rolepermission (role_id, permission_type, game_id)
       VALUES ($1, $2, $3)`,
      [role_id, permission_type, game_id || null]
    );

    // Get role name and game name for audit log
    const roleInfo = await req.db.query(
      'SELECT role_name FROM committeerole WHERE role_id = $1',
      [role_id]
    );
    let gameName = null;
    if (game_id) {
      const gameInfo = await req.db.query('SELECT game_name FROM game WHERE game_id = $1', [game_id]);
      if (gameInfo.rows.length > 0) {
        gameName = gameInfo.rows[0].game_name;
      }
    }

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.ADD_PERMISSION,
      TARGET_TYPES.ROLE,
      parseInt(role_id),
      {
        permission_type: permission_type,
        game_id: game_id || null,
        game_name: gameName,
        role_name: roleInfo.rows[0].role_name
      }
    );

    res.status(201).json({
      success: true,
      message: 'Permission added to role'
    });
  } catch (error) {
    console.error('Error adding permission:', error);
    res.status(500).json({ error: 'Failed to add permission' });
  }
});

/**
 * DELETE /api/committee/:uni_id/roles/:role_id/permissions/:permission_id
 * Remove a permission from a role (President only)
 */
router.delete('/:uni_id/roles/:role_id/permissions/:permission_id', requirePresident(), async (req, res) => {
  const { uni_id, role_id, permission_id } = req.params;

  try {
    // Verify role belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    // Prevent removing permissions from President role
    if (roleCheck.rows[0].role_name.toLowerCase() === 'president') {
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

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.REMOVE_PERMISSION,
      TARGET_TYPES.ROLE,
      parseInt(role_id),
      {
        permission_type: result.rows[0].permission_type,
        game_id: result.rows[0].game_id,
        game_name: gameName,
        role_name: roleCheck.rows[0].role_name
      }
    );

    res.json({
      success: true,
      message: 'Permission removed from role'
    });
  } catch (error) {
    console.error('Error removing permission:', error);
    res.status(500).json({ error: 'Failed to remove permission' });
  }
});

// ============================================================================
// USER PERMISSIONS
// ============================================================================

/**
 * GET /api/committee/:uni_id/my-permissions
 * Get current user's permissions in this university
 */
router.get('/:uni_id/my-permissions', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id } = req.params;

  try {
    const permissions = await getUserPermissions(req.db, req.session.userId, parseInt(uni_id));

    res.json({ permissions });
  } catch (error) {
    console.error('Error fetching user permissions:', error);
    res.status(500).json({ error: 'Failed to fetch permissions' });
  }
});

/**
 * GET /api/committee/:uni_id/my-roles
 * Get current user's roles in this university
 * If user is president, also return all roles in the university (for "view as" feature)
 */
router.get('/:uni_id/my-roles', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id } = req.params;

  try {
    // Check if user is president
    const presidentCheck = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1
          AND cr.uni_id = $2
          AND LOWER(cr.role_name) = 'president'
          AND ucr.is_active = TRUE
      ) as is_president`,
      [req.session.userId, uni_id]
    );
    const isPresidentUser = presidentCheck.rows[0].is_president;

    let query;
    let params;

    if (isPresidentUser) {
      // If president, return all roles in the university
      query = `
        SELECT
          cr.role_id,
          cr.role_name,
          cr.role_description,
          cr.role_order,
          -- Check if current user has this role
          EXISTS (
            SELECT 1 FROM usercommitteerole ucr2
            WHERE ucr2.role_id = cr.role_id
              AND ucr2.user_id = $1
              AND ucr2.is_active = TRUE
          ) as user_has_role,
          -- Get permissions for this role
          COALESCE(
            json_agg(
              DISTINCT jsonb_build_object(
                'permission_type', rp.permission_type,
                'game_id', rp.game_id,
                'game_name', g.game_name
              )
            ) FILTER (WHERE rp.permission_id IS NOT NULL),
            '[]'
          ) as permissions
        FROM committeerole cr
        LEFT JOIN rolepermission rp ON cr.role_id = rp.role_id
        LEFT JOIN game g ON rp.game_id = g.game_id
        WHERE cr.uni_id = $2
        GROUP BY cr.role_id, cr.role_name, cr.role_description, cr.role_order
        ORDER BY cr.role_order, cr.role_name
      `;
      params = [req.session.userId, uni_id];
    } else {
      // If not president, only return user's own roles
      query = `
        SELECT
          cr.role_id,
          cr.role_name,
          cr.role_description,
          cr.role_order,
          ucr.assigned_at,
          TRUE as user_has_role,
          -- Get permissions for this role
          COALESCE(
            json_agg(
              DISTINCT jsonb_build_object(
                'permission_type', rp.permission_type,
                'game_id', rp.game_id,
                'game_name', g.game_name
              )
            ) FILTER (WHERE rp.permission_id IS NOT NULL),
            '[]'
          ) as permissions
        FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        LEFT JOIN rolepermission rp ON cr.role_id = rp.role_id
        LEFT JOIN game g ON rp.game_id = g.game_id
        WHERE ucr.user_id = $1
          AND cr.uni_id = $2
          AND ucr.is_active = TRUE
        GROUP BY cr.role_id, cr.role_name, cr.role_description, cr.role_order, ucr.assigned_at
        ORDER BY cr.role_order, cr.role_name
      `;
      params = [req.session.userId, uni_id];
    }

    const result = await req.db.query(query, params);

    res.json({
      roles: result.rows,
      isPresident: isPresidentUser
    });
  } catch (error) {
    console.error('Error fetching user roles:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// ============================================================================
// TEAM MANAGEMENT
// ============================================================================

/**
 * GET /api/committee/:uni_id/teams
 * Get teams that the user has permission to manage
 * - Users with admin permission see all teams
 * - Users with manage_teams for specific games only see those teams
 * - Optional role_id query parameter to filter by specific role's permissions
 */
router.get('/:uni_id/teams', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id } = req.params;
  const { role_id } = req.query;

  try {
    // Check if user is committee member
    const isMember = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
      ) as is_member`,
      [req.session.userId, uni_id]
    );

    if (!isMember.rows[0].is_member) {
      return res.status(403).json({ error: 'Not a committee member' });
    }

    // If role_id is specified, verify it exists and belongs to this university
    if (role_id) {
      const roleCheck = await req.db.query(
        `SELECT role_id FROM committeerole WHERE role_id = $1 AND uni_id = $2`,
        [role_id, uni_id]
      );

      if (roleCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Role not found' });
      }

      // Check if user is president (can view as any role) OR has this specific role
      const canViewAsRole = await req.db.query(
        `SELECT EXISTS (
          -- User is president
          SELECT 1 FROM usercommitteerole ucr
          JOIN committeerole cr ON ucr.role_id = cr.role_id
          WHERE ucr.user_id = $1
            AND cr.uni_id = $2
            AND ucr.is_active = TRUE
            AND LOWER(cr.role_name) = 'president'
        ) OR EXISTS (
          -- User has this specific role
          SELECT 1 FROM usercommitteerole ucr
          WHERE ucr.user_id = $1
            AND ucr.role_id = $3
            AND ucr.is_active = TRUE
        ) as can_view`,
        [req.session.userId, uni_id, role_id]
      );

      if (!canViewAsRole.rows[0].can_view) {
        return res.status(403).json({ error: 'You do not have permission to view as this role' });
      }
    }

    // Get permissions based on role view
    let permissionsQuery;
    let permParams;
    let hasAdminPerm;

    if (role_id) {
      // If viewing as a specific role, use ONLY that role's permissions
      permissionsQuery = `
        SELECT DISTINCT rp.game_id, rp.permission_type
        FROM rolepermission rp
        WHERE rp.role_id = $1
          AND rp.permission_type IN ('manage_teams', 'admin')
      `;
      permParams = [role_id];
    } else {
      // If viewing all roles combined, use all of user's permissions
      permissionsQuery = `
        SELECT DISTINCT rp.game_id, rp.permission_type
        FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        JOIN rolepermission rp ON cr.role_id = rp.role_id
        WHERE ucr.user_id = $1
          AND cr.uni_id = $2
          AND ucr.is_active = TRUE
          AND rp.permission_type IN ('manage_teams', 'admin')
      `;
      permParams = [req.session.userId, uni_id];
    }

    const permissionsResult = await req.db.query(permissionsQuery, permParams);

    console.log('Teams query - role_id:', role_id);
    console.log('Teams query - permissions result:', permissionsResult.rows);

    // Check if has admin permission
    hasAdminPerm = permissionsResult.rows.some(row => row.permission_type === 'admin');

    const gameIds = permissionsResult.rows
      .filter(r => r.permission_type === 'manage_teams')
      .map(r => r.game_id);
    const hasAllGamesPermission = gameIds.includes(null); // NULL game_id means all games

    console.log('Teams query - hasAdminPerm:', hasAdminPerm);
    console.log('Teams query - gameIds:', gameIds);
    console.log('Teams query - hasAllGamesPermission:', hasAllGamesPermission);

    // Build the teams query
    let teamsQuery = `
      SELECT
        t.team_id,
        t.team_name,
        t.team_type,
        t.team_rating,
        t.nse_link,
        t.nuel_link,
        t.game_id,
        g.game_name,
        t.captain_id,
        captain.display_name as captain_name,
        captain.username as captain_username,
        -- Count players
        (SELECT COUNT(*) FROM teamuser WHERE team_id = t.team_id AND is_active = TRUE) as player_count
      FROM team t
      JOIN game g ON t.game_id = g.game_id
      LEFT JOIN "User" captain ON t.captain_id = captain.user_id
      WHERE t.uni_id = $1
    `;

    const params = [uni_id];

    // Filter by game permissions if not admin and not all-games permission
    if (!hasAdminPerm && !hasAllGamesPermission) {
      const specificGameIds = gameIds.filter(id => id !== null);

      if (specificGameIds.length === 0) {
        // User has no manage_teams permission for any games
        return res.json({ teams: [] });
      }

      teamsQuery += ` AND t.game_id = ANY($2)`;
      params.push(specificGameIds);
    }

    teamsQuery += ' ORDER BY g.game_name, t.team_name';

    const result = await req.db.query(teamsQuery, params);

    res.json({
      teams: result.rows,
      canManageAll: hasAdminPerm || hasAllGamesPermission
    });
  } catch (error) {
    console.error('Error fetching teams:', error);
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id
 * Update a team (requires manage_teams permission for that team's game)
 */
router.put('/:uni_id/teams/:team_id', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, team_id } = req.params;
  const { team_name } = req.body;

  if (!team_name || !team_name.trim()) {
    return res.status(400).json({ error: 'team_name is required' });
  }

  try {
    // Get the team to check its game_id
    const teamCheck = await req.db.query(
      'SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2',
      [team_id, uni_id]
    );

    if (teamCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const team = teamCheck.rows[0];

    // Check if user has manage_teams permission for this game
    const hasTeamManagePerm = await hasPermission(
      req.db,
      req.session.userId,
      parseInt(uni_id),
      'manage_teams',
      team.game_id
    );

    if (!hasTeamManagePerm) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to manage teams for this game'
      });
    }

    // Get old team name and game name for audit log
    const oldTeamInfo = await req.db.query(
      `SELECT t.team_name, g.game_name
       FROM team t
       JOIN game g ON t.game_id = g.game_id
       WHERE t.team_id = $1`,
      [team_id]
    );

    // Update the team name
    await req.db.query(
      'UPDATE team SET team_name = $1 WHERE team_id = $2',
      [team_name.trim(), team_id]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.UPDATE_TEAM,
      TARGET_TYPES.TEAM,
      parseInt(team_id),
      {
        old_team_name: oldTeamInfo.rows[0].team_name,
        new_team_name: team_name.trim(),
        game_name: oldTeamInfo.rows[0].game_name
      }
    );

    res.json({
      success: true,
      message: 'Team name updated successfully'
    });
  } catch (error) {
    console.error('Error updating team:', error);
    res.status(500).json({ error: 'Failed to update team' });
  }
});

/**
 * GET /api/committee/:uni_id/teams/:team_id/players
 * Get all players in a team
 */
router.get('/:uni_id/teams/:team_id/players', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, team_id } = req.params;

  try {
    // Get the team to check its game_id
    const teamCheck = await req.db.query(
      'SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2',
      [team_id, uni_id]
    );

    if (teamCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const team = teamCheck.rows[0];

    // Check if user has manage_teams permission for this game
    const hasTeamManagePerm = await hasPermission(
      req.db,
      req.session.userId,
      parseInt(uni_id),
      'manage_teams',
      team.game_id
    );

    if (!hasTeamManagePerm) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to view teams for this game'
      });
    }

    // Get all players
    const result = await req.db.query(
      `SELECT
        u.user_id,
        u.username,
        u.display_name,
        u.avatar_url,
        tu.joined_at,
        tu.player_role,
        EXTRACT(DAY FROM (CURRENT_TIMESTAMP - tu.joined_at))::INTEGER as days_on_team
      FROM teamuser tu
      JOIN "User" u ON tu.user_id = u.user_id
      WHERE tu.team_id = $1 AND tu.is_active = TRUE
      ORDER BY tu.joined_at ASC`,
      [team_id]
    );

    res.json({ players: result.rows });
  } catch (error) {
    console.error('Error fetching team players:', error);
    res.status(500).json({ error: 'Failed to fetch team players' });
  }
});

/**
 * POST /api/committee/:uni_id/teams/:team_id/players
 * Add a player to a team
 */
router.post('/:uni_id/teams/:team_id/players', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, team_id } = req.params;
  const { user_id, player_role } = req.body;

  if (!user_id) {
    return res.status(400).json({ error: 'user_id is required' });
  }

  try {
    // Get the team to check its game_id
    const teamCheck = await req.db.query(
      'SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2',
      [team_id, uni_id]
    );

    if (teamCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const team = teamCheck.rows[0];

    // Check if user has manage_teams permission for this game
    const hasTeamManagePerm = await hasPermission(
      req.db,
      req.session.userId,
      parseInt(uni_id),
      'manage_teams',
      team.game_id
    );

    if (!hasTeamManagePerm) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to manage teams for this game'
      });
    }

    // Verify user belongs to this university
    const userCheck = await req.db.query(
      'SELECT uni_id FROM "User" WHERE user_id = $1',
      [user_id]
    );

    if (userCheck.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (userCheck.rows[0].uni_id !== parseInt(uni_id)) {
      return res.status(400).json({ error: 'User does not belong to this university' });
    }

    // Check if user is already on the team
    const existingPlayer = await req.db.query(
      'SELECT * FROM teamuser WHERE user_id = $1 AND team_id = $2 AND is_active = TRUE',
      [user_id, team_id]
    );

    if (existingPlayer.rows.length > 0) {
      return res.status(400).json({ error: 'User is already on this team' });
    }

    // Add player to team
    await req.db.query(
      `INSERT INTO teamuser (user_id, team_id, joined_at, is_active, player_role)
       VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE, $3)`,
      [user_id, team_id, player_role || null]
    );

    // Get team and game info for audit log
    const teamInfo = await req.db.query(
      `SELECT t.team_name, g.game_name, u.username, u.display_name
       FROM team t
       JOIN game g ON t.game_id = g.game_id
       LEFT JOIN "User" u ON u.user_id = $1
       WHERE t.team_id = $2`,
      [user_id, team_id]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.ADD_PLAYER,
      TARGET_TYPES.TEAM,
      parseInt(team_id),
      {
        player_user_id: user_id,
        player_username: teamInfo.rows[0].username,
        player_display_name: teamInfo.rows[0].display_name,
        player_role: player_role,
        team_id: team_id,
        team_name: teamInfo.rows[0].team_name,
        game_name: teamInfo.rows[0].game_name
      }
    );

    res.status(201).json({
      success: true,
      message: 'Player added to team'
    });
  } catch (error) {
    console.error('Error adding player to team:', error);
    res.status(500).json({ error: 'Failed to add player to team' });
  }
});

/**
 * DELETE /api/committee/:uni_id/teams/:team_id/players/:user_id
 * Remove a player from a team
 */
router.delete('/:uni_id/teams/:team_id/players/:user_id', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, team_id, user_id } = req.params;

  try {
    // Get the team to check its game_id
    const teamCheck = await req.db.query(
      'SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2',
      [team_id, uni_id]
    );

    if (teamCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const team = teamCheck.rows[0];

    // Check if user has manage_teams permission for this game
    const hasTeamManagePerm = await hasPermission(
      req.db,
      req.session.userId,
      parseInt(uni_id),
      'manage_teams',
      team.game_id
    );

    if (!hasTeamManagePerm) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to manage teams for this game'
      });
    }

    // Remove player from team
    const result = await req.db.query(
      `UPDATE teamuser
       SET is_active = FALSE, left_at = CURRENT_TIMESTAMP
       WHERE user_id = $1 AND team_id = $2 AND is_active = TRUE
       RETURNING *`,
      [user_id, team_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found on this team' });
    }

    // Get team and game info for audit log
    const teamInfo = await req.db.query(
      `SELECT t.team_name, g.game_name, u.username, u.display_name
       FROM team t
       JOIN game g ON t.game_id = g.game_id
       LEFT JOIN "User" u ON u.user_id = $1
       WHERE t.team_id = $2`,
      [user_id, team_id]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.REMOVE_PLAYER,
      TARGET_TYPES.TEAM,
      parseInt(team_id),
      {
        player_user_id: parseInt(user_id),
        player_username: teamInfo.rows[0].username,
        player_display_name: teamInfo.rows[0].display_name,
        team_id: parseInt(team_id),
        team_name: teamInfo.rows[0].team_name,
        game_name: teamInfo.rows[0].game_name
      }
    );

    res.json({
      success: true,
      message: 'Player removed from team'
    });
  } catch (error) {
    console.error('Error removing player from team:', error);
    res.status(500).json({ error: 'Failed to remove player from team' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/players/:user_id/role
 * Update a player's role/position on the team
 */
router.put('/:uni_id/teams/:team_id/players/:user_id/role', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, team_id, user_id } = req.params;
  const { player_role } = req.body;

  try {
    // Get the team to check its game_id
    const teamCheck = await req.db.query(
      'SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2',
      [team_id, uni_id]
    );

    if (teamCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const team = teamCheck.rows[0];

    // Check if user has manage_teams permission for this game
    const hasTeamManagePerm = await hasPermission(
      req.db,
      req.session.userId,
      parseInt(uni_id),
      'manage_teams',
      team.game_id
    );

    if (!hasTeamManagePerm) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to manage teams for this game'
      });
    }

    // Verify player is on the team
    const playerCheck = await req.db.query(
      'SELECT * FROM teamuser WHERE user_id = $1 AND team_id = $2 AND is_active = TRUE',
      [user_id, team_id]
    );

    if (playerCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found on this team' });
    }

    // Update player role
    await req.db.query(
      'UPDATE teamuser SET player_role = $1 WHERE user_id = $2 AND team_id = $3 AND is_active = TRUE',
      [player_role || null, user_id, team_id]
    );

    // Get team and game info for audit log
    const teamInfo = await req.db.query(
      `SELECT t.team_name, g.game_name, u.username, u.display_name
       FROM team t
       JOIN game g ON t.game_id = g.game_id
       LEFT JOIN "User" u ON u.user_id = $1
       WHERE t.team_id = $2`,
      [user_id, team_id]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.UPDATE_PLAYER_ROLE,
      TARGET_TYPES.TEAM,
      parseInt(team_id),
      {
        player_user_id: parseInt(user_id),
        player_username: teamInfo.rows[0].username,
        player_display_name: teamInfo.rows[0].display_name,
        player_role: player_role || null,
        team_name: teamInfo.rows[0].team_name,
        game_name: teamInfo.rows[0].game_name
      }
    );

    res.json({
      success: true,
      message: 'Player role updated'
    });
  } catch (error) {
    console.error('Error updating player role:', error);
    res.status(500).json({ error: 'Failed to update player role' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/captain
 * Set or update team captain
 */
router.put('/:uni_id/teams/:team_id/captain', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, team_id } = req.params;
  const { user_id } = req.body;

  try {
    // Get the team to check its game_id
    const teamCheck = await req.db.query(
      'SELECT game_id FROM team WHERE team_id = $1 AND uni_id = $2',
      [team_id, uni_id]
    );

    if (teamCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const team = teamCheck.rows[0];

    // Check if user has manage_teams permission for this game
    const hasTeamManagePerm = await hasPermission(
      req.db,
      req.session.userId,
      parseInt(uni_id),
      'manage_teams',
      team.game_id
    );

    if (!hasTeamManagePerm) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'You do not have permission to manage teams for this game'
      });
    }

    // If user_id is provided, verify they're on the team
    if (user_id) {
      const playerCheck = await req.db.query(
        'SELECT * FROM teamuser WHERE user_id = $1 AND team_id = $2 AND is_active = TRUE',
        [user_id, team_id]
      );

      if (playerCheck.rows.length === 0) {
        return res.status(400).json({ error: 'User must be on the team to be captain' });
      }
    }

    // Get team and game info for audit log
    const teamInfo = await req.db.query(
      `SELECT t.team_name, g.game_name, u.username, u.display_name
       FROM team t
       JOIN game g ON t.game_id = g.game_id
       LEFT JOIN "User" u ON u.user_id = $1
       WHERE t.team_id = $2`,
      [user_id, team_id]
    );

    // Update team captain (null to remove captain)
    await req.db.query(
      'UPDATE team SET captain_id = $1 WHERE team_id = $2',
      [user_id || null, team_id]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.SET_CAPTAIN,
      TARGET_TYPES.TEAM,
      parseInt(team_id),
      {
        captain_user_id: user_id || null,
        captain_username: teamInfo.rows[0]?.username || null,
        captain_display_name: teamInfo.rows[0]?.display_name || null,
        team_name: teamInfo.rows[0].team_name,
        game_name: teamInfo.rows[0].game_name
      }
    );

    res.json({
      success: true,
      message: user_id ? 'Team captain updated' : 'Team captain removed'
    });
  } catch (error) {
    console.error('Error updating team captain:', error);
    res.status(500).json({ error: 'Failed to update team captain' });
  }
});

// ============================================================================
// TASK MANAGEMENT
// ============================================================================

/**
 * GET /api/committee/:uni_id/tasks
 * Get all tasks for a university (committee members can see all)
 */
router.get('/:uni_id/tasks', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id } = req.params;
  const { status, assigned_to } = req.query;

  try {
    // Check if user is committee member
    const isMember = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
      ) as is_member`,
      [req.session.userId, uni_id]
    );

    if (!isMember.rows[0].is_member) {
      return res.status(403).json({ error: 'Not a committee member' });
    }

    // Build query with optional filters
    let query = `
      SELECT
        t.task_id,
        t.title,
        t.description,
        t.priority,
        t.status,
        t.due_date,
        t.created_at,
        t.completed_at,
        t.assigned_to,
        t.assigned_to_role,
        assigned_user.user_id as assigned_to_id,
        assigned_user.display_name as assigned_to_name,
        assigned_user.username as assigned_to_username,
        assigned_user.avatar_url as assigned_to_avatar,
        assigned_role.role_name as assigned_to_role_name,
        assigned_by_user.user_id as assigned_by_id,
        assigned_by_user.display_name as assigned_by_name,
        assigned_by_user.username as assigned_by_username,
        -- Check if current user has the assigned role
        EXISTS (
          SELECT 1 FROM usercommitteerole ucr2
          WHERE ucr2.user_id = $2
            AND ucr2.role_id = t.assigned_to_role
            AND ucr2.is_active = TRUE
        ) as user_has_assigned_role,
        -- Count comments
        (SELECT COUNT(*) FROM taskcomment tc WHERE tc.task_id = t.task_id) as comment_count
      FROM committeetask t
      LEFT JOIN "User" assigned_user ON t.assigned_to = assigned_user.user_id
      LEFT JOIN committeerole assigned_role ON t.assigned_to_role = assigned_role.role_id
      LEFT JOIN "User" assigned_by_user ON t.assigned_by = assigned_by_user.user_id
      WHERE t.uni_id = $1
    `;

    const params = [uni_id, req.session.userId];
    let paramCount = 3;

    if (status) {
      query += ` AND t.status = $${paramCount}`;
      params.push(status);
      paramCount++;
    }

    if (assigned_to) {
      query += ` AND t.assigned_to = $${paramCount}`;
      params.push(assigned_to);
      paramCount++;
    }

    query += ' ORDER BY t.created_at DESC';

    const result = await req.db.query(query, params);

    res.json({ tasks: result.rows });
  } catch (error) {
    console.error('Error fetching tasks:', error);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

/**
 * POST /api/committee/:uni_id/tasks
 * Create a new task (requires manage_tasks permission)
 */
router.post('/:uni_id/tasks', requirePermission('manage_tasks'), async (req, res) => {
  const { uni_id } = req.params;
  const { title, description, priority, assigned_to, assigned_to_role, due_date } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Title is required' });
  }

  // Ensure task is assigned to either a user OR a role, not both
  if (assigned_to && assigned_to_role) {
    return res.status(400).json({ error: 'Task cannot be assigned to both a user and a role' });
  }

  try {
    let assignedRoleName = null;

    // Verify assigned_to user belongs to this university if provided
    if (assigned_to) {
      const userCheck = await req.db.query(
        `SELECT EXISTS (
          SELECT 1 FROM usercommitteerole ucr
          JOIN committeerole cr ON ucr.role_id = cr.role_id
          WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
        ) as is_member`,
        [assigned_to, uni_id]
      );

      if (!userCheck.rows[0].is_member) {
        return res.status(400).json({ error: 'Assigned user is not a committee member' });
      }
    }

    // Verify assigned_to_role belongs to this university if provided
    if (assigned_to_role) {
      const roleCheck = await req.db.query(
        'SELECT role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
        [assigned_to_role, uni_id]
      );

      if (roleCheck.rows.length === 0) {
        return res.status(400).json({ error: 'Assigned role does not exist in this university' });
      }

      assignedRoleName = roleCheck.rows[0].role_name;
    }

    const result = await req.db.query(
      `INSERT INTO committeetask (uni_id, title, description, priority, assigned_to, assigned_to_role, assigned_by, due_date, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
       RETURNING task_id`,
      [
        uni_id,
        title.trim(),
        description || null,
        priority || 'medium',
        assigned_to || null,
        assigned_to_role || null,
        req.session.userId,
        due_date || null
      ]
    );

    const taskId = result.rows[0].task_id;

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.CREATE_TASK,
      TARGET_TYPES.TASK,
      taskId,
      {
        title: title.trim(),
        priority: priority || 'medium',
        assigned_to: assigned_to || null,
        assigned_to_role: assigned_to_role || null,
        assigned_to_role_name: assignedRoleName
      }
    );

    res.status(201).json({
      success: true,
      task_id: taskId,
      message: 'Task created successfully'
    });
  } catch (error) {
    console.error('Error creating task:', error);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

/**
 * PUT /api/committee/:uni_id/tasks/:task_id
 * Update a task (requires manage_tasks permission or being the assignee)
 */
router.put('/:uni_id/tasks/:task_id', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, task_id } = req.params;
  const { title, description, priority, status, assigned_to, assigned_to_role, due_date } = req.body;

  try {
    // Get the task
    const taskCheck = await req.db.query(
      'SELECT assigned_to, assigned_to_role, assigned_by, status FROM committeetask WHERE task_id = $1 AND uni_id = $2',
      [task_id, uni_id]
    );

    if (taskCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const task = taskCheck.rows[0];

    // Check if user has permission to update
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_tasks');
    const isAssignee = task.assigned_to === req.session.userId;
    const isAssigner = task.assigned_by === req.session.userId;

    // Check if user has the assigned role
    let hasAssignedRole = false;
    if (task.assigned_to_role) {
      const roleCheck = await req.db.query(
        `SELECT EXISTS (
          SELECT 1 FROM usercommitteerole ucr
          WHERE ucr.user_id = $1 AND ucr.role_id = $2 AND ucr.is_active = TRUE
        ) as has_role`,
        [req.session.userId, task.assigned_to_role]
      );
      hasAssignedRole = roleCheck.rows[0].has_role;
    }

    // User can update if they can manage tasks, are the assignee, or have the assigned role
    if (!canManage && !isAssignee && !hasAssignedRole) {
      return res.status(403).json({ error: 'Insufficient permissions to update this task' });
    }

    // Allow reopening completed tasks if user is assignee, assigner, or has manage permission
    if (task.status === 'completed' && status && status !== 'completed') {
      if (!canManage && !isAssignee && !isAssigner && !hasAssignedRole) {
        return res.status(403).json({ error: 'Only the assignee, assigner, or task managers can reopen completed tasks' });
      }
    }

    // Build update query
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (title !== undefined && title.trim()) {
      updates.push(`title = $${paramCount++}`);
      values.push(title.trim());
    }
    if (description !== undefined) {
      updates.push(`description = $${paramCount++}`);
      values.push(description);
    }
    if (priority !== undefined) {
      updates.push(`priority = $${paramCount++}`);
      values.push(priority);
    }
    if (status !== undefined) {
      updates.push(`status = $${paramCount++}`);
      values.push(status);

      // Set completed_at if status is completed
      if (status === 'completed') {
        updates.push(`completed_at = CURRENT_TIMESTAMP`);
      } else if (task.status === 'completed' && status !== 'completed') {
        // Clear completed_at if uncompleting
        updates.push(`completed_at = NULL`);
      }
    }
    if ((assigned_to !== undefined || assigned_to_role !== undefined) && canManage) {
      // Only users with manage_tasks can reassign
      // Ensure task is assigned to either a user OR a role, not both
      if (assigned_to !== undefined && assigned_to_role !== undefined && assigned_to && assigned_to_role) {
        return res.status(400).json({ error: 'Task cannot be assigned to both a user and a role' });
      }

      if (assigned_to !== undefined) {
        updates.push(`assigned_to = $${paramCount++}`);
        values.push(assigned_to);
        // If reassigning to a user, clear role assignment
        updates.push(`assigned_to_role = NULL`);
      }
      if (assigned_to_role !== undefined) {
        updates.push(`assigned_to_role = $${paramCount++}`);
        values.push(assigned_to_role);
        // If reassigning to a role, clear user assignment
        updates.push(`assigned_to = NULL`);
      }
    }
    if (due_date !== undefined && canManage) {
      updates.push(`due_date = $${paramCount++}`);
      values.push(due_date);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(task_id);

    await req.db.query(
      `UPDATE committeetask SET ${updates.join(', ')} WHERE task_id = $${paramCount}`,
      values
    );

    // Log the action - track which fields were updated
    const updatedFields = [];
    if (title !== undefined) updatedFields.push('title');
    if (description !== undefined) updatedFields.push('description');
    if (priority !== undefined) updatedFields.push('priority');
    if (status !== undefined) updatedFields.push('status');
    if (assigned_to !== undefined) updatedFields.push('assigned_to');
    if (due_date !== undefined) updatedFields.push('due_date');

    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.UPDATE_TASK,
      TARGET_TYPES.TASK,
      parseInt(task_id),
      {
        updated_fields: updatedFields,
        new_status: status
      }
    );

    res.json({
      success: true,
      message: 'Task updated successfully'
    });
  } catch (error) {
    console.error('Error updating task:', error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

/**
 * DELETE /api/committee/:uni_id/tasks/:task_id
 * Delete a task (requires manage_tasks permission)
 */
router.delete('/:uni_id/tasks/:task_id', requirePermission('manage_tasks'), async (req, res) => {
  const { uni_id, task_id } = req.params;

  try {
    const result = await req.db.query(
      'DELETE FROM committeetask WHERE task_id = $1 AND uni_id = $2 RETURNING *',
      [task_id, uni_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const deletedTask = result.rows[0];

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.DELETE_TASK,
      TARGET_TYPES.TASK,
      parseInt(task_id),
      {
        title: deletedTask.title,
        status: deletedTask.status
      }
    );

    res.json({
      success: true,
      message: 'Task deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting task:', error);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

/**
 * GET /api/committee/:uni_id/tasks/:task_id/comments
 * Get comments for a task
 */
router.get('/:uni_id/tasks/:task_id/comments', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, task_id } = req.params;

  try {
    // Verify user is committee member
    const isMember = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
      ) as is_member`,
      [req.session.userId, uni_id]
    );

    if (!isMember.rows[0].is_member) {
      return res.status(403).json({ error: 'Not a committee member' });
    }

    const result = await req.db.query(
      `SELECT
        tc.comment_id,
        tc.comment,
        tc.created_at,
        tc.updated_at,
        u.user_id,
        u.display_name,
        u.username,
        u.avatar_url
      FROM taskcomment tc
      JOIN "User" u ON tc.user_id = u.user_id
      JOIN committeetask t ON tc.task_id = t.task_id
      WHERE tc.task_id = $1 AND t.uni_id = $2
      ORDER BY tc.created_at ASC`,
      [task_id, uni_id]
    );

    res.json({ comments: result.rows });
  } catch (error) {
    console.error('Error fetching comments:', error);
    res.status(500).json({ error: 'Failed to fetch comments' });
  }
});

/**
 * POST /api/committee/:uni_id/tasks/:task_id/comments
 * Add a comment to a task
 */
router.post('/:uni_id/tasks/:task_id/comments', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, task_id } = req.params;
  const { comment } = req.body;

  if (!comment || !comment.trim()) {
    return res.status(400).json({ error: 'Comment is required' });
  }

  try {
    // Verify task exists and belongs to university
    const taskCheck = await req.db.query(
      'SELECT task_id FROM committeetask WHERE task_id = $1 AND uni_id = $2',
      [task_id, uni_id]
    );

    if (taskCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }

    // Verify user is committee member
    const isMember = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
      ) as is_member`,
      [req.session.userId, uni_id]
    );

    if (!isMember.rows[0].is_member) {
      return res.status(403).json({ error: 'Not a committee member' });
    }

    const result = await req.db.query(
      `INSERT INTO taskcomment (task_id, user_id, comment)
       VALUES ($1, $2, $3)
       RETURNING comment_id`,
      [task_id, req.session.userId, comment.trim()]
    );

    res.status(201).json({
      success: true,
      comment_id: result.rows[0].comment_id,
      message: 'Comment added successfully'
    });
  } catch (error) {
    console.error('Error adding comment:', error);
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

// ============================================================================
// AUDIT LOG
// ============================================================================

/**
 * GET /api/committee/:uni_id/audit-log
 * Get audit log for committee actions (admin/president only)
 */
router.get('/:uni_id/audit-log', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id } = req.params;
  const { limit = 100, offset = 0 } = req.query;

  try {
    // Check if user has admin permission OR is president
    const hasAdminPerm = await hasPermission(
      req.db,
      req.session.userId,
      parseInt(uni_id),
      'admin'
    );

    const isPresidentUser = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1
          AND cr.uni_id = $2
          AND LOWER(cr.role_name) = 'president'
          AND ucr.is_active = TRUE
      ) as is_president`,
      [req.session.userId, uni_id]
    );

    if (!hasAdminPerm && !isPresidentUser.rows[0].is_president) {
      return res.status(403).json({
        error: 'Insufficient permissions',
        message: 'Only presidents and admins can view audit logs'
      });
    }

    // Fetch audit log entries
    const result = await req.db.query(
      `SELECT
        cal.log_id,
        cal.action_type,
        cal.target_type,
        cal.target_id,
        cal.details,
        cal.created_at,
        u.user_id,
        u.username,
        u.display_name,
        u.avatar_url,
        target_user.username as target_username,
        target_user.display_name as target_display_name
      FROM committeeauditlog cal
      JOIN "User" u ON cal.user_id = u.user_id
      LEFT JOIN "User" target_user ON cal.target_type = 'user' AND cal.target_id = target_user.user_id
      WHERE cal.uni_id = $1
      ORDER BY cal.created_at DESC
      LIMIT $2 OFFSET $3`,
      [uni_id, parseInt(limit), parseInt(offset)]
    );

    // Get total count
    const countResult = await req.db.query(
      'SELECT COUNT(*) as total FROM committeeauditlog WHERE uni_id = $1',
      [uni_id]
    );

    res.json({
      logs: result.rows,
      total: parseInt(countResult.rows[0].total),
      limit: parseInt(limit),
      offset: parseInt(offset)
    });
  } catch (error) {
    console.error('Error fetching audit log:', error);
    res.status(500).json({ error: 'Failed to fetch audit log' });
  }
});

export default router;
