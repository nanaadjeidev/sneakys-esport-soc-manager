/**
 * Committee Management Routes
 *
 * Routes for presidents and committee members to manage their university's committee
 */

import express from 'express';
import { requirePermission, requirePresident, hasPermission, getUserPermissions } from '../middleware/permissions.js';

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

    // Add permission
    await req.db.query(
      `INSERT INTO rolepermission (role_id, permission_type, game_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (role_id, permission_type, game_id) DO NOTHING`,
      [role_id, permission_type, game_id || null]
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
        assigned_user.user_id as assigned_to_id,
        assigned_user.display_name as assigned_to_name,
        assigned_user.username as assigned_to_username,
        assigned_user.avatar_url as assigned_to_avatar,
        assigned_by_user.user_id as assigned_by_id,
        assigned_by_user.display_name as assigned_by_name,
        assigned_by_user.username as assigned_by_username,
        -- Count comments
        (SELECT COUNT(*) FROM taskcomment tc WHERE tc.task_id = t.task_id) as comment_count
      FROM committeetask t
      LEFT JOIN "User" assigned_user ON t.assigned_to = assigned_user.user_id
      LEFT JOIN "User" assigned_by_user ON t.assigned_by = assigned_by_user.user_id
      WHERE t.uni_id = $1
    `;

    const params = [uni_id];
    let paramCount = 2;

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
  const { title, description, priority, assigned_to, due_date } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Title is required' });
  }

  try {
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

    const result = await req.db.query(
      `INSERT INTO committeetask (uni_id, title, description, priority, assigned_to, assigned_by, due_date, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
       RETURNING task_id`,
      [
        uni_id,
        title.trim(),
        description || null,
        priority || 'medium',
        assigned_to || null,
        req.session.userId,
        due_date || null
      ]
    );

    res.status(201).json({
      success: true,
      task_id: result.rows[0].task_id,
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
  const { title, description, priority, status, assigned_to, due_date } = req.body;

  try {
    // Get the task
    const taskCheck = await req.db.query(
      'SELECT assigned_to FROM committeetask WHERE task_id = $1 AND uni_id = $2',
      [task_id, uni_id]
    );

    if (taskCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }

    const task = taskCheck.rows[0];

    // Check if user has permission to update
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_tasks');
    const isAssignee = task.assigned_to === req.session.userId;

    if (!canManage && !isAssignee) {
      return res.status(403).json({ error: 'Insufficient permissions to update this task' });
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
    if (assigned_to !== undefined && canManage) {
      // Only users with manage_tasks can reassign
      updates.push(`assigned_to = $${paramCount++}`);
      values.push(assigned_to);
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

export default router;
