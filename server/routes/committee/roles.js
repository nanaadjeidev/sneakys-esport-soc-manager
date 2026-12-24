/**
 * Committee Roles Routes
 *
 * Role CRUD, permission management, Discord role mappings, audit log
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { requirePresident, requirePresidentOrCommitteeAdmin } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES } from '../../utils/auditLog.js';

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniAndIdParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  id: z.coerce.number().int().positive(),
});

const RoleBody = z.object({
  role_name: z.string().min(1).max(100),
  role_description: z.string().optional().nullable(),
  role_order: z.coerce.number().int().optional(),
});

const RoleOrderBody = z.object({
  role_order: z.coerce.number().int(),
});

const DiscordMappingsBody = z.object({
  mappings: z.array(z.object({
    role_id: z.coerce.number().int().positive(),
    discord_role_id: z.string().optional().nullable(),
    discord_sync_add: z.boolean().optional(),
    discord_sync_remove: z.boolean().optional(),
  })),
});

const PermissionBody = z.object({
  permission_type: z.string().min(1),
  game_id: z.coerce.number().int().optional().nullable(),
});

/**
 * GET /api/committee/:uni_id/roles
 * Get all roles for a university
 */
router.get('/roles', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;

  try {
    // EXPLAIN ANALYZE:
    //   Index scan on usercommitteerole via idx_usercommitteerole_user_id (user_id = $1)
    //   Index scan on committeerole via pk_committeerole (role_id)
    //   Filter on uni_id and is_active
    const isMember = await req.db.query(
      `SELECT EXISTS (
        SELECT 1 FROM usercommitteerole ucr
        JOIN committeerole cr ON ucr.role_id = cr.role_id
        WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
      ) as is_member`,
      [req.session.userId, uni_id]
    );
    if (!isMember.rows[0].is_member) return res.status(403).json({ error: 'Not a committee member' });

    const userOrderResult = await req.db.query(
      `SELECT MIN(cr.role_order) as min_order
       FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
      [req.session.userId, uni_id]
    );
    const userMinRoleOrder = userOrderResult.rows[0]?.min_order ?? 999;

    const result = await req.db.query(
      `SELECT
        cr.role_id, cr.role_name, cr.role_description, cr.role_order, cr.discord_role_id, cr.created_at, cr.is_president,
        cr.discord_sync_add, cr.discord_sync_remove,
        COALESCE(json_agg(json_build_object('permission_id', rp.permission_id, 'permission_type', rp.permission_type, 'game_id', rp.game_id, 'game_name', g.game_name)) FILTER (WHERE rp.permission_id IS NOT NULL), '[]') as permissions,
        (SELECT COUNT(*) FROM usercommitteerole ucr WHERE ucr.role_id = cr.role_id AND ucr.is_active = TRUE) as member_count
      FROM committeerole cr
      LEFT JOIN rolepermission rp ON cr.role_id = rp.role_id
      LEFT JOIN game g ON rp.game_id = g.game_id
      WHERE cr.uni_id = $1
      GROUP BY cr.role_id
      ORDER BY cr.role_order, cr.role_name`,
      [uni_id]
    );
    res.json({ roles: result.rows, user_min_role_order: userMinRoleOrder });
  } catch (error) {
    logger.error('committee.roles.fetch_failed', ctx(req, { event: 'committee.roles.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

/**
 * POST /api/committee/:uni_id/roles
 */
router.post('/roles', requirePresident(), validate(RoleBody), async (req, res) => {
  const { uni_id } = req.params;
  const { role_name, role_description, role_order } = req.body;
  try {
    const existing = await req.db.query('SELECT role_id FROM committeerole WHERE uni_id = $1 AND LOWER(role_name) = LOWER($2)', [uni_id, role_name.trim()]);
    if (existing.rows.length > 0) return res.status(400).json({ error: 'A role with this name already exists' });

    const result = await req.db.query(
      `INSERT INTO committeerole (role_name, role_description, role_order, uni_id) VALUES ($1, $2, $3, $4) RETURNING *`,
      [role_name.trim(), role_description || null, role_order || 999, uni_id]
    );
    res.status(201).json({ success: true, role: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create role' });
  }
});

/**
 * PUT /api/committee/:uni_id/roles/:id
 */
router.put('/roles/:id', requirePresident(), validate(UniAndIdParams, 'params'), validate(RoleBody.partial()), async (req, res) => {
  const { uni_id, id: role_id } = req.params;
  const { role_name, role_description, role_order } = req.body;
  try {
    const roleCheck = await req.db.query('SELECT role_name, is_president FROM committeerole WHERE role_id = $1 AND uni_id = $2', [role_id, uni_id]);
    if (roleCheck.rows.length === 0) return res.status(404).json({ error: 'Role not found' });

    const updates = [];
    const values = [];
    let p = 1;
    if (role_name?.trim()) { updates.push(`role_name = $${p++}`); values.push(role_name.trim()); }
    if (role_description !== undefined) { updates.push(`role_description = $${p++}`); values.push(role_description); }
    // President role order is always 1 and cannot be changed
    if (role_order !== undefined && !roleCheck.rows[0].is_president) { updates.push(`role_order = $${p++}`); values.push(role_order); }
    if (updates.length === 0) return res.status(400).json({ error: 'No fields' });

    values.push(role_id);
    const result = await req.db.query(`UPDATE committeerole SET ${updates.join(', ')} WHERE role_id = $${p} RETURNING *`, values);
    res.json({ success: true, role: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update role' });
  }
});

/**
 * DELETE /api/committee/:uni_id/roles/:id
 */
router.delete('/roles/:id', requirePresident(), validate(UniAndIdParams, 'params'), async (req, res) => {
  const { uni_id, id: role_id } = req.params;
  try {
    const roleCheck = await req.db.query('SELECT role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2', [role_id, uni_id]);
    if (roleCheck.rows.length === 0) return res.status(404).json({ error: 'Role not found' });

    const membersCheck = await req.db.query('SELECT COUNT(*) as count FROM usercommitteerole WHERE role_id = $1 AND is_active = TRUE', [role_id]);
    if (parseInt(membersCheck.rows[0].count) > 0) return res.status(400).json({ error: 'Role has active members' });

    await req.db.query('DELETE FROM committeerole WHERE role_id = $1', [role_id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete role' });
  }
});

/**
 * PATCH /api/committee/:uni_id/roles/:id/order
 */
router.patch('/roles/:id/order', validate(UniAndIdParams, 'params'), validate(RoleOrderBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id: role_id } = req.params;
  const { role_order } = req.body;
  try {
    const userOrderResult = await req.db.query(
      `SELECT MIN(cr.role_order) as min_order FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
      [req.session.userId, uni_id]
    );
    const userMinRoleOrder = userOrderResult.rows[0]?.min_order;
    if (userMinRoleOrder == null) return res.status(403).json({ error: 'Not committee' });

    const roleResult = await req.db.query('SELECT role_order, is_president FROM committeerole WHERE role_id = $1 AND uni_id = $2', [role_id, uni_id]);
    if (roleResult.rows.length === 0) return res.status(404).json({ error: 'Role not found' });
    if (roleResult.rows[0].is_president) return res.status(403).json({ error: 'The President role order cannot be changed' });
    if (roleResult.rows[0].role_order <= userMinRoleOrder) return res.status(403).json({ error: 'Cannot reorder higher roles' });

    await req.db.query('UPDATE committeerole SET role_order = $1 WHERE role_id = $2', [Number(role_order), role_id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to reorder' });
  }
});

/**
 * PATCH /api/committee/:uni_id/roles/discord-mappings
 */
router.patch('/roles/discord-mappings', requirePresident(), validate(DiscordMappingsBody), async (req, res) => {
  const { uni_id } = req.params;
  const { mappings } = req.body;
  try {
    // Exclude the president role from sync settings — presidency transfers only via dedicated flow
    const presidentCheck = await req.db.query(
      `SELECT role_id FROM committeerole WHERE uni_id = $1 AND is_president = TRUE`,
      [uni_id]
    );
    const presidentIds = new Set(presidentCheck.rows.map(r => r.role_id));
    const validMappings = mappings.filter(m => m.role_id && !presidentIds.has(m.role_id));

    if (validMappings.length > 0) {
      await req.db.query(
        `UPDATE committeerole AS cr
         SET discord_role_id   = v.discord_role_id,
             discord_sync_add    = v.discord_sync_add,
             discord_sync_remove = v.discord_sync_remove
         FROM UNNEST($1::int[], $2::text[], $3::bool[], $4::bool[]) AS v(role_id, discord_role_id, discord_sync_add, discord_sync_remove)
         WHERE cr.role_id = v.role_id AND cr.uni_id = $5`,
        [
          validMappings.map(m => m.role_id),
          validMappings.map(m => m.discord_role_id || null),
          validMappings.map(m => m.discord_sync_add !== false),
          validMappings.map(m => m.discord_sync_remove !== false),
          uni_id,
        ]
      );
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update mappings' });
  }
});

/**
 * POST /api/committee/:uni_id/roles/:id/permissions
 */
router.post('/roles/:id/permissions', requirePresidentOrCommitteeAdmin(), validate(UniAndIdParams, 'params'), validate(PermissionBody), async (req, res) => {
  const { uni_id, id: role_id } = req.params;
  const { permission_type, game_id } = req.body;
  try {
    const roleCheck = await req.db.query('SELECT role_id, role_order, is_president FROM committeerole WHERE role_id = $1 AND uni_id = $2', [role_id, uni_id]);
    if (roleCheck.rows.length === 0) return res.status(404).json({ error: 'Role not found' });
    if (roleCheck.rows[0].is_president) return res.status(400).json({ error: 'Cannot edit president role' });

    // Committee admins (non-presidents) have additional restrictions
    if (req.isCommitteeAdmin) {
      if (permission_type === 'admin') {
        return res.status(403).json({ error: 'Only presidents can grant the admin permission' });
      }
      const userOrderResult = await req.db.query(
        `SELECT MIN(cr.role_order) as min_order FROM usercommitteerole ucr JOIN committeerole cr ON ucr.role_id = cr.role_id WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
        [req.session.userId, uni_id]
      );
      const userMinOrder = userOrderResult.rows[0]?.min_order ?? 999;
      if (roleCheck.rows[0].role_order <= userMinOrder) {
        return res.status(403).json({ error: 'You can only edit permissions for roles below your own level in the hierarchy' });
      }
    }

    await req.db.query(`INSERT INTO rolepermission (role_id, permission_type, game_id) VALUES ($1, $2, $3)`, [role_id, permission_type, game_id || null]);
    res.status(201).json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to add permission' });
  }
});

/**
 * DELETE /api/committee/:uni_id/roles/:role_id/permissions/:permission_id
 */
router.delete('/roles/:id/permissions/:permission_id', requirePresidentOrCommitteeAdmin(), validate(z.object({ uni_id: z.coerce.number().int().positive(), id: z.coerce.number().int().positive(), permission_id: z.coerce.number().int().positive() }), 'params'), async (req, res) => {
  const { uni_id, id: role_id, permission_id } = req.params;
  try {
    const roleCheck = await req.db.query('SELECT is_president, role_order FROM committeerole WHERE role_id = $1 AND uni_id = $2', [role_id, uni_id]);
    if (roleCheck.rows.length === 0) return res.status(404).json({ error: 'Role not found' });
    if (roleCheck.rows[0].is_president) return res.status(400).json({ error: 'Cannot edit president' });

    // Committee admins (non-presidents) have additional restrictions
    if (req.isCommitteeAdmin) {
      const permCheck = await req.db.query('SELECT permission_type FROM rolepermission WHERE permission_id = $1', [permission_id]);
      if (permCheck.rows[0]?.permission_type === 'admin') {
        return res.status(403).json({ error: 'Only presidents can remove the admin permission' });
      }
      const userOrderResult = await req.db.query(
        `SELECT MIN(cr.role_order) as min_order FROM usercommitteerole ucr JOIN committeerole cr ON ucr.role_id = cr.role_id WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
        [req.session.userId, uni_id]
      );
      const userMinOrder = userOrderResult.rows[0]?.min_order ?? 999;
      if (roleCheck.rows[0].role_order <= userMinOrder) {
        return res.status(403).json({ error: 'You can only edit permissions for roles below your own level in the hierarchy' });
      }
    }

    await req.db.query('DELETE FROM rolepermission WHERE permission_id = $1 AND role_id = $2', [permission_id, role_id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove' });
  }
});

// ── Quick role setup wizard ───────────────────────────────────────────────────

const BulkRoleEntry = z.object({
  role_name: z.string().min(1).max(100),
  role_description: z.string().optional().nullable(),
  role_order: z.coerce.number().int().optional(),
  permissions: z.array(z.string().min(1)).optional(),
});

const BulkRolesBody = z.object({
  roles: z.array(BulkRoleEntry).min(1).max(30),
});

/**
 * GET /api/committee/:uni_id/roles/setup-status
 * Returns whether the quick setup wizard should be shown.
 * Shows when: president, ≤1 role exists, and not yet dismissed.
 */
router.get('/roles/setup-status', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const presCheck = await req.db.query(
      `SELECT EXISTS (
         SELECT 1 FROM usercommitteerole ucr
         JOIN committeerole cr ON ucr.role_id = cr.role_id
         WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND cr.is_president = TRUE AND ucr.is_active = TRUE
       ) as is_president`,
      [req.session.userId, uni_id]
    );
    if (!presCheck.rows[0].is_president) return res.json({ show: false });

    const uni = await req.db.query(
      'SELECT roles_quick_setup_dismissed FROM University WHERE uni_id = $1',
      [uni_id]
    );
    if (!uni.rows[0] || uni.rows[0].roles_quick_setup_dismissed) return res.json({ show: false });

    const roleCount = await req.db.query(
      'SELECT COUNT(*) as count FROM CommitteeRole WHERE uni_id = $1',
      [uni_id]
    );
    res.json({ show: parseInt(roleCount.rows[0].count) <= 1 });
  } catch (error) {
    logger.error('committee.setup_status.failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to check setup status' });
  }
});

/**
 * POST /api/committee/:uni_id/roles/setup-dismiss
 * Dismisses the quick setup wizard without creating roles.
 */
router.post('/roles/setup-dismiss', requirePresident(), async (req, res) => {
  const { uni_id } = req.params;
  try {
    await req.db.query(
      'UPDATE University SET roles_quick_setup_dismissed = TRUE WHERE uni_id = $1',
      [uni_id]
    );
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.setup_dismiss.failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to dismiss setup' });
  }
});

/**
 * POST /api/committee/:uni_id/roles/bulk-create
 * Create multiple committee roles with permissions in one request.
 * President-only. Skips roles whose names already exist for this university.
 */
router.post('/roles/bulk-create', requirePresident(), validate(BulkRolesBody), async (req, res) => {
  const { uni_id } = req.params;
  const { roles } = req.body;
  try {
    const created = [];
    for (const role of roles) {
      // Skip if a role with this name already exists
      const existing = await req.db.query(
        'SELECT role_id FROM CommitteeRole WHERE uni_id = $1 AND LOWER(role_name) = LOWER($2)',
        [uni_id, role.role_name]
      );
      if (existing.rows.length > 0) continue;

      const result = await req.db.query(
        `INSERT INTO CommitteeRole (role_name, role_description, role_order, uni_id, is_president)
         VALUES ($1, $2, $3, $4, FALSE) RETURNING role_id`,
        [role.role_name, role.role_description || null, role.role_order ?? 999, uni_id]
      );
      const roleId = result.rows[0].role_id;

      if (role.permissions?.length) {
        for (const perm of role.permissions) {
          await req.db.query(
            `INSERT INTO rolepermission (role_id, permission_type) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [roleId, perm]
          );
        }
      }
      created.push({ role_id: roleId, role_name: role.role_name });
    }

    await req.db.query(
      'UPDATE University SET roles_quick_setup_dismissed = TRUE WHERE uni_id = $1',
      [uni_id]
    );

    logger.info('committee.roles.bulk_created', ctx(req, { event: 'committee.roles.bulk_created', uniId: uni_id, count: created.length }));
    res.json({ created });
  } catch (error) {
    logger.error('committee.roles.bulk_create_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to create roles' });
  }
});

/**
 * GET /api/committee/:uni_id/audit-log
 */
router.get('/audit-log', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { limit = 100, offset = 0 } = req.query;
  try {
    const hasAdminPerm = await req.db.query(`SELECT EXISTS (SELECT 1 FROM usercommitteerole ucr JOIN committeerole cr ON ucr.role_id = cr.role_id JOIN rolepermission rp ON cr.role_id = rp.role_id WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE AND rp.permission_type = 'admin') as has_admin`, [req.session.userId, uni_id]);
    const isPres = await req.db.query(`SELECT EXISTS (SELECT 1 FROM usercommitteerole ucr JOIN committeerole cr ON ucr.role_id = cr.role_id WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND cr.is_president = TRUE AND ucr.is_active = TRUE) as is_pres`, [req.session.userId, uni_id]);
    if (!hasAdminPerm.rows[0].has_admin && !isPres.rows[0].is_pres) return res.status(403).json({ error: 'No permission' });

    const result = await req.db.query(`SELECT cal.*, u.username, u.display_name, target_user.username as target_username FROM committeeauditlog cal JOIN "User" u ON cal.user_id = u.user_id LEFT JOIN "User" target_user ON cal.target_type = 'user' AND cal.target_id = target_user.user_id WHERE cal.uni_id = $1 ORDER BY cal.created_at DESC LIMIT $2 OFFSET $3`, [uni_id, parseInt(limit), parseInt(offset)]);
    const countRes = await req.db.query('SELECT COUNT(*) as total FROM committeeauditlog WHERE uni_id = $1', [uni_id]);
    res.json({ logs: result.rows, total: parseInt(countRes.rows[0].total) });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch audit log' });
  }
});

export default router;
