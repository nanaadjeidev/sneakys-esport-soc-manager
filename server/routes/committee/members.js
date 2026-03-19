/**
 * Committee Members Routes
 *
 * Member management: list, assign role, remove role, handover, all-members, my-permissions, my-roles
 * Mounted via server/routes/committee.js
 */

import express from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { requirePermission, requirePresident, hasPermission, getUserPermissions } from '../../middleware/permissions.js';
import logger from '../../utils/logger.js';
import { ctx } from '../../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES } from '../../utils/auditLog.js';
import { buildCommitteeRoleEmail, sendEmailIfPreferred } from '../../utils/email.js';
import { sendPushToUser } from '../../utils/push.js';
import { sendDiscordDMToUser } from '../../utils/discordDm.js';

const router = express.Router({ mergeParams: true });

// --- Schemas ---
const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });
const UniTeamUserParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  team_id: z.coerce.number().int().positive(),
  user_id: z.coerce.number().int().positive(),
});

const AssignRoleBody = z.object({
  user_id: z.coerce.number().int().positive(),
  role_id: z.coerce.number().int().positive(),
});

const HandoverBody = z.object({
  target_user_id: z.coerce.number().int().positive(),
  confirm_username: z.string().min(1),
});

/**
 * GET /api/committee/:uni_id/all-members
 * All university members (not just committee) — for team roster management.
 */
router.get('/all-members', validate(UniIdParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  const { uni_id } = req.params;

  const isMember = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
     ) AS is_member`,
    [req.session.userId, uni_id]
  );
  if (!isMember.rows[0].is_member) return res.status(403).json({ error: 'Not a committee member' });

  try {
    const result = await req.db.query(
      `SELECT user_id, username, display_name, avatar_url
       FROM "User"
       WHERE (uni_id = $1 OR secondary_uni_id = $1)
         AND is_deleted = FALSE
       ORDER BY display_name ASC`,
      [uni_id]
    );
    res.json({ users: result.rows });
  } catch (error) {
    logger.error('committee.members.fetch_all_failed', ctx(req, { event: 'committee.members.fetch_all_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch members' });
  }
});

/**
 * GET /api/committee/:uni_id/members
 * Get all committee members for a university
 */
router.get('/members', validate(UniIdParams, 'params'), async (req, res) => {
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
        (cr.is_president = TRUE) as is_president
      FROM usercommitteerole ucr
      JOIN "User" u ON ucr.user_id = u.user_id AND u.is_deleted = FALSE
      JOIN committeerole cr ON ucr.role_id = cr.role_id
      WHERE cr.uni_id = $1 AND ucr.is_active = TRUE
      ORDER BY cr.role_order, ucr.assigned_at`,
      [uni_id]
    );

    res.json({ members: result.rows });
  } catch (error) {
    logger.error('committee.members.fetch_failed', ctx(req, { event: 'committee.members.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch committee members' });
  }
});

/**
 * POST /api/committee/:uni_id/members
 * Assign a user to a committee role (President only)
 */
router.post('/members', requirePresident(), validate(UniIdParams, 'params'), validate(AssignRoleBody), async (req, res) => {
  const { uni_id } = req.params;
  const { user_id, role_id } = req.body;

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
      return res.status(409).json({ error: 'User already has this role' });
    }

    // Check if assigning president role
    if (roleName === 'president') {
      // Check if there's already a president
      const existingPresident = await req.db.query(
        `SELECT u.user_id, u.display_name, u.username
         FROM usercommitteerole ucr
         JOIN "User" u ON ucr.user_id = u.user_id
         JOIN committeerole cr ON ucr.role_id = cr.role_id
         WHERE cr.uni_id = $1 AND cr.is_president = TRUE AND ucr.is_active = TRUE AND ucr.user_id != $2`,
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

    // Fire-and-forget Discord role sync
    req.app.locals.discordBot?.getFeature?.('memberSync')
      ?.syncCommitteeRoleToDiscord(parseInt(uni_id), parseInt(user_id), parseInt(role_id), 'add');

    // Fire-and-forget email + in-app + push notification to the newly assigned committee member
    (() => {
      (async () => {
        try {
          const uniResult = await req.db.query('SELECT uni_name FROM University WHERE uni_id = $1', [uni_id]);
          const uniName = uniResult.rows[0]?.uni_name || 'your university';
          const recipientResult = await req.db.query('SELECT display_name, username FROM "User" WHERE user_id = $1', [user_id]);
          const recipientName = recipientResult.rows[0]?.display_name || recipientResult.rows[0]?.username || 'there';
          sendEmailIfPreferred(req.db, parseInt(user_id), 'committee_position', () =>
            buildCommitteeRoleEmail({ recipientName, roleName, uniName })
          );
          await req.db.query(
            `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
             VALUES ($1, $2, 'committee_position', $3, $4, $5)`,
            [parseInt(user_id), parseInt(uni_id),
             `You've been added to the committee`,
             `You have been assigned the role of ${roleName} at ${uniName}.`,
             '/dashboard']
          );
          sendPushToUser(req.db, parseInt(user_id), {
            title: `Committee role assigned`,
            body: `You are now ${roleName} at ${uniName}.`,
            url: '/dashboard',
          }, 'committee_position');
          sendDiscordDMToUser(req.db, req.app.locals.discordBot?.client, parseInt(user_id), {
            title: `Committee role assigned`,
            body: `You are now **${roleName}** at ${uniName}.`,
            url: `${process.env.PLATFORM_URL || ''}/dashboard`,
          }, 'committee_position');
        } catch (_) { /* ignore */ }
      })();
    })();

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

    logger.info('committee.role.assigned', ctx(req, { event: 'committee.role.assigned', uniId: uni_id, targetUserId: user_id, roleId: role_id, roleName }));
    res.status(201).json({
      success: true,
      message: `User assigned to ${roleName} role`
    });
  } catch (error) {
    logger.error('committee.role.assign_failed', ctx(req, { event: 'committee.role.assign_failed', uniId: uni_id, targetUserId: user_id, roleId: role_id, error: error.message }));
    res.status(500).json({ error: 'Failed to assign committee role' });
  }
});

/**
 * DELETE /api/committee/:uni_id/members/:user_id/:role_id
 * Remove a user from a committee role (President only)
 */
router.delete('/members/:user_id/:role_id', requirePresident(), validate(UniTeamUserParams, 'params'), async (req, res) => {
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
    if (parseInt(user_id) === req.session.userId && roleCheck.rows[0].is_president === true) {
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

    // Fire-and-forget Discord role removal sync
    req.app.locals.discordBot?.getFeature?.('memberSync')
      ?.syncCommitteeRoleToDiscord(parseInt(uni_id), parseInt(user_id), parseInt(role_id), 'remove');

    // Fire-and-forget in-app + push notification for role removal
    (() => {
      (async () => {
        try {
          const removedRoleName = roleCheck.rows[0].role_name;
          const uniResult = await req.db.query('SELECT uni_name FROM University WHERE uni_id = $1', [uni_id]);
          const uniName = uniResult.rows[0]?.uni_name || 'your university';
          await req.db.query(
            `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
             VALUES ($1, $2, 'committee_position', $3, $4, $5)`,
            [parseInt(user_id), parseInt(uni_id),
             `Committee role updated`,
             `Your ${removedRoleName} role at ${uniName} has been removed.`,
             '/dashboard']
          );
          sendPushToUser(req.db, parseInt(user_id), {
            title: `Committee role updated`,
            body: `Your ${removedRoleName} role at ${uniName} has been removed.`,
            url: '/dashboard',
          }, 'committee_position');
        } catch (_) { /* ignore */ }
      })();
    })();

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

    logger.info('committee.role.removed', ctx(req, { event: 'committee.role.removed', uniId: uni_id, targetUserId: user_id, roleId: role_id }));
    res.json({
      success: true,
      message: 'User removed from committee role'
    });
  } catch (error) {
    logger.error('committee.role.remove_failed', ctx(req, { event: 'committee.role.remove_failed', uniId: uni_id, targetUserId: user_id, roleId: role_id, error: error.message }));
    res.status(500).json({ error: 'Failed to remove committee role' });
  }
});

/**
 * POST /api/committee/:uni_id/handover
 * Transfer presidency to another committee member (President only)
 */
router.post('/handover', requirePresident(), validate(UniIdParams, 'params'), validate(HandoverBody), async (req, res) => {
  const { uni_id } = req.params;
  const { target_user_id, confirm_username } = req.body;
  const currentUserId = req.session.userId;

  if (parseInt(target_user_id) === currentUserId) {
    return res.status(400).json({ error: 'Cannot hand over presidency to yourself' });
  }

  try {
    // Validate target is an active committee member of this uni
    const targetCheck = await req.db.query(
      `SELECT DISTINCT u.user_id, u.username, u.display_name
       FROM "User" u
       JOIN usercommitteerole ucr ON u.user_id = ucr.user_id
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE u.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
      [target_user_id, uni_id]
    );

    if (targetCheck.rows.length === 0) {
      return res.status(400).json({ error: 'Target user is not an active committee member' });
    }

    const targetUser = targetCheck.rows[0];

    // Validate confirm_username matches (case-insensitive)
    if (confirm_username.toLowerCase() !== targetUser.username.toLowerCase()) {
      return res.status(400).json({ error: 'Username confirmation does not match' });
    }

    // Get president role_id
    const presidentRole = await req.db.query(
      `SELECT role_id FROM committeerole WHERE uni_id = $1 AND is_president = TRUE`,
      [uni_id]
    );

    if (presidentRole.rows.length === 0) {
      return res.status(500).json({ error: 'President role not found' });
    }

    const presidentRoleId = presidentRole.rows[0].role_id;

    // Perform handover in a transaction
    const client = await req.db.connect();
    try {
      await client.query('BEGIN');

      // End current president's president role
      await client.query(
        `UPDATE usercommitteerole SET is_active = FALSE, ended_at = CURRENT_TIMESTAMP
         WHERE user_id = $1 AND role_id = $2 AND is_active = TRUE`,
        [currentUserId, presidentRoleId]
      );

      // Assign president role to target
      await client.query(
        `INSERT INTO usercommitteerole (user_id, role_id, assigned_at, is_active)
         VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE)`,
        [target_user_id, presidentRoleId]
      );

      await client.query('COMMIT');
    } catch (txError) {
      await client.query('ROLLBACK');
      throw txError;
    } finally {
      client.release();
    }

    // Fire-and-forget Discord role sync for both users
    const memberSync = req.app.locals.discordBot?.getFeature?.('memberSync');
    memberSync?.syncCommitteeRoleToDiscord(parseInt(uni_id), currentUserId, presidentRoleId, 'remove');
    memberSync?.syncCommitteeRoleToDiscord(parseInt(uni_id), parseInt(target_user_id), presidentRoleId, 'add');

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      currentUserId,
      ACTION_TYPES.PRESIDENT_HANDOVER,
      TARGET_TYPES.USER,
      parseInt(target_user_id),
      {
        from_user_id: currentUserId,
        to_user_id: parseInt(target_user_id),
        to_username: targetUser.username,
        to_display_name: targetUser.display_name,
      }
    );

    logger.info('committee.president.handover', ctx(req, { event: 'committee.president.handover', uniId: uni_id, fromUserId: currentUserId, toUserId: parseInt(target_user_id) }));
    res.json({
      success: true,
      message: `Presidency handed over to ${targetUser.display_name}`,
    });
  } catch (error) {
    logger.error('committee.president.handover_failed', ctx(req, { event: 'committee.president.handover_failed', uniId: uni_id, toUserId: target_user_id, error: error.message }));
    res.status(500).json({ error: 'Failed to complete handover' });
  }
});

/**
 * GET /api/committee/:uni_id/my-permissions
 * Get current user's permissions in this university
 */
router.get('/my-permissions', async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id } = req.params;

  try {
    const permissions = await getUserPermissions(req.db, req.session.userId, parseInt(uni_id));

    res.json({ permissions });
  } catch (error) {
    logger.error('committee.permissions.fetch_failed', ctx(req, { event: 'committee.permissions.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch permissions' });
  }
});

/**
 * GET /api/committee/:uni_id/my-roles
 * Get current user's roles in this university
 * If user is president, also return all roles in the university (for "view as" feature)
 */
router.get('/my-roles', async (req, res) => {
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
          AND cr.is_president = TRUE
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
    logger.error('committee.roles.fetch_my_failed', ctx(req, { event: 'committee.roles.fetch_my_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

export default router;
