/**
 * Committee Members Routes
 *
 * Member management: list, assign role, remove role, handover, all-members, my-permissions, my-roles
 * Year management: list years, create year, rename year, year-handover (bulk transition)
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

const PendingInviteBody = z.object({
  discord_username: z.string().min(1).max(100),
  role_id: z.coerce.number().int().positive(),
});

const PendingInviteParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  invite_id: z.coerce.number().int().positive(),
});

const HandoverBody = z.object({
  target_user_id: z.coerce.number().int().positive(),
  confirm_username: z.string().min(1),
});

const YearIdParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  year_id: z.coerce.number().int().positive(),
});

const UserRoleParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  user_id: z.coerce.number().int().positive(),
  role_id: z.coerce.number().int().positive(),
});

const CreateYearBody = z.object({
  year_label: z.string().min(1).max(20),
  set_current: z.boolean().optional().default(false),
});

const RenameYearBody = z.object({
  year_label: z.string().min(1).max(20),
});

const YearHandoverBody = z.object({
  new_year_label: z.string().min(1).max(20),
  confirm: z.literal(true),
});

const UpdateDescriptionBody = z.object({
  custom_description: z.string().max(50).nullable(),
});

/**
 * GET /api/committee/:uni_id/all-members
 * All university members (not just committee) - for team roster management.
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
    res.json({ members: result.rows });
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
        u.verified,
        u.university_email,
        cr.role_id,
        cr.role_name,
        cr.role_description,
        cr.role_order,
        ucr.assigned_at,
        ucr.custom_description,
        EXTRACT(DAY FROM (CURRENT_TIMESTAMP - ucr.assigned_at))::INTEGER as days_in_role,
        -- Check if this is the president
        (cr.is_president = TRUE) as is_president
      FROM usercommitteerole ucr
      JOIN "User" u ON ucr.user_id = u.user_id AND u.is_deleted = FALSE
      JOIN committeerole cr ON ucr.role_id = cr.role_id
      WHERE cr.uni_id = $1 AND ucr.is_active = TRUE
      ORDER BY cr.is_president DESC, cr.role_order, ucr.assigned_at`,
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

    // Resolve current committee year (if any) to tag the assignment
    const yearResult = await req.db.query(
      `SELECT year_id FROM committee_year WHERE uni_id = $1 AND is_current = TRUE`,
      [uni_id]
    );
    const currentYearId = yearResult.rows[0]?.year_id ?? null;

    // Assign the role
    await req.db.query(
      `INSERT INTO usercommitteerole (user_id, role_id, assigned_at, is_active, year_id)
       VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE, $3)`,
      [user_id, role_id, currentYearId]
    );

    // Fire-and-forget Discord role sync (uni server + support server)
    req.app.locals.discordBot?.getFeature?.('memberSync')
      ?.syncCommitteeRoleToDiscord(parseInt(uni_id), parseInt(user_id), parseInt(role_id), 'add');
    req.app.locals.discordBot?.getFeature?.('supportServerSync')
      ?.syncUserByPlatformId(parseInt(user_id));

    // Fire-and-forget email + in-app + push notification to the newly assigned committee member
    (() => {
      (async () => {
        try {
          const [uniResult, recipientResult, assignerResult] = await Promise.all([
            req.db.query('SELECT uni_name FROM University WHERE uni_id = $1', [uni_id]),
            req.db.query('SELECT display_name, username FROM "User" WHERE user_id = $1', [user_id]),
            req.db.query('SELECT display_name, username FROM "User" WHERE user_id = $1', [req.session.userId]),
          ]);
          const uniName = uniResult.rows[0]?.uni_name || 'your university';
          const recipientName = recipientResult.rows[0]?.display_name || recipientResult.rows[0]?.username || 'there';
          const assignedByName = assignerResult.rows[0]?.display_name || assignerResult.rows[0]?.username || null;
          sendEmailIfPreferred(req.db, parseInt(user_id), 'committee_position', () =>
            buildCommitteeRoleEmail({ recipientName, roleName, uniName, assignedByName })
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
 * GET /api/committee/:uni_id/members/pending
 * List all pending committee invites for this university (President only)
 */
router.get('/members/pending', requirePresident(), validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;
  try {
    const result = await req.db.query(
      `SELECT pcm.id, pcm.discord_username, pcm.created_at,
              cr.role_id, cr.role_name,
              u.display_name AS invited_by_name
       FROM pending_committee_member pcm
       JOIN committeerole cr ON cr.role_id = pcm.role_id
       LEFT JOIN "User" u ON u.user_id = pcm.invited_by
       WHERE pcm.uni_id = $1
       ORDER BY pcm.created_at DESC`,
      [uni_id]
    );
    res.json({ invites: result.rows });
  } catch (error) {
    logger.error('committee.pending.fetch_failed', ctx(req, { event: 'committee.pending.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch pending invites' });
  }
});

/**
 * POST /api/committee/:uni_id/members/pending
 * Pre-invite a committee member by Discord username (President only).
 * If the bot is in the university's Discord server, the user is DM'd immediately.
 * When they log in via Discord OAuth, the role is auto-assigned.
 */
router.post('/members/pending', requirePresident(), validate(UniIdParams, 'params'), validate(PendingInviteBody), async (req, res) => {
  const { uni_id } = req.params;
  const { discord_username, role_id } = req.body;

  try {
    // Verify role belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_name FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );
    if (roleCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found for this university' });
    }
    const roleName = roleCheck.rows[0].role_name;

    // Check if user already has an account and is already a member
    const existingUser = await req.db.query(
      `SELECT u.user_id FROM "User" u
       JOIN usercommitteerole ucr ON ucr.user_id = u.user_id
       JOIN committeerole cr ON cr.role_id = ucr.role_id
       WHERE LOWER(u.username) = LOWER($1) AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
      [discord_username, uni_id]
    );
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: 'This user is already a committee member' });
    }

    // Insert pending invite (upsert — if already pending for this uni, update the role)
    const result = await req.db.query(
      `INSERT INTO pending_committee_member (uni_id, role_id, discord_username, invited_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (uni_id, discord_username) DO UPDATE SET role_id = EXCLUDED.role_id, invited_by = EXCLUDED.invited_by, created_at = NOW()
       RETURNING id`,
      [uni_id, role_id, discord_username, req.session.userId]
    );

    // Fire-and-forget: DM the user via bot if they're in the university's Discord server
    (() => {
      (async () => {
        try {
          const botClient = req.app.locals.discordBot?.client;
          if (!botClient) return;
          const uniRes = await req.db.query(
            'SELECT discord_guild_id, uni_name FROM university WHERE uni_id = $1',
            [uni_id]
          );
          const { discord_guild_id: guildId, uni_name: uniName } = uniRes.rows[0] ?? {};
          if (!guildId) return;
          const guild = await botClient.guilds.fetch(guildId).catch(() => null);
          if (!guild) return;
          const members = await guild.members.search({ query: discord_username, limit: 10 }).catch(() => null);
          if (!members) return;
          const match = members.find(m => m.user.username.toLowerCase() === discord_username.toLowerCase());
          if (!match) return;
          const platformUrl = process.env.PLATFORM_URL || 'https://www.esportsunihub.com';
          await match.send(
            `**You were added as ${roleName} on the Esports Uni Hub!**\n` +
            `${uniName} has pre-assigned you as **${roleName}**. Sign in to access your committee portal:\n` +
            `${platformUrl}/auth/discord`
          ).catch(() => null);
        } catch { /* ignore */ }
      })();
    })();

    logger.info('committee.pending.invited', ctx(req, { event: 'committee.pending.invited', uniId: uni_id, discordUsername: discord_username, roleId: role_id }));
    res.status(201).json({ success: true, id: result.rows[0].id });
  } catch (error) {
    logger.error('committee.pending.invite_failed', ctx(req, { event: 'committee.pending.invite_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create pending invite' });
  }
});

/**
 * DELETE /api/committee/:uni_id/members/pending/:invite_id
 * Cancel a pending committee invite (President only)
 */
router.delete('/members/pending/:invite_id', requirePresident(), validate(PendingInviteParams, 'params'), async (req, res) => {
  const { uni_id, invite_id } = req.params;
  try {
    const result = await req.db.query(
      'DELETE FROM pending_committee_member WHERE id = $1 AND uni_id = $2 RETURNING id',
      [invite_id, uni_id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pending invite not found' });
    }
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.pending.cancel_failed', ctx(req, { event: 'committee.pending.cancel_failed', uniId: uni_id, inviteId: invite_id, error: error.message }));
    res.status(500).json({ error: 'Failed to cancel invite' });
  }
});

/**
 * PATCH /api/committee/:uni_id/members/:user_id/verify-student
 * Manually set a committee member's student email and verify them for this university.
 * Sets uni_id to this committee's university. President only.
 */
const UniUserParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  user_id: z.coerce.number().int().positive(),
});
const VerifyStudentBody = z.object({
  university_email: z.string().email('Must be a valid email address').max(255),
});
router.patch('/members/:user_id/verify-student', requirePresident(), validate(UniUserParams, 'params'), validate(VerifyStudentBody), async (req, res) => {
  const { uni_id, user_id } = req.params;
  const { university_email } = req.body;

  try {
    // Confirm the user is actually a member of this committee
    const memberCheck = await req.db.query(
      `SELECT u.user_id FROM "User" u
       JOIN usercommitteerole ucr ON ucr.user_id = u.user_id
       JOIN committeerole cr ON cr.role_id = ucr.role_id
       WHERE u.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
      [user_id, uni_id]
    );
    if (memberCheck.rows.length === 0) {
      return res.status(404).json({ error: 'User is not a member of this committee' });
    }

    const result = await req.db.query(
      `UPDATE "User"
       SET university_email = $2, uni_id = $3, verified = TRUE, is_alumni = FALSE, needs_reverification = FALSE
       WHERE user_id = $1
       RETURNING user_id, username, display_name, university_email, uni_id, verified`,
      [user_id, university_email, uni_id]
    );

    await logCommitteeAction(req.db, {
      performedBy: req.session.userId,
      uniId: parseInt(uni_id),
      actionType: ACTION_TYPES.MEMBER_UPDATED,
      targetType: TARGET_TYPES.USER,
      targetId: parseInt(user_id),
      details: { event: 'verify_student', university_email },
    });

    logger.info('committee.member.student_verified', ctx(req, { event: 'committee.member.student_verified', uniId: uni_id, userId: user_id, university_email }));
    res.json({ user: result.rows[0] });
  } catch (error) {
    if (error.message?.includes('Email domain does not match')) {
      return res.status(400).json({ error: error.message });
    }
    logger.error('committee.member.verify_student_failed', ctx(req, { event: 'committee.member.verify_student_failed', uniId: uni_id, userId: user_id, error: error.message }));
    res.status(500).json({ error: 'Failed to verify student' });
  }
});

/**
 * DELETE /api/committee/:uni_id/members/:user_id/:role_id
 * Remove a user from a committee role (President only)
 */
const UniUserRoleParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  user_id: z.coerce.number().int().positive(),
  role_id: z.coerce.number().int().positive(),
});
router.delete('/members/:user_id/:role_id', requirePresident(), validate(UniUserRoleParams, 'params'), async (req, res) => {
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

    // Fire-and-forget Discord role removal sync (uni server + support server)
    req.app.locals.discordBot?.getFeature?.('memberSync')
      ?.syncCommitteeRoleToDiscord(parseInt(uni_id), parseInt(user_id), parseInt(role_id), 'remove');
    req.app.locals.discordBot?.getFeature?.('supportServerSync')
      ?.syncUserByPlatformId(parseInt(user_id));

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

    // Resolve current year for tagging
    const yearResult = await req.db.query(
      `SELECT year_id FROM committee_year WHERE uni_id = $1 AND is_current = TRUE`,
      [uni_id]
    );
    const currentYearId = yearResult.rows[0]?.year_id ?? null;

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

      // Assign president role to target (tag with current year)
      await client.query(
        `INSERT INTO usercommitteerole (user_id, role_id, assigned_at, is_active, year_id)
         VALUES ($1, $2, CURRENT_TIMESTAMP, TRUE, $3)`,
        [target_user_id, presidentRoleId, currentYearId]
      );

      await client.query('COMMIT');
    } catch (txError) {
      await client.query('ROLLBACK');
      throw txError;
    } finally {
      client.release();
    }

    // Fire-and-forget Discord role sync for both users (uni server + support server)
    const memberSync = req.app.locals.discordBot?.getFeature?.('memberSync');
    memberSync?.syncCommitteeRoleToDiscord(parseInt(uni_id), currentUserId, presidentRoleId, 'remove');
    memberSync?.syncCommitteeRoleToDiscord(parseInt(uni_id), parseInt(target_user_id), presidentRoleId, 'add');
    const supportSync = req.app.locals.discordBot?.getFeature?.('supportServerSync');
    supportSync?.syncUserByPlatformId(currentUserId);
    supportSync?.syncUserByPlatformId(parseInt(target_user_id));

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

// ============================================================================
// Committee Year Management
// ============================================================================

/**
 * GET /api/committee/:uni_id/years
 * List all committee years for a university (most recent first)
 */
router.get('/years', validate(UniIdParams, 'params'), async (req, res) => {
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
      `SELECT year_id, year_label, is_current, started_at, ended_at
       FROM committee_year
       WHERE uni_id = $1
       ORDER BY started_at DESC`,
      [uni_id]
    );
    res.json({ years: result.rows });
  } catch (error) {
    logger.error('committee.years.fetch_failed', ctx(req, { event: 'committee.years.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch committee years' });
  }
});

/**
 * POST /api/committee/:uni_id/years
 * Create a new committee year. If set_current=true, marks it as current (and clears any prior current).
 * President only.
 */
router.post('/years', requirePresident(), validate(UniIdParams, 'params'), validate(CreateYearBody), async (req, res) => {
  const { uni_id } = req.params;
  const { year_label, set_current } = req.body;

  const client = await req.db.connect();
  try {
    await client.query('BEGIN');

    if (set_current) {
      // Unmark previous current year
      await client.query(
        `UPDATE committee_year SET is_current = FALSE, ended_at = CURRENT_TIMESTAMP
         WHERE uni_id = $1 AND is_current = TRUE`,
        [uni_id]
      );
    }

    const result = await client.query(
      `INSERT INTO committee_year (uni_id, year_label, is_current)
       VALUES ($1, $2, $3)
       RETURNING year_id, year_label, is_current, started_at`,
      [uni_id, year_label, set_current ?? false]
    );

    await client.query('COMMIT');

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.GENERAL, TARGET_TYPES.UNIVERSITY, parseInt(uni_id),
      { action: 'create_committee_year', year_label, set_current }
    );

    logger.info('committee.year.created', ctx(req, { event: 'committee.year.created', uniId: uni_id, year_label }));
    res.status(201).json({ year: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.constraint === 'uq_committee_year_label') {
      return res.status(409).json({ error: 'A year with that label already exists' });
    }
    logger.error('committee.year.create_failed', ctx(req, { event: 'committee.year.create_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create committee year' });
  } finally {
    client.release();
  }
});

/**
 * PATCH /api/committee/:uni_id/years/:year_id
 * Rename a committee year. President only.
 */
router.patch('/years/:year_id', requirePresident(), validate(YearIdParams, 'params'), validate(RenameYearBody), async (req, res) => {
  const { uni_id, year_id } = req.params;
  const { year_label } = req.body;

  try {
    const result = await req.db.query(
      `UPDATE committee_year SET year_label = $1
       WHERE year_id = $2 AND uni_id = $3
       RETURNING year_id, year_label, is_current`,
      [year_label, year_id, uni_id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Year not found' });

    logger.info('committee.year.renamed', ctx(req, { event: 'committee.year.renamed', uniId: uni_id, year_id, year_label }));
    res.json({ year: result.rows[0] });
  } catch (error) {
    if (error.constraint === 'uq_committee_year_label') {
      return res.status(409).json({ error: 'A year with that label already exists' });
    }
    logger.error('committee.year.rename_failed', ctx(req, { event: 'committee.year.rename_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to rename year' });
  }
});

/**
 * POST /api/committee/:uni_id/years/year-handover
 * Bulk committee handover:
 *   1. Tags all currently active role assignments with the current year_id
 *   2. Ends all active role assignments (is_active = FALSE)
 *   3. Closes current year (is_current = FALSE, ended_at = now)
 *   4. Creates new year with new_year_label (is_current = TRUE)
 * President only. Requires { new_year_label, confirm: true }.
 */
router.post('/years/year-handover', requirePresident(), validate(UniIdParams, 'params'), validate(YearHandoverBody), async (req, res) => {
  const { uni_id } = req.params;
  const { new_year_label } = req.body;

  const client = await req.db.connect();
  try {
    await client.query('BEGIN');

    // Get current year (may be null)
    const currentYearResult = await client.query(
      `SELECT year_id FROM committee_year WHERE uni_id = $1 AND is_current = TRUE`,
      [uni_id]
    );
    const currentYearId = currentYearResult.rows[0]?.year_id ?? null;

    // Tag active role assignments with current year_id if they don't already have one
    if (currentYearId) {
      await client.query(
        `UPDATE usercommitteerole ucr
         SET year_id = $1
         FROM committeerole cr
         WHERE ucr.role_id = cr.role_id
           AND cr.uni_id = $2
           AND ucr.is_active = TRUE
           AND ucr.year_id IS NULL`,
        [currentYearId, uni_id]
      );
    }

    // End all currently active role assignments for this university
    const endedResult = await client.query(
      `UPDATE usercommitteerole ucr
       SET is_active = FALSE, ended_at = CURRENT_TIMESTAMP
       FROM committeerole cr
       WHERE ucr.role_id = cr.role_id
         AND cr.uni_id = $1
         AND ucr.is_active = TRUE
       RETURNING ucr.user_id, ucr.role_id`,
      [uni_id]
    );
    const endedCount = endedResult.rows.length;

    // Close current year
    if (currentYearId) {
      await client.query(
        `UPDATE committee_year SET is_current = FALSE, ended_at = CURRENT_TIMESTAMP
         WHERE year_id = $1`,
        [currentYearId]
      );
    }

    // Create new year as current
    const newYearResult = await client.query(
      `INSERT INTO committee_year (uni_id, year_label, is_current)
       VALUES ($1, $2, TRUE)
       RETURNING year_id, year_label, is_current, started_at`,
      [uni_id, new_year_label]
    );
    const newYear = newYearResult.rows[0];

    await client.query('COMMIT');

    // Fire-and-forget Discord role removal for all ended assignments (uni server + support server)
    const memberSync   = req.app.locals.discordBot?.getFeature?.('memberSync');
    const supportSync  = req.app.locals.discordBot?.getFeature?.('supportServerSync');
    const affectedUserIds = new Set();
    if (memberSync) {
      for (const row of endedResult.rows) {
        memberSync.syncCommitteeRoleToDiscord(parseInt(uni_id), row.user_id, row.role_id, 'remove');
        affectedUserIds.add(row.user_id);
      }
    }
    if (supportSync) {
      for (const userId of affectedUserIds) {
        supportSync.syncUserByPlatformId(userId);
      }
    }

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.GENERAL, TARGET_TYPES.UNIVERSITY, parseInt(uni_id),
      { action: 'year_handover', from_year_id: currentYearId, new_year_label, roles_ended: endedCount }
    );

    logger.info('committee.year.handover', ctx(req, { event: 'committee.year.handover', uniId: uni_id, newYear: new_year_label, rolesEnded: endedCount }));
    res.json({ success: true, new_year: newYear, roles_ended: endedCount });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.constraint === 'uq_committee_year_label') {
      return res.status(409).json({ error: 'A year with that label already exists' });
    }
    logger.error('committee.year.handover_failed', ctx(req, { event: 'committee.year.handover_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to perform year handover' });
  } finally {
    client.release();
  }
});

/**
 * PATCH /api/committee/:uni_id/members/:user_id/:role_id/description
 * Update the custom card description for a committee member's role assignment.
 * Only the member themselves can edit their own description.
 */
router.patch('/members/:user_id/:role_id/description', validate(UserRoleParams, 'params'), validate(UpdateDescriptionBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  const { uni_id, user_id, role_id } = req.params;
  const { custom_description } = req.body;

  // Only the member themselves can edit their own description
  if (parseInt(user_id) !== req.session.userId) {
    return res.status(403).json({ error: 'You can only edit your own description' });
  }

  // Verify caller is an active committee member of this university
  const memberCheck = await req.db.query(
    `SELECT EXISTS (
       SELECT 1 FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE
     ) AS is_member`,
    [req.session.userId, uni_id]
  );
  if (!memberCheck.rows[0].is_member) {
    return res.status(403).json({ error: 'Not a committee member' });
  }

  try {
    // Verify role belongs to this university
    const roleCheck = await req.db.query(
      'SELECT role_id FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );
    if (roleCheck.rows.length === 0) return res.status(404).json({ error: 'Role not found for this university' });

    const result = await req.db.query(
      `UPDATE usercommitteerole SET custom_description = $1
       WHERE user_id = $2 AND role_id = $3 AND is_active = TRUE
       RETURNING user_id, role_id, custom_description`,
      [custom_description, user_id, role_id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Active role assignment not found' });

    res.json({ success: true, custom_description: result.rows[0].custom_description });
  } catch (error) {
    logger.error('committee.member.description_update_failed', ctx(req, { event: 'committee.member.description_update_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update description' });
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

// ─── Members Portal ───────────────────────────────────────────────────────────
// The following routes require the manage_members permission.

const PortalMemberParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  user_id: z.coerce.number().int().positive(),
});

const ApplicationParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  application_id: z.coerce.number().int().positive(),
});

const ReviewApplicationBody = z.object({
  action: z.enum(['approved', 'rejected']),
  review_notes: z.string().max(500).optional().nullable(),
});

const PortalMembersQuery = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  search: z.string().max(100).optional(),
  filter: z.enum(['all', 'student', 'alumni']).optional().default('all'),
});

/**
 * GET /api/committee/:uni_id/portal-members
 * All university members for the Members Portal (manage_members required).
 */
router.get('/portal-members',
  validate(UniIdParams, 'params'),
  validate(PortalMembersQuery, 'query'),
  requirePermission('manage_members'),
  async (req, res) => {
    const { uni_id } = req.params;
    const { page, limit, search, filter } = req.query;
    const offset = (page - 1) * limit;

    try {
      const conditions = [`(u.uni_id = $1 OR u.secondary_uni_id = $1)`];
      const params = [uni_id];

      if (search) {
        params.push(`%${search}%`);
        conditions.push(`(u.username ILIKE $${params.length} OR u.display_name ILIKE $${params.length})`);
      }

      if (filter === 'student') {
        conditions.push('u.is_alumni = FALSE');
      } else if (filter === 'alumni') {
        conditions.push('u.is_alumni = TRUE');
      }

      const whereClause = conditions.join(' AND ');

      const countResult = await req.db.query(
        `SELECT COUNT(*) FROM "User" u WHERE ${whereClause}`,
        params
      );

      params.push(limit, offset);
      const result = await req.db.query(
        `SELECT
           u.user_id,
           u.username,
           u.display_name,
           u.avatar_url,
           u.university_email,
           u.is_alumni,
           u.needs_reverification,
           u.verified,
           u.created_at,
           u.uni_id = $1 AS is_primary
         FROM "User" u
         WHERE ${whereClause}
         ORDER BY u.display_name ASC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      );

      res.json({
        members: result.rows,
        total: parseInt(countResult.rows[0].count),
        page,
        limit,
      });
    } catch (error) {
      logger.error('committee.portal_members.fetch_failed', ctx(req, { event: 'committee.portal_members.fetch_failed', uniId: uni_id, error: error.message }));
      res.status(500).json({ error: 'Failed to fetch members' });
    }
  }
);

/**
 * DELETE /api/committee/:uni_id/portal-members/:user_id
 * Remove a user from this university (clears their uni_id or secondary_uni_id).
 */
router.delete('/portal-members/:user_id',
  validate(PortalMemberParams, 'params'),
  requirePermission('manage_members'),
  async (req, res) => {
    const { uni_id, user_id } = req.params;
    const targetId = parseInt(user_id);
    const actorId = req.session.userId;

    if (targetId === actorId) {
      return res.status(400).json({ error: 'You cannot remove yourself' });
    }

    try {
      const userResult = await req.db.query(
        'SELECT user_id, username, display_name, uni_id, secondary_uni_id FROM "User" WHERE user_id = $1',
        [targetId]
      );
      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const target = userResult.rows[0];
      const uniIdInt = parseInt(uni_id);

      if (target.uni_id !== uniIdInt && target.secondary_uni_id !== uniIdInt) {
        return res.status(400).json({ error: 'User is not a member of this university' });
      }

      if (target.uni_id === uniIdInt) {
        await req.db.query(
          `UPDATE "User" SET uni_id = NULL, university_email = NULL, verified = FALSE WHERE user_id = $1`,
          [targetId]
        );
      } else {
        await req.db.query(
          `UPDATE "User" SET secondary_uni_id = NULL WHERE user_id = $1`,
          [targetId]
        );
      }

      // Remove any active committee roles they hold at this university
      await req.db.query(
        `UPDATE usercommitteerole ucr
         SET is_active = FALSE, ended_at = NOW()
         FROM committeerole cr
         WHERE ucr.role_id = cr.role_id
           AND cr.uni_id = $1
           AND ucr.user_id = $2
           AND ucr.is_active = TRUE`,
        [uniIdInt, targetId]
      );

      await logCommitteeAction(
        req.db, uniIdInt, actorId,
        ACTION_TYPES.REMOVE_MEMBER,
        TARGET_TYPES.USER,
        targetId,
        { username: target.username, display_name: target.display_name }
      );

      logger.info('committee.portal_members.removed', ctx(req, {
        event: 'committee.portal_members.removed',
        uniId: uni_id,
        targetUserId: targetId,
        targetUsername: target.username,
      }));

      res.json({ success: true });
    } catch (error) {
      logger.error('committee.portal_members.remove_failed', ctx(req, { event: 'committee.portal_members.remove_failed', uniId: uni_id, error: error.message }));
      res.status(500).json({ error: 'Failed to remove member' });
    }
  }
);

/**
 * PATCH /api/committee/:uni_id/portal-members/:user_id/alumni
 * Mark a university member as alumni.
 */
router.patch('/portal-members/:user_id/alumni',
  validate(PortalMemberParams, 'params'),
  requirePermission('manage_members'),
  async (req, res) => {
    const { uni_id, user_id } = req.params;
    const targetId = parseInt(user_id);
    const actorId = req.session.userId;

    try {
      const userResult = await req.db.query(
        'SELECT user_id, username, display_name, uni_id, secondary_uni_id, is_alumni FROM "User" WHERE user_id = $1',
        [targetId]
      );
      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }

      const target = userResult.rows[0];
      const uniIdInt = parseInt(uni_id);

      if (target.uni_id !== uniIdInt && target.secondary_uni_id !== uniIdInt) {
        return res.status(400).json({ error: 'User is not a member of this university' });
      }

      if (target.is_alumni) {
        return res.status(400).json({ error: 'User is already marked as alumni' });
      }

      await req.db.query(
        `UPDATE "User" SET is_alumni = TRUE WHERE user_id = $1`,
        [targetId]
      );

      await logCommitteeAction(
        req.db, uniIdInt, actorId,
        'mark_as_alumni',
        TARGET_TYPES.USER,
        targetId,
        { username: target.username, display_name: target.display_name }
      );

      logger.info('committee.portal_members.marked_alumni', ctx(req, {
        event: 'committee.portal_members.marked_alumni',
        uniId: uni_id,
        targetUserId: targetId,
      }));

      res.json({ success: true });
    } catch (error) {
      logger.error('committee.portal_members.alumni_failed', ctx(req, { event: 'committee.portal_members.alumni_failed', uniId: uni_id, error: error.message }));
      res.status(500).json({ error: 'Failed to mark user as alumni' });
    }
  }
);

/**
 * GET /api/committee/:uni_id/alumni-applications
 * List alumni applications for this university (pending by default).
 */
router.get('/alumni-applications',
  validate(UniIdParams, 'params'),
  requirePermission('manage_members'),
  async (req, res) => {
    const { uni_id } = req.params;
    const status = req.query.status || 'pending';

    try {
      const result = await req.db.query(
        `SELECT
           aa.application_id,
           aa.status,
           aa.message,
           aa.applied_at,
           aa.reviewed_at,
           aa.review_notes,
           u.user_id,
           u.username,
           u.display_name,
           u.avatar_url,
           u.discord_id,
           rv.username AS reviewed_by_username,
           rv.display_name AS reviewed_by_display_name
         FROM alumni_applications aa
         JOIN "User" u ON aa.user_id = u.user_id
         LEFT JOIN "User" rv ON aa.reviewed_by = rv.user_id
         WHERE aa.uni_id = $1 AND aa.status = $2
         ORDER BY aa.applied_at DESC`,
        [uni_id, status]
      );

      res.json({ applications: result.rows });
    } catch (error) {
      logger.error('committee.alumni_applications.fetch_failed', ctx(req, { event: 'committee.alumni_applications.fetch_failed', uniId: uni_id, error: error.message }));
      res.status(500).json({ error: 'Failed to fetch alumni applications' });
    }
  }
);

/**
 * PATCH /api/committee/:uni_id/alumni-applications/:application_id
 * Approve or reject an alumni application.
 */
router.patch('/alumni-applications/:application_id',
  validate(ApplicationParams, 'params'),
  validate(ReviewApplicationBody),
  requirePermission('manage_members'),
  async (req, res) => {
    const { uni_id, application_id } = req.params;
    const { action, review_notes } = req.body;
    const actorId = req.session.userId;

    try {
      // Fetch and lock the application
      const appResult = await req.db.query(
        `SELECT aa.*, u.username, u.display_name
         FROM alumni_applications aa
         JOIN "User" u ON aa.user_id = u.user_id
         WHERE aa.application_id = $1 AND aa.uni_id = $2 AND aa.status = 'pending'`,
        [application_id, uni_id]
      );

      if (appResult.rows.length === 0) {
        return res.status(404).json({ error: 'Application not found or already reviewed' });
      }

      const app = appResult.rows[0];

      // Update application status
      await req.db.query(
        `UPDATE alumni_applications
         SET status = $1, reviewed_by = $2, reviewed_at = NOW(), review_notes = $3
         WHERE application_id = $4`,
        [action, actorId, review_notes || null, application_id]
      );

      if (action === 'approved') {
        // Set the user as alumni and assign them to this university if they have none
        const userResult = await req.db.query(
          'SELECT uni_id, secondary_uni_id FROM "User" WHERE user_id = $1',
          [app.user_id]
        );
        const targetUser = userResult.rows[0];
        const uniIdInt = parseInt(uni_id);

        if (!targetUser.uni_id) {
          // User has no university - assign as primary with alumni flag
          await req.db.query(
            `UPDATE "User" SET uni_id = $1, is_alumni = TRUE, verified = TRUE WHERE user_id = $2`,
            [uniIdInt, app.user_id]
          );
        } else if (!targetUser.secondary_uni_id) {
          await req.db.query(
            `UPDATE "User" SET secondary_uni_id = $1, is_alumni = TRUE WHERE user_id = $2`,
            [uniIdInt, app.user_id]
          );
        } else {
          // Both slots filled - just mark alumni
          await req.db.query(
            `UPDATE "User" SET is_alumni = TRUE WHERE user_id = $1`,
            [app.user_id]
          );
        }
      }

      await logCommitteeAction(
        req.db, parseInt(uni_id), actorId,
        action === 'approved' ? 'approve_alumni_application' : 'reject_alumni_application',
        TARGET_TYPES.USER,
        app.user_id,
        { username: app.username, application_id: parseInt(application_id) }
      );

      logger.info('committee.alumni_applications.reviewed', ctx(req, {
        event: 'committee.alumni_applications.reviewed',
        uniId: uni_id,
        applicationId: application_id,
        action,
      }));

      res.json({ success: true, action });
    } catch (error) {
      logger.error('committee.alumni_applications.review_failed', ctx(req, { event: 'committee.alumni_applications.review_failed', uniId: uni_id, error: error.message }));
      res.status(500).json({ error: 'Failed to review application' });
    }
  }
);

export default router;

