/**
 * Committee Management Routes
 *
 * Routes for presidents and committee members to manage their university's committee
 */

import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { requirePermission, requirePresident, hasPermission, getUserPermissions } from '../middleware/permissions.js';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';
import { logCommitteeAction, ACTION_TYPES, TARGET_TYPES, sendDiscordAuditLog, welfareAuditEmbed, trialAuditEmbed, teamAuditEmbed, taskAuditEmbed } from '../utils/auditLog.js';
import { transformSignupsToPlayers, buildGameConfig, processRoundRatings } from '../utils/trialHelpers.js';
import { calculateRatingUpdates, generateRecommendations, generateFinalTeams } from '../utils/trialRating.js';
import { sendEmailIfPreferred, buildWelfareAssignedEmail, buildCommitteeRoleEmail, buildEventBlastEmail, buildEventReminderEmail } from '../utils/email.js';
import { sendPushToUser } from '../utils/push.js';
import { sendDiscordDMToUser } from '../utils/discordDm.js';
import { sanitizeText } from '../utils/sanitize.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// --- Schemas ---

const UniIdParams = z.object({ uni_id: z.coerce.number().int().positive() });
const UniAndIdParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  id: z.coerce.number().int().positive(),
});
const UniTeamUserParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  team_id: z.coerce.number().int().positive(),
  user_id: z.coerce.number().int().positive(),
});
const UniTeamParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  team_id: z.coerce.number().int().positive(),
});
const UniTrialParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  trial_session_id: z.coerce.number().int().positive(),
});
const UniGameParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  game_id: z.coerce.number().int().positive(),
});
const UniTaskParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  task_id: z.coerce.number().int().positive(),
});
const UniTicketParams = z.object({
  uni_id: z.coerce.number().int().positive(),
  ticket_id: z.coerce.number().int().positive(),
});

const AssignRoleBody = z.object({
  user_id: z.coerce.number().int().positive(),
  role_id: z.coerce.number().int().positive(),
});

const HandoverBody = z.object({
  target_user_id: z.coerce.number().int().positive(),
  confirm_username: z.string().min(1),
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
  })),
});

const PermissionBody = z.object({
  permission_type: z.string().min(1),
  game_id: z.coerce.number().int().optional().nullable(),
});

const TeamBody = z.object({
  team_name: z.string().min(1).max(100),
  game_id: z.coerce.number().int().positive(),
  team_type: z.enum(['student', 'alumni']).optional(),
  is_casual: z.boolean().optional(),
});

const TeamUpdateBody = z.object({
  team_name: z.string().min(1).max(100),
  nse_link: z.string().url().or(z.string().length(0)).optional().nullable(),
  nuel_link: z.string().url().or(z.string().length(0)).optional().nullable(),
});

const TeamPlayerBody = z.object({
  user_id: z.coerce.number().int().positive(),
  player_role: z.string().optional().nullable(),
});

const TeamPlayerRoleBody = z.object({
  player_role: z.string().optional().nullable(),
});

const TeamCaptainBody = z.object({
  user_id: z.coerce.number().int().positive().optional().nullable(),
});

const TaskBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().optional().nullable(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assigned_to: z.coerce.number().int().positive().optional().nullable(),
  assigned_to_role: z.coerce.number().int().positive().optional().nullable(),
  due_date: z.string().optional().nullable(),
});

const TaskUpdateBody = TaskBody.partial().extend({
  status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).optional(),
});

const CommentBody = z.object({
  comment: z.string().min(1),
});

const TrialBody = z.object({
  game_id: z.coerce.number().int().positive(),
  title: z.string().min(1).max(200),
  description: z.string().optional().nullable(),
  max_signups: z.coerce.number().int().positive().optional().nullable(),
  signup_deadline: z.string().optional().nullable(),
  custom_fields: z.array(z.any()).optional(),
  auto_accept: z.boolean().optional(),
  custom_role_config: z.record(z.any()).optional().nullable(),
  character_role_mappings: z.record(z.any()).optional().nullable(),
  template_id: z.coerce.number().int().positive().optional().nullable(),
  create_discord_scheduled_event: z.boolean().optional(),
});

const TrialUpdateBody = TrialBody.partial();

const TrialStartBody = z.object({
  lobby_count: z.coerce.number().int().min(1).max(8).optional(),
  max_rounds: z.coerce.number().int().min(1).max(100).optional().nullable(),
  match_mode: z.string().max(50).optional().nullable(),
  rank_bias: z.coerce.number().int().min(0).max(100).optional(),
  metric_weight: z.coerce.number().int().optional().nullable(),
  discord_category_id: z.string().max(30).optional().nullable(),
  discord_staging_voice_id: z.string().max(30).optional().nullable(),
  discord_announcements_channel_id: z.string().max(30).optional().nullable(),
  lobby_mode: z.boolean().optional(),
});

const RankingsBody = z.object({
  rankings: z.array(z.object({
    signup_id: z.coerce.number().int().positive(),
    rank: z.coerce.number().int(),
  })),
});

const ObserverTokenBody = z.object({
  label: z.string().max(100).optional().nullable(),
  expires_in_hours: z.coerce.number().positive().optional().nullable(),
});

const LobbyStateBody = z.object({
  lobbies: z.array(z.any()),
  currentRound: z.coerce.number().int().positive().optional(),
  editableFinalTeams: z.array(z.any()).optional(),
  metricScores: z.record(z.any()).optional(),
  metricsConfig: z.array(z.any()).optional(),
  metricWeight: z.coerce.number().int().optional(),
  roundNotes: z.record(z.any()).optional(),
});

const WelfareTicketBody = z.object({
  subject: z.string().min(1).max(200),
  description: z.string().min(1),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  category: z.string().optional().nullable(),
  anonymous: z.boolean().optional(),
});

const WelfareUpdateBody = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
  urgency: z.enum(['low', 'medium', 'high']).optional(),
  assigned_to: z.coerce.number().int().positive().optional().nullable(),
});

const WelfareCommentBody = z.object({
  comment: z.string().min(1),
  is_internal: z.boolean().optional(),
});

const DiscordRoleBody = z.object({
  discord_role_id: z.string().min(1).max(100),
});

const TeamCategoryBody = z.object({
  name: z.string().min(1).max(100),
  game_id: z.coerce.number().int().positive().optional().nullable(),
});

const TeamCategoryUpdateBody = z.object({
  name: z.string().min(1).max(100).optional(),
  display_order: z.coerce.number().int().optional(),
});

const TeamCategoryAssignBody = z.object({
  category_id: z.coerce.number().int().positive().nullable(),
  category_rank: z.coerce.number().int().positive().nullable(),
});

const EventBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().optional().nullable(),
  event_date: z.string(),
  end_date: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  game_id: z.coerce.number().int().positive().optional().nullable(),
  event_type: z.string().optional(),
  link_url: z.string().url().or(z.string().length(0)).optional().nullable(),
  is_visible: z.boolean().optional(),
  create_discord_event: z.boolean().optional(),
  source_discord_event_id: z.string().optional().nullable(),
});

const EventUpdateBody = EventBody.partial().extend({
  discord_event_sync: z.boolean().optional(),
});

const EventBlastBody = z.object({
  message: z.string().min(1),
});

const EventRemindersBody = z.object({
  offsets: z.array(z.object({
    hours_before: z.coerce.number().positive(),
    label: z.string().optional().nullable(),
  })),
});

// ---- Image upload (for page builder) ----
const uploadsDir = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(__dirname, '../public/uploads');

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `img-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const imageUpload = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/jpeg|jpg|png|gif|webp/.test(path.extname(file.originalname).toLowerCase()) &&
        /image/.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

// ============================================================================
// COMMITTEE MEMBERS
// ============================================================================

/**
 * GET /api/committee/:uni_id/members
 * Get all committee members for a university
 */
/**
 * GET /api/committee/:uni_id/all-members
 * All university members (not just committee) — for team roster management.
 */
router.get('/:uni_id/all-members', validate(UniIdParams, 'params'), async (req, res) => {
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
       WHERE uni_id = $1 OR secondary_uni_id = $1
       ORDER BY display_name ASC`,
      [uni_id]
    );
    res.json({ users: result.rows });
  } catch (error) {
    logger.error('committee.members.fetch_all_failed', ctx(req, { event: 'committee.members.fetch_all_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch members' });
  }
});

router.get('/:uni_id/members', validate(UniIdParams, 'params'), async (req, res) => {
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
      JOIN "User" u ON ucr.user_id = u.user_id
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
router.post('/:uni_id/members', requirePresident(), validate(UniIdParams, 'params'), validate(AssignRoleBody), async (req, res) => {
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
      return res.status(400).json({ error: 'User already has this role' });
    }

    // Check if assigning president role
    if (roleName === 'president' /* handled by is_president now, but wait */) {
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
router.delete('/:uni_id/members/:user_id/:role_id', requirePresident(), validate(UniTeamUserParams, 'params'), async (req, res) => {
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
router.post('/:uni_id/handover', requirePresident(), validate(UniIdParams, 'params'), validate(HandoverBody), async (req, res) => {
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
       FROM users u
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

// ============================================================================
// ROLES MANAGEMENT
// ============================================================================

/**
 * GET /api/committee/:uni_id/roles
 * Get all roles for a university
 */
router.get('/:uni_id/roles', validate(UniIdParams, 'params'), async (req, res) => {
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

    // Get user's minimum role_order (their highest-ranked role)
    const userOrderResult = await req.db.query(
      `SELECT MIN(cr.role_order) as min_order
       FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
      [req.session.userId, uni_id]
    );
    const userMinRoleOrder = userOrderResult.rows[0]?.min_order ?? 999;

    // Get all roles with their permissions
    const result = await req.db.query(
      `SELECT
        cr.role_id,
        cr.role_name,
        cr.role_description,
        cr.role_order,
        cr.discord_role_id,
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

    res.json({ roles: result.rows, user_min_role_order: userMinRoleOrder });
  } catch (error) {
    logger.error('committee.roles.fetch_failed', ctx(req, { event: 'committee.roles.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

/**
 * POST /api/committee/:uni_id/roles
 * Create a new custom role (President only)
 */
router.post('/:uni_id/roles', requirePresident(), validate(UniIdParams, 'params'), validate(RoleBody), async (req, res) => {
  const { uni_id } = req.params;
  const { role_name, role_description, role_order } = req.body;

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

    logger.info('committee.role.created', ctx(req, { event: 'committee.role.created', uniId: uni_id, roleId: result.rows[0].role_id, roleName: role_name.trim() }));
    res.status(201).json({
      success: true,
      role: result.rows[0]
    });
  } catch (error) {
    logger.error('committee.role.create_failed', ctx(req, { event: 'committee.role.create_failed', uniId: uni_id, roleName: role_name, error: error.message }));
    res.status(500).json({ error: 'Failed to create role' });
  }
});

/**
 * PUT /api/committee/:uni_id/roles/:role_id
 * Update a role (President only)
 */
router.put('/:uni_id/roles/:role_id', requirePresident(), validate(UniAndIdParams, 'params'), validate(RoleBody.partial()), async (req, res) => {
  const { uni_id, id: role_id } = req.params;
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
    if (roleCheck.rows[0].is_president === true && role_name && role_name !== roleCheck.rows[0].role_name) {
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

    logger.info('committee.role.updated', ctx(req, { event: 'committee.role.updated', uniId: uni_id, roleId: role_id }));
    res.json({
      success: true,
      role: result.rows[0]
    });
  } catch (error) {
    logger.error('committee.role.update_failed', ctx(req, { event: 'committee.role.update_failed', uniId: uni_id, roleId: role_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update role' });
  }
});

/**
 * DELETE /api/committee/:uni_id/roles/:role_id
 * Delete a custom role (President only)
 */
router.delete('/:uni_id/roles/:role_id', requirePresident(), validate(UniAndIdParams, 'params'), async (req, res) => {
  const { uni_id, id: role_id } = req.params;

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

    logger.info('committee.role.deleted', ctx(req, { event: 'committee.role.deleted', uniId: uni_id, roleId: role_id }));
    res.json({
      success: true,
      message: 'Role deleted successfully'
    });
  } catch (error) {
    logger.error('committee.role.delete_failed', ctx(req, { event: 'committee.role.delete_failed', uniId: uni_id, roleId: role_id, error: error.message }));
    res.status(500).json({ error: 'Failed to delete role' });
  }
});

/**
 * PATCH /api/committee/:uni_id/roles/:role_id/order
 * Update role display order — only allowed for roles ranked below the requesting user
 */
router.patch('/:uni_id/roles/:role_id/order', validate(UniAndIdParams, 'params'), validate(RoleOrderBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, id: role_id } = req.params;
  const { role_order } = req.body;

  try {
    // Get user's minimum role_order for this university
    const userOrderResult = await req.db.query(
      `SELECT MIN(cr.role_order) as min_order
       FROM usercommitteerole ucr
       JOIN committeerole cr ON ucr.role_id = cr.role_id
       WHERE ucr.user_id = $1 AND cr.uni_id = $2 AND ucr.is_active = TRUE`,
      [req.session.userId, uni_id]
    );

    const userMinRoleOrder = userOrderResult.rows[0]?.min_order;
    if (userMinRoleOrder === null || userMinRoleOrder === undefined) {
      return res.status(403).json({ error: 'Not a committee member' });
    }

    // Get target role
    const roleResult = await req.db.query(
      'SELECT role_id, role_name, role_order FROM committeerole WHERE role_id = $1 AND uni_id = $2',
      [role_id, uni_id]
    );

    if (roleResult.rows.length === 0) {
      return res.status(404).json({ error: 'Role not found' });
    }

    const targetRole = roleResult.rows[0];

    // Only allow reordering roles ranked strictly below the user's own level
    if (targetRole.role_order <= userMinRoleOrder) {
      return res.status(403).json({ error: 'You can only reorder roles ranked below your own' });
    }

    await req.db.query(
      'UPDATE committeerole SET role_order = $1 WHERE role_id = $2',
      [Number(role_order), role_id]
    );

    res.json({ success: true });
  } catch (error) {
    logger.error('committee.role.update_order_failed', ctx(req, { event: 'committee.role.update_order_failed', uniId: uni_id, roleId: role_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update role order' });
  }
});

/**
 * PATCH /api/committee/:uni_id/roles/discord-mappings
 * Bulk-update discord_role_id for committee roles (President only)
 * Body: { mappings: [{ role_id, discord_role_id }] }
 */
router.patch('/:uni_id/roles/discord-mappings', requirePresident(), validate(UniIdParams, 'params'), validate(DiscordMappingsBody), async (req, res) => {
  const { uni_id } = req.params;
  const { mappings } = req.body;

  try {
    const validMappings = mappings.filter(m => m.role_id);
    if (validMappings.length > 0) {
      await req.db.query(
        `UPDATE committeerole AS cr
         SET discord_role_id = v.discord_role_id
         FROM UNNEST($1::int[], $2::text[]) AS v(role_id, discord_role_id)
         WHERE cr.role_id = v.role_id AND cr.uni_id = $3`,
        [
          validMappings.map(m => m.role_id),
          validMappings.map(m => m.discord_role_id || null),
          uni_id,
        ]
      );
    }
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.roles.discord_mappings_failed', ctx(req, { event: 'committee.roles.discord_mappings_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update mappings' });
  }
});

// ============================================================================
// PERMISSIONS MANAGEMENT
// ============================================================================

/**
 * POST /api/committee/:uni_id/roles/:role_id/permissions
 * Add a permission to a role (President only)
 */
router.post('/:uni_id/roles/:role_id/permissions', requirePresident(), validate(UniAndIdParams, 'params'), validate(PermissionBody), async (req, res) => {
  const { uni_id, id: role_id } = req.params;
  const { permission_type, game_id } = req.body;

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
    logger.error('committee.permission.add_failed', ctx(req, { event: 'committee.permission.add_failed', uniId: uni_id, roleId: role_id, error: error.message }));
    res.status(500).json({ error: 'Failed to add permission' });
  }
});

/**
 * DELETE /api/committee/:uni_id/roles/:role_id/permissions/:permission_id
 * Remove a permission from a role (President only)
 */
router.delete('/:uni_id/roles/:role_id/permissions/:permission_id', requirePresident(), validate(z.object({
  uni_id: z.coerce.number().int().positive(),
  role_id: z.coerce.number().int().positive(),
  permission_id: z.coerce.number().int().positive(),
}), 'params'), async (req, res) => {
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
    logger.error('committee.permission.remove_failed', ctx(req, { event: 'committee.permission.remove_failed', uniId: uni_id, roleId: role_id, error: error.message }));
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
    logger.error('committee.permissions.fetch_failed', ctx(req, { event: 'committee.permissions.fetch_failed', uniId: uni_id, error: error.message }));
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
            AND cr.is_president = TRUE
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

    // Check if has admin permission
    hasAdminPerm = permissionsResult.rows.some(row => row.permission_type === 'admin');

    const gameIds = permissionsResult.rows
      .filter(r => r.permission_type === 'manage_teams')
      .map(r => r.game_id);
    const hasAllGamesPermission = gameIds.includes(null); // NULL game_id means all games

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
        t.category_id,
        tc.name as category_name,
        t.category_rank,
        -- Count players
        (SELECT COUNT(*) FROM teamuser WHERE team_id = t.team_id AND is_active = TRUE) as player_count
      FROM team t
      JOIN game g ON t.game_id = g.game_id
      LEFT JOIN "User" captain ON t.captain_id = captain.user_id
      LEFT JOIN team_category tc ON tc.category_id = t.category_id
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

    const specificGameIds = gameIds.filter(id => id !== null);
    res.json({
      teams: result.rows,
      canManageAll: hasAdminPerm || hasAllGamesPermission,
      managed_game_ids: (hasAdminPerm || hasAllGamesPermission) ? null : specificGameIds,
    });
  } catch (error) {
    logger.error('committee.teams.fetch_failed', ctx(req, { event: 'committee.teams.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch teams' });
  }
});

/**
 * POST /api/committee/:uni_id/teams
 * Create a new team (requires manage_teams permission for the specified game)
 */
router.post('/:uni_id/teams', validate(UniIdParams, 'params'), validate(TeamBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id } = req.params;
  const { team_name, game_id, team_type = 'student', is_casual = false } = req.body;

  try {
    // Verify game exists
    const gameCheck = await req.db.query('SELECT game_id FROM game WHERE game_id = $1', [game_id]);
    if (gameCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found' });
    }

    // Check manage_teams permission for this game
    const hasPerm = await hasPermission(
      req.db, req.session.userId, parseInt(uni_id), 'manage_teams', parseInt(game_id)
    );
    if (!hasPerm) {
      return res.status(403).json({ error: 'You do not have permission to manage teams for this game' });
    }

    const result = await req.db.query(
      `INSERT INTO team (uni_id, team_name, game_id, team_type, is_active, is_casual)
       VALUES ($1, $2, $3, $4, TRUE, $5)
       RETURNING team_id, team_name, game_id, team_type, is_casual`,
      [uni_id, String(team_name).trim(), game_id, team_type, is_casual]
    );

    res.status(201).json({ team: result.rows[0] });
  } catch (error) {
    logger.error('committee.teams.create_failed', ctx(req, { event: 'committee.teams.create_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create team' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id
 * Update a team (requires manage_teams permission for that team's game)
 */
router.put('/:uni_id/teams/:team_id', validate(UniTeamParams, 'params'), validate(TeamUpdateBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, team_id } = req.params;
  const { team_name, nse_link, nuel_link } = req.body;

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

    // Update the team
    await req.db.query(
      'UPDATE team SET team_name = $1, nse_link = $2, nuel_link = $3 WHERE team_id = $4',
      [team_name.trim(), cleanNse, cleanNuel, team_id]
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
    logger.error('committee.teams.update_failed', ctx(req, { event: 'committee.teams.update_failed', uniId: uni_id, teamId: team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update team' });
  }
});

/**
 * GET /api/committee/:uni_id/teams/:team_id/players
 * Get all players in a team
 */
router.get('/:uni_id/teams/:team_id/players', validate(UniTeamParams, 'params'), async (req, res) => {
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
    logger.error('committee.teams.fetch_players_failed', ctx(req, { event: 'committee.teams.fetch_players_failed', uniId: uni_id, teamId: team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch team players' });
  }
});

/**
 * POST /api/committee/:uni_id/teams/:team_id/players
 * Add a player to a team
 */
router.post('/:uni_id/teams/:team_id/players', validate(UniTeamParams, 'params'), validate(TeamPlayerBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, team_id } = req.params;
  const { user_id, player_role } = req.body;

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

    // Discord team role sync: assign role to newly added member if configured
    try {
      const memberSync = req.app.locals.discordBot?.getFeature?.('memberSync');
      if (memberSync?.syncTeamRoles) {
        await memberSync.syncTeamRoles(parseInt(uni_id), parseInt(team_id));
      }
    } catch (syncErr) {
      console.warn('[committee] Team role sync on add:', syncErr.message);
    }

    // Discord audit log (fire-and-forget)
    if (teamInfo.rows[0]) {
      const ti = teamInfo.rows[0];
      sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id),
        teamAuditEmbed('Member Added', {
          teamName: ti.team_name,
          memberName: ti.display_name || ti.username,
          detail: player_role ? `Role: ${player_role}` : null,
        })
      );
    }

    res.status(201).json({
      success: true,
      message: 'Player added to team'
    });
  } catch (error) {
    logger.error('committee.teams.add_player_failed', ctx(req, { event: 'committee.teams.add_player_failed', uniId: uni_id, teamId: team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to add player to team' });
  }
});

/**
 * DELETE /api/committee/:uni_id/teams/:team_id/players/:user_id
 * Remove a player from a team
 */
router.delete('/:uni_id/teams/:team_id/players/:user_id', validate(UniTeamUserParams, 'params'), async (req, res) => {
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
    logger.error('committee.teams.remove_player_failed', ctx(req, { event: 'committee.teams.remove_player_failed', uniId: uni_id, teamId: team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to remove player from team' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/players/:user_id/role
 * Update a player's role/position on the team
 */
router.put('/:uni_id/teams/:team_id/players/:user_id/role', validate(UniTeamUserParams, 'params'), validate(TeamPlayerRoleBody), async (req, res) => {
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
    logger.error('committee.teams.update_player_role_failed', ctx(req, { event: 'committee.teams.update_player_role_failed', uniId: uni_id, teamId: team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update player role' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/captain
 * Set or update team captain
 */
router.put('/:uni_id/teams/:team_id/captain', validate(UniTeamParams, 'params'), validate(TeamCaptainBody), async (req, res) => {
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

    // Discord audit log (fire-and-forget)
    if (teamInfo.rows[0]) {
      const ti = teamInfo.rows[0];
      sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id),
        teamAuditEmbed(user_id ? 'Captain Set' : 'Captain Removed', {
          teamName: ti.team_name,
          memberName: ti.display_name || ti.username || undefined,
        })
      );
    }

    res.json({
      success: true,
      message: user_id ? 'Team captain updated' : 'Team captain removed'
    });
  } catch (error) {
    logger.error('committee.teams.update_captain_failed', ctx(req, { event: 'committee.teams.update_captain_failed', uniId: uni_id, teamId: team_id, error: error.message }));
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
    logger.error('committee.tasks.fetch_failed', ctx(req, { event: 'committee.tasks.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

/**
 * POST /api/committee/:uni_id/tasks
 * Create a new task (requires manage_tasks permission)
 */
router.post('/:uni_id/tasks', requirePermission('manage_tasks'), validate(UniIdParams, 'params'), validate(TaskBody), async (req, res) => {
  const { uni_id } = req.params;
  const { title, description, priority, assigned_to, assigned_to_role, due_date } = req.body;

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

    // Discord audit log (fire-and-forget)
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id),
      taskAuditEmbed('Task Created', { taskTitle: title.trim(), priority: priority || 'medium', assignee: assignedRoleName || null })
    );

    // Notify assigned user if task is assigned to a specific user
    if (assigned_to) {
      (async () => {
        try {
          await req.db.query(
            `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
             VALUES ($1, $2, 'task_assigned', $3, $4, $5)`,
            [parseInt(assigned_to), parseInt(uni_id),
             `New task assigned to you`,
             `"${title.trim()}" has been assigned to you.`,
             '/dashboard']
          );
          sendPushToUser(req.db, parseInt(assigned_to), {
            title: `Task assigned: ${title.trim()}`,
            body: `A new task has been assigned to you.`,
            url: '/dashboard',
          }, 'task_assigned');
          sendDiscordDMToUser(req.db, req.app.locals.discordBot?.client, parseInt(assigned_to), {
            title: `Task assigned: ${title.trim()}`,
            body: `A new task has been assigned to you.`,
            url: `${process.env.PLATFORM_URL || ''}/dashboard`,
          }, 'task_assigned');
        } catch (_) { /* ignore */ }
      })();
    }

    res.status(201).json({
      success: true,
      task_id: taskId,
      message: 'Task created successfully'
    });
  } catch (error) {
    logger.error('committee.tasks.create_failed', ctx(req, { event: 'committee.tasks.create_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create task' });
  }
});

/**
 * PUT /api/committee/:uni_id/tasks/:task_id
 * Update a task (requires manage_tasks permission or being the assignee)
 */
router.put('/:uni_id/tasks/:task_id', validate(UniTaskParams, 'params'), validate(TaskUpdateBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, task_id } = req.params;
  const { title, description, priority, status, assigned_to, assigned_to_role, due_date } = req.body;

  try {
    // Get the task
    const taskCheck = await req.db.query(
      'SELECT assigned_to, assigned_to_role, assigned_by, status, title FROM committeetask WHERE task_id = $1 AND uni_id = $2',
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

    // Discord audit log for completion (fire-and-forget)
    if (status === 'completed' || status === 'done') {
      sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id),
        taskAuditEmbed('Task Completed', { taskTitle: task.title, priority: task.priority })
      );
    }

    // Notify new assignee if task was reassigned to a different user
    if (assigned_to !== undefined && assigned_to && assigned_to !== task.assigned_to) {
      (async () => {
        try {
          const taskTitle = title?.trim() || task.title;
          await req.db.query(
            `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
             VALUES ($1, $2, 'task_assigned', $3, $4, $5)`,
            [parseInt(assigned_to), parseInt(uni_id),
             `Task assigned to you`,
             `"${taskTitle}" has been assigned to you.`,
             '/dashboard']
          );
          sendPushToUser(req.db, parseInt(assigned_to), {
            title: `Task assigned: ${taskTitle}`,
            body: `A task has been assigned to you.`,
            url: '/dashboard',
          }, 'task_assigned');
          sendDiscordDMToUser(req.db, req.app.locals.discordBot?.client, parseInt(assigned_to), {
            title: `Task assigned: ${taskTitle}`,
            body: `A task has been assigned to you.`,
            url: `${process.env.PLATFORM_URL || ''}/dashboard`,
          }, 'task_assigned');
        } catch (_) { /* ignore */ }
      })();
    }

    res.json({
      success: true,
      message: 'Task updated successfully'
    });
  } catch (error) {
    logger.error('committee.tasks.update_failed', ctx(req, { event: 'committee.tasks.update_failed', uniId: uni_id, taskId: task_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update task' });
  }
});

/**
 * DELETE /api/committee/:uni_id/tasks/:task_id
 * Delete a task (requires manage_tasks permission)
 */
router.delete('/:uni_id/tasks/:task_id', requirePermission('manage_tasks'), validate(UniTaskParams, 'params'), async (req, res) => {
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
    logger.error('committee.tasks.delete_failed', ctx(req, { event: 'committee.tasks.delete_failed', uniId: uni_id, taskId: task_id, error: error.message }));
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
    logger.error('committee.tasks.fetch_comments_failed', ctx(req, { event: 'committee.tasks.fetch_comments_failed', uniId: uni_id, taskId: task_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch comments' });
  }
});

/**
 * POST /api/committee/:uni_id/tasks/:task_id/comments
 * Add a comment to a task
 */
router.post('/:uni_id/tasks/:task_id/comments', validate(UniTaskParams, 'params'), validate(CommentBody), async (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { uni_id, task_id } = req.params;
  const { comment } = req.body;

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
    logger.error('committee.tasks.add_comment_failed', ctx(req, { event: 'committee.tasks.add_comment_failed', uniId: uni_id, taskId: task_id, error: error.message }));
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
          AND cr.is_president = TRUE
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
    logger.error('committee.audit_log.fetch_failed', ctx(req, { event: 'committee.audit_log.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch audit log' });
  }
});

// ============================================================================
// TRIALS MANAGEMENT
// ============================================================================

/**
 * GET /:uni_id/trials
 * Get all trials for the university
 */
router.get('/:uni_id/trials', validate(UniIdParams, 'params'), async (req, res) => {
  const { uni_id } = req.params;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get user's permissions to determine which trials they can manage
    const permissions = await getUserPermissions(req.db, req.session.userId, parseInt(uni_id));

    // Check if user is committee member
    if (!permissions || permissions.length === 0) {
      return res.status(403).json({ error: 'Committee membership required' });
    }

    // Get all trials for the university
    const result = await req.db.query(
      `SELECT
        ts.trial_session_id,
        ts.game_id,
        g.game_name,
        u.url_slug,
        ts.title,
        ts.description,
        ts.status,
        ts.max_signups,
        ts.signup_deadline,
        ts.created_at,
        ts.started_at,
        ts.closed_at,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id) as signup_count,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id AND status = 'pending') as pending_count,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id AND status = 'accepted') as accepted_count,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id AND status = 'rejected') as rejected_count
      FROM TrialSession ts
      JOIN Game g ON ts.game_id = g.game_id
      JOIN University u ON ts.uni_id = u.uni_id
      WHERE ts.uni_id = $1
      ORDER BY ts.created_at DESC`,
      [uni_id]
    );

    // Check which trials the user can manage based on their manage_teams permissions
    const trialsWithPermissions = result.rows.map(trial => ({
      ...trial,
      can_manage: hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id)
    }));

    res.json({ trials: await Promise.all(trialsWithPermissions) });
  } catch (error) {
    logger.error('committee.trial.fetch_failed', ctx(req, { event: 'committee.trial.fetch_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch trials' });
  }
});

/**
 * GET /:uni_id/trials/:game_id/active
 * Get the active trial for a specific game
 */
router.get('/:uni_id/trials/:game_id/active', validate(UniGameParams, 'params'), async (req, res) => {
  const { uni_id, game_id } = req.params;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Check if user has manage_teams permission for this game
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', parseInt(game_id));

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions for this game' });
    }

    // Get active trial with university URL slug for public URL generation
    const result = await req.db.query(
      `SELECT
        ts.trial_session_id,
        ts.uni_id,
        ts.game_id,
        g.game_name,
        u.url_slug,
        ts.title,
        ts.description,
        ts.status,
        ts.max_signups,
        ts.signup_deadline,
        ts.created_at,
        ts.started_at,
        ts.custom_fields,
        ts.custom_role_config,
        (SELECT COUNT(*) FROM TrialSignup WHERE trial_session_id = ts.trial_session_id) as signup_count
      FROM TrialSession ts
      JOIN Game g ON ts.game_id = g.game_id
      JOIN University u ON ts.uni_id = u.uni_id
      WHERE ts.uni_id = $1 AND ts.game_id = $2 AND ts.status != 'closed'
      ORDER BY ts.created_at DESC
      LIMIT 1`,
      [uni_id, game_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'No active trial found for this game' });
    }

    const trial = result.rows[0];

    // Generate public URL
    trial.public_url = `/university/${trial.url_slug}/${trial.game_name.toLowerCase().replace(/\s+/g, '-')}/trials`;

    res.json({ trial });
  } catch (error) {
    logger.error('committee.trial.fetch_active_failed', ctx(req, { event: 'committee.trial.fetch_active_failed', uniId: uni_id, gameId: game_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch trial' });
  }
});

/**
 * POST /:uni_id/trials
 * Create a new trial session
 */
router.post('/:uni_id/trials', validate(UniIdParams, 'params'), validate(TrialBody), async (req, res) => {
  const { uni_id } = req.params;
  const { game_id, title, description, max_signups, signup_deadline, custom_fields, auto_accept, custom_role_config, character_role_mappings, template_id, create_discord_scheduled_event } = req.body;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  // Validation
  if (create_discord_scheduled_event && !signup_deadline) {
    return res.status(400).json({ error: 'signup_deadline is required when creating a Discord scheduled event' });
  }

  try {
    // Check if user has manage_teams permission for this game
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', parseInt(game_id));

    if (!canManage) {
      return res.status(403).json({ error: 'You do not have permission to manage trials for this game' });
    }

    // Get game info and validate team size
    const gameInfo = await req.db.query(
      'SELECT game_name, team_size FROM Game WHERE game_id = $1',
      [game_id]
    );

    if (gameInfo.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid game selected' });
    }

    const game = gameInfo.rows[0];

    // Validate total role slots don't exceed game's max team size
    if (custom_role_config && typeof custom_role_config === 'object') {
      const totalSlots = Object.values(custom_role_config).reduce(
        (sum, role) => {
          // Handle both formats: {count: n} or just n
          const count = typeof role === 'number' ? role : (role.count || 0);
          return sum + count;
        },
        0
      );

      if (totalSlots > game.team_size) {
        return res.status(400).json({
          error: `Team composition exceeds maximum team size for ${game.game_name} (max ${game.team_size} players)`
        });
      }
    }

    // Premium gate: free universities limited to 1 active trial at a time across all games
    const uniPremiumRes = await req.db.query(
      'SELECT is_premium FROM University WHERE uni_id = $1',
      [uni_id]
    );
    const uniIsPremium = uniPremiumRes.rows[0]?.is_premium || false;

    if (!uniIsPremium) {
      const activeCount = await req.db.query(
        `SELECT COUNT(*) FROM TrialSession WHERE uni_id = $1 AND status != 'closed'`,
        [uni_id]
      );
      if (parseInt(activeCount.rows[0].count) >= 1) {
        return res.status(403).json({
          premium_required: true,
          message: 'Free universities can only run one active trial at a time. Upgrade to premium to run multiple concurrent trials.',
        });
      }
    }

    // Check if there's already an active trial for this game
    const existingTrial = await req.db.query(
      `SELECT trial_session_id FROM TrialSession
       WHERE uni_id = $1 AND game_id = $2 AND status != 'closed'`,
      [uni_id, game_id]
    );

    if (existingTrial.rows.length > 0) {
      return res.status(400).json({
        error: 'Active trial already exists',
        message: 'There is already an active trial for this game. Please close it before creating a new one.'
      });
    }

    // Create the trial
    const result = await req.db.query(
      `INSERT INTO TrialSession (
        uni_id, game_id, title, description, max_signups, signup_deadline, created_by, status, custom_fields, auto_accept, custom_role_config, template_id, character_role_mappings
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'open', $8, $9, $10, $11, $12)
      RETURNING *, (SELECT url_slug FROM University WHERE uni_id = $1) as url_slug,
                  (SELECT game_name FROM Game WHERE game_id = $2) as game_name`,
      [
        uni_id,
        game_id,
        title.trim(),
        description?.trim() || null,
        max_signups || null,
        signup_deadline || null,
        req.session.userId,
        custom_fields ? JSON.stringify(custom_fields) : '[]',
        auto_accept || false,
        custom_role_config ? JSON.stringify(custom_role_config) : null,
        template_id || null,
        character_role_mappings && Object.keys(character_role_mappings).length > 0
          ? JSON.stringify(character_role_mappings)
          : null,
      ]
    );

    const trial = result.rows[0];

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.CREATE_TRIAL,
      TARGET_TYPES.TRIAL,
      trial.trial_session_id,
      { title, game_id }
    );

    // Generate public URL
    trial.public_url = `/university/${trial.url_slug}/${trial.game_name.toLowerCase().replace(/\s+/g, '-')}/trials`;

    // Discord audit log (fire-and-forget)
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id),
      trialAuditEmbed('Trial Created', { trialName: trial.title, gameName: trial.game_name })
    );

    // Optionally publish as Discord Scheduled Event (non-fatal)
    if (create_discord_scheduled_event) {
      try {
        const uniRow = await req.db.query(
          'SELECT discord_guild_id FROM university WHERE uni_id = $1', [uni_id]
        );
        const guildId = uniRow.rows[0]?.discord_guild_id;
        if (guildId) {
          const guild = req.app.locals.discordBot?.client?.guilds?.cache?.get(guildId);
          if (guild) {
            const startTime = new Date(signup_deadline);
            if (startTime > new Date()) {
              const evt = await guild.scheduledEvents.create({
                name: title,
                scheduledStartTime: startTime,
                entityType: 3,
                entityMetadata: { location: 'TBA' },
                privacyLevel: 2,
              });
              await req.db.query(
                'UPDATE TrialSession SET discord_event_id=$1, discord_event_sync=TRUE WHERE trial_session_id=$2',
                [evt.id, trial.trial_session_id]
              );
            }
          }
        }
      } catch (discordErr) {
        console.warn('[committee/trials] Discord scheduled event create failed:', discordErr.message);
        // Non-fatal — trial creation succeeds regardless
      }
    }

    logger.info('committee.trial.session_created', ctx(req, { event: 'committee.trial.session_created', uniId: uni_id, sessionId: trial.trial_session_id, gameId: game_id }));
    res.status(201).json({
      success: true,
      trial_session_id: trial.trial_session_id,
      public_url: trial.public_url,
      message: 'Trial created successfully'
    });
  } catch (error) {
    logger.error('committee.trial.create_failed', ctx(req, { event: 'committee.trial.create_failed', uniId: uni_id, gameId: game_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create trial' });
  }
});

/**
 * PUT /:uni_id/trials/:trial_session_id
 * Edit an existing trial's settings (title, description, limits, roles, custom fields, character mappings)
 */
router.put('/:uni_id/trials/:trial_session_id', validate(UniTrialParams, 'params'), validate(TrialUpdateBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { title, description, max_signups, signup_deadline, custom_role_config, custom_fields, character_role_mappings } = req.body;

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Verify the trial belongs to this university and fetch game info
    const trialCheck = await req.db.query(
      'SELECT trial_session_id, game_id, status FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );

    if (trialCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const { game_id, status } = trialCheck.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', game_id);
    if (!canManage) {
      return res.status(403).json({ error: 'You do not have permission to manage this trial' });
    }

    // Validate role config doesn't exceed game team size
    if (custom_role_config && typeof custom_role_config === 'object') {
      const gameInfo = await req.db.query('SELECT team_size FROM Game WHERE game_id = $1', [game_id]);
      if (gameInfo.rows.length > 0) {
        const totalSlots = Object.values(custom_role_config).reduce((sum, role) => {
          const count = typeof role === 'number' ? role : (role.count || 0);
          return sum + count;
        }, 0);
        if (totalSlots > gameInfo.rows[0].team_size) {
          return res.status(400).json({ error: `Team composition exceeds maximum team size (max ${gameInfo.rows[0].team_size})` });
        }
      }
    }

    const result = await req.db.query(
      `UPDATE TrialSession
       SET title = $1,
           description = $2,
           max_signups = $3,
           signup_deadline = $4,
           custom_role_config = $5,
           custom_fields = $6,
           character_role_mappings = $7
       WHERE trial_session_id = $8 AND uni_id = $9
       RETURNING *`,
      [
        title.trim(),
        description?.trim() || null,
        max_signups || null,
        signup_deadline || null,
        custom_role_config ? JSON.stringify(custom_role_config) : null,
        custom_fields ? JSON.stringify(custom_fields) : '[]',
        character_role_mappings && Object.keys(character_role_mappings).length > 0
          ? JSON.stringify(character_role_mappings)
          : null,
        trial_session_id,
        uni_id,
      ]
    );

    logger.info('committee.trial.updated', ctx(req, {
      event: 'committee.trial.updated',
      uniId: uni_id,
      trialId: trial_session_id,
      title: title.trim(),
      status,
    }));

    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.CREATE_TRIAL, // reuse closest available type
      TARGET_TYPES.TRIAL,
      parseInt(trial_session_id),
      { action: 'updated', title: title.trim() }
    );

    res.json({ trial: result.rows[0], message: 'Trial updated successfully' });
  } catch (error) {
    logger.error('committee.trial.update_failed', ctx(req, { event: 'committee.trial.update_failed', uniId: uni_id, trialId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update trial' });
  }
});

/**
 * GET /:uni_id/trials/:trial_session_id/detail
 * Get full trial detail (for editing)
 */
router.get('/:uni_id/trials/:trial_session_id/detail', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const result = await req.db.query(
      `SELECT ts.*, g.game_name, g.team_size, g.role_config
       FROM TrialSession ts
       JOIN Game g ON g.game_id = ts.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = result.rows[0];
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) {
      return res.status(403).json({ error: 'Permission denied' });
    }

    res.json({ trial });
  } catch (error) {
    logger.error('committee.trial.detail_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to fetch trial detail' });
  }
});

/**
 * PUT /:uni_id/trials/:trial_session_id/start
 * Start trials (lock signups, begin evaluation)
 */
router.put('/:uni_id/trials/:trial_session_id/start', validate(UniTrialParams, 'params'), validate(TrialStartBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { lobby_count, max_rounds, match_mode, rank_bias, metric_weight,
          discord_category_id, discord_staging_voice_id, discord_announcements_channel_id,
          lobby_mode } = req.body;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  // Validate lobby_count if provided
  const lobbyCount = lobby_count || 3;

  // Validate max_rounds if provided
  const maxRounds = max_rounds != null ? max_rounds : null;

  // Validate match_mode if provided
  const matchMode = match_mode || null;

  // Validate rank_bias if provided (0-100, default 0)
  const rankBias = rank_bias != null ? rank_bias : 0;

  const lobbyMode = !!lobby_mode;

  try {
    // Get trial info and check permissions
    const trialResult = await req.db.query(
      'SELECT game_id, status, template_id FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Check if trial is in correct state
    if (trial.status !== 'open') {
      return res.status(400).json({ error: 'Trial is not open' });
    }

    // Build initial lobby_state pulling metrics config from template settings
    const initialLobbyState = {};
    if (trial.template_id) {
      const templateResult = await req.db.query(
        'SELECT settings FROM TrialTemplate WHERE template_id = $1',
        [trial.template_id]
      );
      if (templateResult.rows.length > 0) {
        const settings = templateResult.rows[0].settings || {};
        if (Array.isArray(settings.metrics) && settings.metrics.length > 0) {
          initialLobbyState.metricsConfig = settings.metrics;
        }
        // metric_weight from request overrides template default
        const resolvedWeight = metric_weight != null ? parseInt(metric_weight) : (settings.metric_weight != null ? parseInt(settings.metric_weight) : 0);
        if (resolvedWeight > 0) {
          initialLobbyState.metricWeight = resolvedWeight;
        }
      }
    }

    // Sanitize discord channel IDs (VARCHAR(30))
    const discCategoryId = typeof discord_category_id === 'string' ? discord_category_id.slice(0, 30) : null;
    const discStagingVoiceId = typeof discord_staging_voice_id === 'string' ? discord_staging_voice_id.slice(0, 30) : null;
    const discAnnouncementsId = typeof discord_announcements_channel_id === 'string' ? discord_announcements_channel_id.slice(0, 30) : null;

    // Update trial status with lobby count, max rounds, match mode, rank bias, discord overrides, and initial lobby state
    await req.db.query(
      `UPDATE TrialSession
       SET status = 'in_progress', started_at = CURRENT_TIMESTAMP, lobby_count = $2, started_by = $3, max_rounds = $4, match_mode = $5, rank_bias = $6,
           lobby_state = $7::jsonb,
           discord_category_id = $8, discord_staging_voice_id = $9, discord_announcements_channel_id = $10,
           lobby_mode = $11
       WHERE trial_session_id = $1`,
      [trial_session_id, lobbyCount, req.session.userId, maxRounds, matchMode, rankBias, JSON.stringify(initialLobbyState),
       discCategoryId, discStagingVoiceId, discAnnouncementsId, lobbyMode]
    );

    // Clear Discord category channels if a category was selected
    let discordCleared = false;
    let discordClearCount = 0;
    if (discCategoryId) {
      try {
        const uniResult = await req.db.query(
          'SELECT discord_guild_id FROM University WHERE uni_id = $1',
          [uni_id]
        );
        const guildId = uniResult.rows[0]?.discord_guild_id;
        const botClient = req.app.locals.discordBot?.client;
        const guild = guildId ? botClient?.guilds?.cache?.get(guildId) : null;

        if (guild) {
          // Fetch university-level protected channel IDs to avoid deleting them
          const uniChResult = await req.db.query(
            'SELECT discord_staging_voice_id, discord_announcements_channel_id FROM University WHERE uni_id = $1',
            [uni_id]
          );
          const uniProtected = uniChResult.rows[0] || {};
          // Protect: the staging voice and announcements channels (both uni-level and trial-level overrides)
          const protectedIds = new Set([
            uniProtected.discord_staging_voice_id,
            uniProtected.discord_announcements_channel_id,
            discStagingVoiceId,
            discAnnouncementsId,
          ].filter(Boolean));

          await guild.channels.fetch().catch(() => null);
          const childChannels = guild.channels.cache.filter(
            ch => ch.parentId === discCategoryId && ch.id !== discCategoryId && !protectedIds.has(ch.id)
          );
          for (const [, channel] of childChannels) {
            try {
              await channel.delete('Clearing category for new trial');
              discordClearCount++;
            } catch (delErr) {
              console.warn(`[TrialStart] Failed to delete channel ${channel.name}:`, delErr.message);
            }
          }
          discordCleared = true;
        }
      } catch (clearErr) {
        console.warn('[TrialStart] Discord category clear failed:', clearErr.message);
      }
    }

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.START_TRIAL,
      TARGET_TYPES.TRIAL,
      parseInt(trial_session_id),
      {}
    );

    res.json({
      success: true,
      message: 'Trials started - sign-ups are now locked',
      discordCategoryCleared: discordCleared,
      discordChannelsDeleted: discordClearCount,
    });

    // Fire-and-forget: notify players that the trial has started
    (async () => {
      try {
        // Fetch game name + university info in one query
        const infoRes = await req.db.query(
          `SELECT g.game_name, u.uni_name, u.discord_guild_id, u.url_slug
           FROM trialsession ts
           JOIN game g ON g.game_id = ts.game_id
           JOIN university u ON u.uni_id = ts.uni_id
           WHERE ts.trial_session_id = $1`,
          [trial_session_id]
        );
        if (!infoRes.rows.length) return;
        const { game_name, uni_name, discord_guild_id, url_slug } = infoRes.rows[0];

        // All signed-up players who weren't no-shows — include discord_id for DMs
        const signupsRes = await req.db.query(
          `SELECT DISTINCT sig.user_id, u.discord_id
           FROM trialsignup sig
           JOIN "User" u ON u.user_id = sig.user_id
           WHERE sig.session_id = $1 AND (sig.no_show IS NULL OR sig.no_show = FALSE)`,
          [trial_session_id]
        );

        const trialUrl = url_slug ? `/university/${url_slug}/trials` : '/dashboard';
        const notifTitle = `${game_name} trials are starting!`;
        const notifBody  = `${uni_name} ${game_name} trials are now underway — good luck!`;

        // In-app notification + push + Discord DM for each signed-up player
        const botClient = req.app.locals.discordBot?.client;
        const userIds = signupsRes.rows.map(r => r.user_id);
        if (userIds.length > 0) {
          await req.db.query(
            `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
             SELECT v.user_id, $2, 'trial_updates', $3, $4, $5
             FROM UNNEST($1::int[]) AS v(user_id)`,
            [userIds, parseInt(uni_id), notifTitle, notifBody, trialUrl]
          );
        }
        // sendPushToUser and sendDiscordDMToUser stay in a loop — they are NOT DB writes
        for (const { user_id } of signupsRes.rows) {
          sendPushToUser(req.db, user_id, { title: notifTitle, body: notifBody, url: trialUrl }, 'trial_updates');
          sendDiscordDMToUser(req.db, botClient, user_id, { title: notifTitle, body: notifBody, url: `${process.env.PLATFORM_URL || ''}${trialUrl}` }, 'trial_updates');
        }

        // Discord: channel announcement
        if (botClient) {
          const trialEmbed = {
            title: `${game_name} Trials Have Started!`,
            description: `The **${game_name}** trial session for **${uni_name}** is now **in progress**.\n\nSign-ups are now closed — good luck!`,
            color: 0x6366f1,
            fields: [
              { name: 'Players', value: String(signupsRes.rows.length), inline: true },
              { name: 'Lobbies', value: String(lobbyCount), inline: true },
              ...(maxRounds ? [{ name: 'Max Rounds', value: String(maxRounds), inline: true }] : []),
              ...(matchMode ? [{ name: 'Match Mode', value: matchMode, inline: true }] : []),
            ],
            timestamp: new Date().toISOString(),
            footer: { text: `${uni_name} · EsportsUniHub` },
          };

          // DM each signed-up player who has a Discord account linked
          const dmEmbed = {
            ...trialEmbed,
            description: `Your **${game_name}** trial at **${uni_name}** has started!\n\nSign-ups are now closed. Head to the server and get ready — good luck!`,
          };
          for (const { discord_id } of signupsRes.rows) {
            if (!discord_id) continue;
            try {
              const discordUser = await botClient.users.fetch(discord_id).catch(() => null);
              if (discordUser) {
                await discordUser.send({ embeds: [dmEmbed] }).catch(() => null);
              }
            } catch {
              // DM failed (user has DMs disabled etc.) — silently skip
            }
          }
        }
      } catch (notifErr) {
        logger.warn('committee.trial.start_notify_failed', {
          event: 'committee.trial.start_notify_failed',
          sessionId: trial_session_id,
          error: notifErr.message,
        });
      }
    })();
  } catch (error) {
    logger.error('committee.trial.start_failed', ctx(req, { event: 'committee.trial.start_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to start trial' });
  }
});

/**
 * GET /:uni_id/trials/:trial_session_id/pre-trial
 * Get accepted signups for pre-trial ranking (sorted by rating)
 */
router.get('/:uni_id/trials/:trial_session_id/pre-trial', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get trial info with game config
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.uni_id, ts.game_id, ts.title, ts.status,
              ts.custom_role_config, ts.template_id,
              g.game_name, g.team_size, g.role_config, g.supports_characters
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Get university discord config
    const uniDiscordResult = await req.db.query(
      `SELECT discord_guild_id, discord_default_category_id,
              discord_staging_voice_id, discord_announcements_channel_id
       FROM University WHERE uni_id = $1`,
      [uni_id]
    );
    const uniDiscord = uniDiscordResult.rows[0] || {};

    // Get accepted signups with character details and rank, sorted by pre_trial_rank or rating
    const signupsResult = await req.db.query(
      `SELECT s.signup_id, s.player_name, s.player_email, s.user_id,
              s.custom_responses, s.rating, s.status, s.pre_trial_rank,
              s.signed_up_at, s.rank_id,
              gr.rank_name, gr.rank_tier, gr.icon_url as rank_icon_url
       FROM TrialSignup s
       LEFT JOIN GameRank gr ON s.rank_id = gr.rank_id
       WHERE s.trial_session_id = $1 AND s.status = 'accepted'
       ORDER BY
         CASE WHEN s.pre_trial_rank IS NOT NULL THEN 0 ELSE 1 END,
         s.pre_trial_rank NULLS LAST,
         s.rating DESC NULLS LAST,
         s.signed_up_at ASC`,
      [trial_session_id]
    );

    // Get character data for icon display
    const charResult = await req.db.query(
      `SELECT character_id, character_name, icon_url, icon_main_url
       FROM GameCharacter WHERE game_id = $1 AND is_active = TRUE`,
      [trial.game_id]
    );
    const charMap = new Map(charResult.rows.map(row => [row.character_id, row]));

    // Transform signups
    const signups = signupsResult.rows.map((signup) => {
      const customResp = signup.custom_responses || {};

      // Get mains with character details
      let mains = [];
      if (customResp.main_characters?.character_ids) {
        mains = customResp.main_characters.character_ids
          .map(charId => {
            const char = charMap.get(parseInt(charId));
            return char ? {
              id: charId,
              name: char.character_name,
              icon: char.icon_url,
              icon_main: char.icon_main_url
            } : null;
          })
          .filter(Boolean);
      }

      // Build game rank info if available
      const gameRank = signup.rank_id ? {
        rank_id: signup.rank_id,
        rank_name: signup.rank_name,
        rank_tier: signup.rank_tier,
        icon_url: signup.rank_icon_url,
        display_name: signup.rank_tier
          ? `${signup.rank_name} ${signup.rank_tier}`
          : signup.rank_name
      } : null;

      return {
        signup_id: signup.signup_id,
        player_name: signup.player_name,
        in_game_name: customResp.in_game_name || signup.player_name,
        current_rank: customResp.current_rank || 'Unranked',
        roles: customResp.roles_positions || '',
        rating: signup.rating ? parseFloat(signup.rating) : null,
        pre_trial_rank: signup.pre_trial_rank,
        mains: mains,
        signed_up_at: signup.signed_up_at,
        gameRank: gameRank
      };
    });

    // Use custom role config if set, otherwise game default
    const roleConfig = trial.custom_role_config || trial.role_config || {};

    // Compute effective team size from role config (sum of slot counts)
    const roleEntries = Object.entries(roleConfig);
    const effectiveTeamSize = roleEntries.length > 0
      ? roleEntries.reduce((sum, [, value]) => {
          const count = typeof value === 'object' && value !== null ? (value.count || 0) : (value || 0);
          return sum + count;
        }, 0)
      : trial.team_size;

    // Fetch template settings (metrics) if template_id is set
    let templateSettings = null;
    if (trial.template_id) {
      const templateResult = await req.db.query(
        'SELECT settings FROM TrialTemplate WHERE template_id = $1',
        [trial.template_id]
      );
      if (templateResult.rows.length > 0) {
        templateSettings = templateResult.rows[0].settings || null;
      }
    }

    res.json({
      trial: {
        trial_session_id: trial.trial_session_id,
        title: trial.title,
        status: trial.status,
        game_id: trial.game_id,
        game_name: trial.game_name
      },
      roleConfig: roleConfig,
      teamSize: effectiveTeamSize || trial.team_size,
      signups: signups,
      templateSettings: templateSettings,
      discordConfig: {
        guildId: uniDiscord.discord_guild_id || null,
        defaultCategoryId: uniDiscord.discord_default_category_id || null,
        defaultStagingVoiceId: uniDiscord.discord_staging_voice_id || null,
        defaultAnnouncementsId: uniDiscord.discord_announcements_channel_id || null,
      },
    });
  } catch (error) {
    logger.error('committee.trial.fetch_pre_trial_failed', ctx(req, { event: 'committee.trial.fetch_pre_trial_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch pre-trial data' });
  }
});

/**
 * PUT /:uni_id/trials/:trial_session_id/rankings
 * Save pre-trial rankings for signups
 */
router.put('/:uni_id/trials/:trial_session_id/rankings', validate(UniTrialParams, 'params'), validate(RankingsBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { rankings } = req.body; // Array of { signup_id: number, rank: number }

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get trial to verify it exists and check permissions
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.game_id, ts.status
       FROM TrialSession ts
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Update rankings in a transaction
    await req.db.query('BEGIN');

    for (const { signup_id, rank } of rankings) {
      await req.db.query(
        `UPDATE TrialSignup
         SET pre_trial_rank = $1
         WHERE signup_id = $2 AND trial_session_id = $3`,
        [rank, signup_id, trial_session_id]
      );
    }

    await req.db.query('COMMIT');

    res.json({
      success: true,
      message: 'Rankings saved successfully'
    });
  } catch (error) {
    await req.db.query('ROLLBACK');
    logger.error('committee.trial.save_rankings_failed', ctx(req, { event: 'committee.trial.save_rankings_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to save rankings' });
  }
});

/**
 * PUT /:uni_id/trials/:trial_session_id/close
 * Close/end trials
 */
router.put('/:uni_id/trials/:trial_session_id/close', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get trial info and check permissions
    const trialResult = await req.db.query(
      'SELECT game_id, status FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Check if trial is already closed
    if (trial.status === 'closed') {
      return res.status(400).json({ error: 'Trial is already closed' });
    }

    // Update trial status
    await req.db.query(
      `UPDATE TrialSession
       SET status = 'closed', closed_at = CURRENT_TIMESTAMP
       WHERE trial_session_id = $1`,
      [trial_session_id]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.CLOSE_TRIAL,
      TARGET_TYPES.TRIAL,
      parseInt(trial_session_id),
      {}
    );

    // Discord audit log (fire-and-forget)
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, parseInt(uni_id),
      trialAuditEmbed('Trial Closed', { trialName: trial.title, gameName: trial.game_name })
    );

    logger.info('committee.trial.session_closed', ctx(req, { event: 'committee.trial.session_closed', uniId: uni_id, sessionId: parseInt(trial_session_id) }));
    res.json({
      success: true,
      message: 'Trial closed successfully'
    });
  } catch (error) {
    logger.error('committee.trial.close_failed', ctx(req, { event: 'committee.trial.close_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to close trial' });
  }
});

/**
 * GET /:uni_id/trials/:trial_session_id/export
 * Export signups + round ratings as CSV (premium only)
 */
router.get('/:uni_id/trials/:trial_session_id/export', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const uniPremEx = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
    if (!uniPremEx.rows[0]?.is_premium) {
      return res.status(403).json({ premium_required: true, error: 'Trial export requires a premium university account' });
    }

    // Fetch trial + signups
    const trialRes = await req.db.query(
      `SELECT ts.title, ts.status, g.game_name
       FROM TrialSession ts JOIN Game g ON g.game_id = ts.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );
    if (!trialRes.rows.length) return res.status(404).json({ error: 'Trial not found' });

    const signupsRes = await req.db.query(
      `SELECT s.signup_id, s.player_name, s.discord_username, s.status,
              s.rating, s.evaluator_notes, s.created_at,
              u.username
       FROM TrialSignup s
       LEFT JOIN "User" u ON u.user_id = s.user_id
       WHERE s.trial_session_id = $1
       ORDER BY s.status, s.rating DESC NULLS LAST, s.created_at ASC`,
      [trial_session_id]
    );

    // Build CSV
    const escape = (v) => {
      if (v === null || v === undefined) return '';
      const s = String(v).replace(/"/g, '""');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s}"` : s;
    };

    const header = ['signup_id', 'player_name', 'username', 'discord', 'status', 'rating', 'notes', 'signed_up_at'];
    const rows = signupsRes.rows.map(s => [
      s.signup_id, s.player_name, s.username || '', s.discord_username || '',
      s.status, s.rating ?? '', s.evaluator_notes || '',
      new Date(s.created_at).toISOString(),
    ].map(escape).join(','));

    const csv = [header.join(','), ...rows].join('\r\n');
    const filename = `trial-export-${trial_session_id}-${Date.now()}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (error) {
    logger.error('committee.trial.export_failed', ctx(req, { event: 'committee.trial.export_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to export trial' });
  }
});

/**
 * GET  /:uni_id/trials/:trial_session_id/observers  — list tokens (premium)
 * POST /:uni_id/trials/:trial_session_id/observers  — create token (premium)
 * DELETE /:uni_id/trials/:trial_session_id/observers/:token_id — revoke
 */
router.get('/:uni_id/trials/:trial_session_id/observers', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const uniPremObs = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
    if (!uniPremObs.rows[0]?.is_premium) {
      return res.status(403).json({ premium_required: true, error: 'Observer access requires a premium university account' });
    }

    const result = await req.db.query(
      `SELECT t.token_id, t.label, t.created_at, t.expires_at, t.is_revoked, u.display_name AS created_by_name
       FROM trial_observer_token t
       LEFT JOIN "User" u ON u.user_id = t.created_by
       WHERE t.session_id = $1
       ORDER BY t.created_at DESC`,
      [trial_session_id]
    );
    res.json({ tokens: result.rows });
  } catch (error) {
    logger.error('committee.trial.fetch_observers_failed', ctx(req, { event: 'committee.trial.fetch_observers_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch observer tokens' });
  }
});

router.post('/:uni_id/trials/:trial_session_id/observers', validate(UniTrialParams, 'params'), validate(ObserverTokenBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const uniPremObs2 = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
    if (!uniPremObs2.rows[0]?.is_premium) {
      return res.status(403).json({ premium_required: true, error: 'Observer access requires a premium university account' });
    }

    // Verify trial belongs to this uni
    const trialCheck = await req.db.query(
      'SELECT trial_session_id FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );
    if (!trialCheck.rows.length) return res.status(404).json({ error: 'Trial not found' });

    const { label, expires_in_hours } = req.body;
    const expiresAt = expires_in_hours
      ? new Date(Date.now() + parseFloat(expires_in_hours) * 3600_000)
      : null;

    const result = await req.db.query(
      `INSERT INTO trial_observer_token (session_id, label, created_by, expires_at)
       VALUES ($1, $2, $3, $4) RETURNING token_id, label, created_at, expires_at`,
      [trial_session_id, label ? String(label).slice(0, 100) : null, req.session.userId, expiresAt]
    );
    res.status(201).json({ token: result.rows[0] });
  } catch (error) {
    logger.error('committee.trial.create_observer_token_failed', ctx(req, { event: 'committee.trial.create_observer_token_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create observer token' });
  }
});

router.delete('/:uni_id/trials/:trial_session_id/observers/:token_id', validate(z.object({
  uni_id: z.coerce.number().int().positive(),
  trial_session_id: z.coerce.number().int().positive(),
  token_id: z.coerce.number().int().positive(),
}), 'params'), async (req, res) => {
  const { uni_id, trial_session_id, token_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    await req.db.query(
      `UPDATE trial_observer_token SET is_revoked = TRUE
       WHERE token_id = $1 AND session_id = $2`,
      [token_id, trial_session_id]
    );
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.trial.revoke_observer_token_failed', ctx(req, { event: 'committee.trial.revoke_observer_token_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to revoke observer token' });
  }
});

/**
 * GET /:uni_id/trials/session/:trial_session_id/active
 * Get active trial data for organising (player list, game config, lobby state)
 */
router.get('/:uni_id/trials/session/:trial_session_id/active', validate(UniTrialParams, 'params'), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get trial info
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.game_id, ts.status, ts.lobby_state, ts.custom_role_config,
              ts.custom_fields, ts.template_id, ts.lobby_count, ts.started_by,
              ts.max_rounds, ts.match_mode, ts.rank_bias, ts.lobby_mode,
              ts.discord_category_id, ts.discord_staging_voice_id,
              g.game_name, LOWER(g.game_name) as game, g.team_size, g.role_config, g.supports_characters,
              u.discord_guild_id AS uni_discord_guild_id,
              u.discord_default_category_id AS uni_discord_default_category_id,
              u.discord_staging_voice_id AS uni_discord_staging_voice_id,
              starter.display_name AS started_by_name
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       JOIN University u ON ts.uni_id = u.uni_id
       LEFT JOIN "User" starter ON ts.started_by = starter.user_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Check if trial is in progress
    if (trial.status !== 'in_progress') {
      return res.status(400).json({ error: 'Trial is not in progress' });
    }

    // Transform signups to Player format using shared helper
    const availablePlayers = await transformSignupsToPlayers(req.db, trial_session_id, trial);

    // Build game config using shared helper
    const gameConfig = buildGameConfig(trial);

    // Load game characters for character picker (with role mapping)
    let gameCharacters = [];
    if (trial.supports_characters) {
      const charResult = await req.db.query(
        `SELECT c.character_id, c.character_name, c.icon_url, c.icon_main_url, c.character_type,
                COALESCE(
                  array_agg(cr.role_name ORDER BY cr.is_primary DESC, cr.role_name)
                    FILTER (WHERE cr.role_name IS NOT NULL),
                  '{}'::text[]
                ) AS roles,
                MAX(CASE WHEN cr.is_primary THEN cr.role_name END) AS primary_role
         FROM GameCharacter c
         LEFT JOIN GameCharacterRole cr ON c.character_id = cr.character_id
         WHERE c.game_id = $1 AND c.is_active = TRUE
         GROUP BY c.character_id, c.character_name, c.icon_url, c.icon_main_url, c.character_type
         ORDER BY c.display_order, c.character_name`,
        [trial.game_id]
      );
      gameCharacters = charResult.rows.map(row => ({
        id: row.character_id,
        name: row.character_name,
        icon: row.icon_url || '',
        icon_main: row.icon_main_url || '',
        type: row.character_type || '',
        roles: row.roles || [],
        primaryRole: row.primary_role || null,
      }));
    }

    // Return trial data
    const lobbyState = trial.lobby_state || {};
    res.json({
      trial: {
        trial_session_id: trial.trial_session_id,
        game_id: trial.game_id,
        game: trial.game,
        game_name: trial.game_name,
        status: trial.status,
        started_by: trial.started_by,
        started_by_name: trial.started_by_name || null,
        maxRounds: trial.max_rounds || null,
        matchMode: trial.match_mode || null,
        rankBias: trial.rank_bias || 0,
        lobbyMode: trial.lobby_mode || false,
      },
      discordChannelsCreated: lobbyState.discordChannelsCreated || false,
      discordConfig: {
        guildId: trial.uni_discord_guild_id || null,
        categoryId: trial.discord_category_id || trial.uni_discord_default_category_id || null,
        stagingVoiceId: trial.discord_staging_voice_id || trial.uni_discord_staging_voice_id || null,
      },
      gameConfig: gameConfig,
      lobbyCount: trial.lobby_count || 3,
      availablePlayers: availablePlayers,
      lobbyState: lobbyState,
      ...(lobbyState.finalTeams ? { finalTeams: lobbyState.finalTeams } : {}),
      ...(gameCharacters.length > 0 ? { gameCharacters } : {}),
    });
  } catch (error) {
    logger.error('committee.trial.fetch_active_session_failed', ctx(req, { event: 'committee.trial.fetch_active_session_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch trial data' });
  }
});

/**
 * PUT /:uni_id/trials/:trial_session_id/lobby-state
 * Save lobby state for active trial
 */
router.put('/:uni_id/trials/:trial_session_id/lobby-state', validate(UniTrialParams, 'params'), validate(LobbyStateBody), async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { lobbies, currentRound, editableFinalTeams, metricScores, metricsConfig, metricWeight, roundNotes } = req.body;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get trial info and check permissions
    const trialResult = await req.db.query(
      'SELECT game_id, status FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Fetch existing lobby_state to preserve matchHistory, finalTeams, teamsSaved
    const existingResult = await req.db.query(
      'SELECT lobby_state FROM TrialSession WHERE trial_session_id = $1',
      [trial_session_id]
    );
    const existingState = existingResult.rows[0]?.lobby_state || {};

    // Build lobby state object, preserving matchHistory and finalTeams
    const lobbyState = {
      lobbies: lobbies,
      currentRound: currentRound || 1,
      lastUpdated: new Date().toISOString(),
      updatedBy: req.session.userId,
      ...(existingState.matchHistory ? { matchHistory: existingState.matchHistory } : {}),
      ...(existingState.finalTeams ? { finalTeams: existingState.finalTeams } : {}),
      ...(existingState.teamsSaved ? { teamsSaved: existingState.teamsSaved } : {}),
      ...(editableFinalTeams ? { editableFinalTeams } : (existingState.editableFinalTeams ? { editableFinalTeams: existingState.editableFinalTeams } : {})),
      // Preserve metrics config and scores
      ...(metricsConfig != null ? { metricsConfig } : (existingState.metricsConfig ? { metricsConfig: existingState.metricsConfig } : {})),
      ...(metricWeight != null ? { metricWeight } : (existingState.metricWeight != null ? { metricWeight: existingState.metricWeight } : {})),
      ...(metricScores != null ? { metricScores } : (existingState.metricScores ? { metricScores: existingState.metricScores } : {})),
      ...(roundNotes != null ? { roundNotes } : (existingState.roundNotes ? { roundNotes: existingState.roundNotes } : {})),
    };

    // Update trial with lobby state
    await req.db.query(
      `UPDATE TrialSession
       SET lobby_state = $1
       WHERE trial_session_id = $2`,
      [JSON.stringify(lobbyState), trial_session_id]
    );

    req.app.locals.discordTrialBot?.requestRoundSync?.({
      trialSessionId: parseInt(trial_session_id),
      uniId: parseInt(uni_id),
      currentRound: lobbyState.currentRound || 1,
      lobbies: lobbyState.lobbies || [],
    });

    res.json({
      success: true,
      message: 'Lobby state saved successfully'
    });
  } catch (error) {
    logger.error('committee.trial.save_lobby_state_failed', ctx(req, { event: 'committee.trial.save_lobby_state_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to save lobby state' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/next-round
 * Archive match results, update ratings, and generate team recommendations for the next round.
 * Does NOT commit the new lobbies — returns recommendations for organiser review.
 */
router.post('/:uni_id/trials/:trial_session_id/next-round', async (req, res) => {
  const { uni_id, trial_session_id } = req.params;

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get trial info with game details
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.game_id, ts.status, ts.lobby_state, ts.custom_role_config,
              ts.custom_fields, ts.template_id, ts.lobby_count, ts.max_rounds,
              g.game_name, LOWER(g.game_name) as game, g.team_size, g.role_config, g.supports_characters
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    if (trial.status !== 'in_progress') {
      return res.status(400).json({ error: 'Trial is not in progress' });
    }

    const lobbyState = trial.lobby_state || {};
    const lobbies = lobbyState.lobbies || [];
    const currentRound = lobbyState.currentRound || 1;

    // Validate all matches are completed
    const allCompleted = lobbies.every(lobby =>
      lobby.matches.every(match => match.status === 'completed')
    );
    if (!allCompleted) {
      return res.status(400).json({ error: 'All matches must be completed before starting the next round' });
    }

    // Build MatchHistoryEntry[] from current lobbies
    const timestamp = new Date().toISOString();
    const newHistoryEntries = [];

    // Collect all player IDs to build current ratings map
    const playerIdsInMatches = new Set();

    for (let lobbyIdx = 0; lobbyIdx < lobbies.length; lobbyIdx++) {
      const lobby = lobbies[lobbyIdx];
      for (let matchIdx = 0; matchIdx < lobby.matches.length; matchIdx++) {
        const match = lobby.matches[matchIdx];
        const extractPlayers = (team) =>
          (team.slots || [])
            .filter(slot => slot.player)
            .map(slot => {
              playerIdsInMatches.add(slot.player.id);
              return {
                id: slot.player.id,
                name: slot.player.name,
                role: slot.role,
                ratingBefore: slot.player.trialRating != null ? slot.player.trialRating : null,
                roleComfort: slot.player.roleComfort || {},
                mains: slot.player.mains || [],
                playedCharacter: slot.playedCharacter || null,
                gameRank: slot.player.gameRank
                  ? { rankName: slot.player.gameRank.rank_name, rankTier: slot.player.gameRank.rank_tier ?? null }
                  : null,
                opponentTeamAvgRating: null, // filled in below
              };
            });

        const teamAPlayers = extractPlayers(match.teamA);
        const teamBPlayers = extractPlayers(match.teamB);

        // Pre-compute opponent team average ratings
        const avgRating = (players) => {
          const rated = players.filter(p => p.ratingBefore != null);
          return rated.length > 0 ? rated.reduce((sum, p) => sum + p.ratingBefore, 0) / rated.length : null;
        };
        const teamAAvg = avgRating(teamAPlayers);
        const teamBAvg = avgRating(teamBPlayers);
        for (const p of teamAPlayers) p.opponentTeamAvgRating = teamBAvg;
        for (const p of teamBPlayers) p.opponentTeamAvgRating = teamAAvg;

        newHistoryEntries.push({
          round: currentRound,
          lobbyId: lobby.id,
          lobbyName: lobby.name,
          matchId: match.id,
          matchKey: `round${currentRound}_lobby${lobbyIdx}_match${matchIdx}`,
          winner: match.winner || 'teamA',
          teamA: { players: teamAPlayers },
          teamB: { players: teamBPlayers },
          timestamp,
        });
      }
    }

    // Get current ratings from DB for all players in matches
    const playerIds = Array.from(playerIdsInMatches);
    let currentRatingsMap = new Map();
    if (playerIds.length > 0) {
      const ratingsResult = await req.db.query(
        `SELECT signup_id, player_name, rating, role_ratings FROM TrialSignup
         WHERE signup_id = ANY($1)`,
        [playerIds]
      );
      for (const row of ratingsResult.rows) {
        currentRatingsMap.set(row.signup_id, {
          playerId: row.signup_id,
          playerName: row.player_name,
          currentRating: row.rating != null ? parseFloat(row.rating) : null,
          roleRatings: row.role_ratings || null,
        });
      }
    }

    // Build current ratings with per-role TrueSkill data from DB
    const existingHistory = lobbyState.matchHistory || [];

    const currentRatings = playerIds.map(id =>
      currentRatingsMap.get(id) || {
        playerId: id, playerName: 'Unknown', currentRating: null, roleRatings: null,
      }
    );

    const { updatedRatings } = calculateRatingUpdates({
      matchHistory: newHistoryEntries,
      currentRatings,
    });

    // Write updated ratings and per-role TrueSkill data to DB
    if (updatedRatings.length > 0) {
      await req.db.query(
        `UPDATE TrialSignup AS ts
         SET rating = v.new_rating, role_ratings = v.role_ratings
         FROM UNNEST($1::int[], $2::numeric[], $3::jsonb[]) AS v(signup_id, new_rating, role_ratings)
         WHERE ts.signup_id = v.signup_id`,
        [
          updatedRatings.map(r => r.playerId),
          updatedRatings.map(r => r.newRating),
          updatedRatings.map(r => JSON.stringify(r.roleRatings)),
        ]
      );
    }

    // Build maps for backfilling history
    const newRatingMap = new Map(updatedRatings.map(r => [r.playerId, r.newRating]));
    const newRoleRatingsMap = new Map(updatedRatings.map(r => [r.playerId, r.roleRatings]));

    // Backfill ratingAfter and per-role data into history entries
    for (const entry of newHistoryEntries) {
      for (const team of [entry.teamA, entry.teamB]) {
        for (const player of team.players) {
          player.ratingAfter = newRatingMap.get(player.id) ?? player.ratingBefore;
          const roleRatings = newRoleRatingsMap.get(player.id);
          if (roleRatings && roleRatings[player.role]) {
            player.roleRatingAfter = {
              mu: roleRatings[player.role].mu,
              sigma: roleRatings[player.role].sigma,
            };
          }
        }
      }
    }

    // Append to existing matchHistory and save
    const fullHistory = [...existingHistory, ...newHistoryEntries];

    const updatedLobbyState = {
      ...lobbyState,
      matchHistory: fullHistory,
      lastUpdated: timestamp,
      updatedBy: req.session.userId,
    };

    await req.db.query(
      'UPDATE TrialSession SET lobby_state = $1 WHERE trial_session_id = $2',
      [JSON.stringify(updatedLobbyState), trial_session_id]
    );

    // Re-fetch players with fresh ratings
    const updatedPlayers = await transformSignupsToPlayers(req.db, trial_session_id, trial);

    // Build game config
    const gameConfig = buildGameConfig(trial);

    // Build enriched players for recommendation engine
    const lastRoundEntries = fullHistory.filter(e => e.round === currentRound);

    // Derive per-player recent teammates / opponents from the last round
    const recentTeammatesMap = new Map(); // playerId -> Set<playerId>
    const recentOpponentsMap = new Map(); // playerId -> Set<playerId>
    for (const entry of lastRoundEntries) {
      const teamAIds = entry.teamA.players.map(p => p.id);
      const teamBIds = entry.teamB.players.map(p => p.id);
      for (const pid of teamAIds) {
        if (!recentTeammatesMap.has(pid)) recentTeammatesMap.set(pid, new Set());
        if (!recentOpponentsMap.has(pid)) recentOpponentsMap.set(pid, new Set());
        for (const tid of teamAIds) { if (tid !== pid) recentTeammatesMap.get(pid).add(tid); }
        for (const oid of teamBIds) { recentOpponentsMap.get(pid).add(oid); }
      }
      for (const pid of teamBIds) {
        if (!recentTeammatesMap.has(pid)) recentTeammatesMap.set(pid, new Set());
        if (!recentOpponentsMap.has(pid)) recentOpponentsMap.set(pid, new Set());
        for (const tid of teamBIds) { if (tid !== pid) recentTeammatesMap.get(pid).add(tid); }
        for (const oid of teamAIds) { recentOpponentsMap.get(pid).add(oid); }
      }
    }

    // Count matches played per player across full history
    const matchesPlayedMap = new Map();
    for (const entry of fullHistory) {
      for (const team of [entry.teamA, entry.teamB]) {
        for (const p of team.players) {
          matchesPlayedMap.set(p.id, (matchesPlayedMap.get(p.id) || 0) + 1);
        }
      }
    }

    const enrichedPlayers = updatedPlayers.map(player => {
      return {
        ...player,
        // roleRatings already comes from transformSignupsToPlayers (DB JSONB)
        matchesPlayed: matchesPlayedMap.get(player.id) || 0,
        recentTeammates: Array.from(recentTeammatesMap.get(player.id) || []),
        recentOpponents: Array.from(recentOpponentsMap.get(player.id) || []),
      };
    });

    // Generate recommendations for next round (exclude not-present players)
    const newRound = currentRound + 1;
    const { lobbies: recommendedLobbies } = generateRecommendations({
      players: enrichedPlayers.filter(p => !p.notPresent),
      matchHistory: fullHistory,
      gameConfig,
      lobbyCount: trial.lobby_count || 3,
      currentRound: newRound,
      maxRounds: trial.max_rounds || null,
    });

    res.json({
      newRound,
      recommendedLobbies,
      updatedPlayers,
      matchHistory: fullHistory,
    });
  } catch (error) {
    logger.error('committee.trial.next_round_failed', ctx(req, { event: 'committee.trial.next_round_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to process next round' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/finish-trial
 * Process final round ratings and generate recommended roster teams (A, B, C, etc.)
 * Does NOT close the trial — committee can review/alter teams first.
 */
router.post('/:uni_id/trials/:trial_session_id/finish-trial', async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { metricScores: reqMetricScores, metricWeight: reqMetricWeight } = req.body || {};

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.game_id, ts.status, ts.lobby_state, ts.custom_role_config,
              ts.custom_fields, ts.template_id, ts.lobby_count, ts.max_rounds, ts.rank_bias,
              g.game_name, LOWER(g.game_name) as game, g.team_size, g.role_config, g.supports_characters
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    if (trial.status !== 'in_progress') {
      return res.status(400).json({ error: 'Trial is not in progress' });
    }

    const lobbyState = trial.lobby_state || {};
    const lobbies = lobbyState.lobbies || [];

    // Validate all matches are completed
    const allCompleted = lobbies.every(lobby =>
      lobby.matches.every(match => match.status === 'completed')
    );
    if (!allCompleted) {
      return res.status(400).json({ error: 'All matches must be completed before finishing the trial' });
    }

    // Process ratings for the final round
    const { fullHistory, updatedLobbyState } = await processRoundRatings(
      req.db, lobbyState, parseInt(trial_session_id), req.session.userId
    );

    // Re-fetch players with fresh ratings
    const updatedPlayers = await transformSignupsToPlayers(req.db, trial_session_id, trial);

    // Generate final team recommendations (with optional rank bias)
    const gameConfig = buildGameConfig(trial);
    let maxRankOrderVal = null;
    if (trial.rank_bias > 0) {
      const maxRankOrderResult = await req.db.query(
        'SELECT MAX(rank_order) as max FROM GameRank WHERE game_id = $1',
        [trial.game_id]
      );
      maxRankOrderVal = maxRankOrderResult.rows[0]?.max || null;
    }

    // Compute per-player weighted metric averages from metric scores
    const metricScores = reqMetricScores || lobbyState.metricScores || {};
    const metricWeight = reqMetricWeight != null ? reqMetricWeight : (lobbyState.metricWeight || 0);
    const metricsConfig = lobbyState.metricsConfig || [];
    // Build a lookup for per-metric weights
    const metricWeightMap = {};
    for (const m of metricsConfig) {
      metricWeightMap[m.id] = m.weight || 1;
    }
    const playerMetricAvg = {};
    if (metricScores && metricWeight > 0) {
      // Collect { value, weight } pairs per player across all matches
      const playerEntries = {};
      for (const [, matchScores] of Object.entries(metricScores)) {
        for (const [playerId, metricRatings] of Object.entries(matchScores)) {
          if (!playerEntries[playerId]) playerEntries[playerId] = [];
          for (const [metricId, score] of Object.entries(metricRatings)) {
            const w = metricWeightMap[metricId] || 1;
            playerEntries[playerId].push({ score, weight: w });
          }
        }
      }
      // Weighted average per player, normalized to 0-100
      for (const [playerId, entries] of Object.entries(playerEntries)) {
        const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
        if (totalWeight > 0) {
          const weightedSum = entries.reduce((sum, e) => sum + e.score * e.weight, 0);
          playerMetricAvg[playerId] = (weightedSum / totalWeight / 10) * 100; // 1-10 -> 0-100
        }
      }
    }

    const { teams: finalTeams } = generateFinalTeams({
      players: updatedPlayers.filter(p => !p.notPresent),
      teamSize: gameConfig.teamSize,
      roleSlots: gameConfig.roleSlots,
      rankBias: trial.rank_bias || 0,
      maxRankOrder: maxRankOrderVal,
      metricScores: playerMetricAvg,
      metricWeight: metricWeight,
    });

    // Store finalTeams in lobby_state (keep trial in_progress so page still loads)
    const stateWithFinalTeams = {
      ...updatedLobbyState,
      finalTeams,
    };

    await req.db.query(
      'UPDATE TrialSession SET lobby_state = $1 WHERE trial_session_id = $2',
      [JSON.stringify(stateWithFinalTeams), trial_session_id]
    );

    res.json({
      finalTeams,
      updatedPlayers,
      matchHistory: fullHistory,
    });

    // Fire-and-forget: delete lobby VCs now trial is finished
    const discordTrialBot = req.app.locals.discordTrialBot;
    if (discordTrialBot?.deleteManagedChannels) {
      discordTrialBot.deleteManagedChannels(parseInt(trial_session_id)).catch((err) => {
        logger.warn('committee.trial.discord_cleanup_failed', ctx(req, { event: 'committee.trial.discord_cleanup_failed', uniId: uni_id, sessionId: trial_session_id, error: err.message }));
      });
    }
  } catch (error) {
    logger.error('committee.trial.finish_failed', ctx(req, { event: 'committee.trial.finish_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to finish trial' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/summon-to-staging
 * Move all players currently in lobby voice channels back to the staging VC.
 */
router.post('/:uni_id/trials/:trial_session_id/summon-to-staging', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, trial_session_id } = req.params;

  const permitted = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_trials');
  if (!permitted) return res.status(403).json({ error: 'Insufficient permissions' });

  const discordTrialBot = req.app.locals.discordTrialBot;
  if (!discordTrialBot?.summonAllToStaging) {
    return res.status(503).json({ error: 'Discord bot is not connected' });
  }

  try {
    await discordTrialBot.summonAllToStaging(parseInt(trial_session_id));
    logger.info('committee.trial.summon_to_staging', ctx(req, { event: 'committee.trial.summon_to_staging', uniId: uni_id, sessionId: trial_session_id }));
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.trial.summon_to_staging_failed', ctx(req, { event: 'committee.trial.summon_to_staging_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: error.message || 'Failed to summon players to staging' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/regenerate-teams
 * Re-generate final team recommendations using current ratings and updated metric scores.
 * Unlike finish-trial, this does NOT re-process TrueSkill ratings — it only recalculates
 * the team composition based on already-updated player ratings and new metric scores.
 */
router.post('/:uni_id/trials/:trial_session_id/regenerate-teams', async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { metricScores: reqMetricScores, metricWeight: reqMetricWeight } = req.body || {};

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.game_id, ts.status, ts.lobby_state, ts.custom_role_config,
              ts.custom_fields, ts.template_id, ts.lobby_count, ts.max_rounds, ts.rank_bias,
              g.game_name, LOWER(g.game_name) as game, g.team_size, g.role_config, g.supports_characters
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    if (trial.status !== 'in_progress') {
      return res.status(400).json({ error: 'Trial is not in progress' });
    }

    const lobbyState = trial.lobby_state || {};

    // Re-fetch players with current ratings (already updated by previous finish-trial)
    const updatedPlayers = await transformSignupsToPlayers(req.db, trial_session_id, trial);

    const gameConfig = buildGameConfig(trial);
    let maxRankOrderVal = null;
    if (trial.rank_bias > 0) {
      const maxRankOrderResult = await req.db.query(
        'SELECT MAX(rank_order) as max FROM GameRank WHERE game_id = $1',
        [trial.game_id]
      );
      maxRankOrderVal = maxRankOrderResult.rows[0]?.max || null;
    }

    // Compute per-player weighted metric averages
    const metricScores = reqMetricScores || lobbyState.metricScores || {};
    const metricWeight = reqMetricWeight != null ? reqMetricWeight : (lobbyState.metricWeight || 0);
    const metricsConfig = lobbyState.metricsConfig || [];
    const metricWeightMap = {};
    for (const m of metricsConfig) {
      metricWeightMap[m.id] = m.weight || 1;
    }
    const playerMetricAvg = {};
    if (metricScores && metricWeight > 0) {
      const playerEntries = {};
      for (const [, matchScores] of Object.entries(metricScores)) {
        for (const [playerId, metricRatings] of Object.entries(matchScores)) {
          if (!playerEntries[playerId]) playerEntries[playerId] = [];
          for (const [metricId, score] of Object.entries(metricRatings)) {
            const w = metricWeightMap[metricId] || 1;
            playerEntries[playerId].push({ score, weight: w });
          }
        }
      }
      for (const [playerId, entries] of Object.entries(playerEntries)) {
        const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
        if (totalWeight > 0) {
          const weightedSum = entries.reduce((sum, e) => sum + e.score * e.weight, 0);
          playerMetricAvg[playerId] = (weightedSum / totalWeight / 10) * 100;
        }
      }
    }

    const { teams: finalTeams } = generateFinalTeams({
      players: updatedPlayers.filter(p => !p.notPresent),
      teamSize: gameConfig.teamSize,
      roleSlots: gameConfig.roleSlots,
      rankBias: trial.rank_bias || 0,
      maxRankOrder: maxRankOrderVal,
      metricScores: playerMetricAvg,
      metricWeight: metricWeight,
    });

    // Update lobby_state with new finalTeams and metricScores
    const updatedLobbyState = {
      ...lobbyState,
      finalTeams,
      metricScores,
    };

    await req.db.query(
      'UPDATE TrialSession SET lobby_state = $1 WHERE trial_session_id = $2',
      [JSON.stringify(updatedLobbyState), trial_session_id]
    );

    res.json({ finalTeams });
  } catch (error) {
    logger.error('committee.trial.regenerate_teams_failed', ctx(req, { event: 'committee.trial.regenerate_teams_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to regenerate teams' });
  }
});

/**
 * POST /:uni_id/trials/:trial_session_id/save-teams
 * Save final trial teams as official university teams
 */
router.post('/:uni_id/trials/:trial_session_id/save-teams', async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { teams, mode } = req.body;

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  if (!teams || !Array.isArray(teams) || teams.length === 0) {
    return res.status(400).json({ error: 'teams array is required' });
  }

  if (!mode || !['replace', 'add'].includes(mode)) {
    return res.status(400).json({ error: 'mode must be "replace" or "add"' });
  }

  try {
    // Get trial info
    const trialResult = await req.db.query(
      `SELECT ts.trial_session_id, ts.status, ts.game_id, ts.lobby_state,
              g.game_name
       FROM TrialSession ts
       JOIN Game g ON ts.game_id = g.game_id
       WHERE ts.trial_session_id = $1 AND ts.uni_id = $2`,
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);
    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    if (trial.status !== 'in_progress') {
      return res.status(400).json({ error: 'Trial is not in progress' });
    }

    const lobbyState = trial.lobby_state || {};
    if (!lobbyState.finalTeams) {
      return res.status(400).json({ error: 'Trial has no final teams yet. Finish the trial first.' });
    }

    // Support both old format (playerIds: number[]) and new format (players: [{signupId, isSub, role}])
    // Normalise to new format internally
    const normalizedTeams = teams.map(t => {
      if (t.players && Array.isArray(t.players)) {
        return { ...t, _players: t.players };
      }
      // Legacy format: flat playerIds array
      return { ...t, _players: (t.playerIds || []).map(id => ({ signupId: id, isSub: false, role: null })) };
    });

    // Skip disabled teams
    const enabledTeams = normalizedTeams.filter(t => t.enabled !== false);

    // Collect all signup_ids from request
    const allSignupIds = enabledTeams.flatMap(t => t._players.map(p => p.signupId));

    // Look up user_id for each signup
    const signupsResult = await req.db.query(
      `SELECT signup_id, user_id, player_name
       FROM TrialSignup
       WHERE signup_id = ANY($1) AND trial_session_id = $2`,
      [allSignupIds, trial_session_id]
    );

    const signupMap = new Map();
    for (const row of signupsResult.rows) {
      signupMap.set(row.signup_id, row);
    }

    // Build warnings for players without linked accounts
    const warnings = [];
    for (const row of signupsResult.rows) {
      if (!row.user_id) {
        warnings.push(`${row.player_name} (signup #${row.signup_id}) has no linked account and will be skipped`);
      }
    }

    // Look up is_alumni for all valid user_ids
    const validUserIds = signupsResult.rows
      .filter(r => r.user_id)
      .map(r => r.user_id);

    let alumniSet = new Set();
    if (validUserIds.length > 0) {
      const alumniResult = await req.db.query(
        `SELECT user_id FROM "User" WHERE user_id = ANY($1) AND is_alumni = TRUE`,
        [validUserIds]
      );
      alumniSet = new Set(alumniResult.rows.map(r => r.user_id));
    }

    const client = await req.db.connect();

    try {
      await client.query('BEGIN');

      // If replace mode, deactivate existing teams for this game
      if (mode === 'replace') {
        const existingTeams = await client.query(
          `SELECT team_id FROM Team WHERE uni_id = $1 AND game_id = $2 AND is_active = TRUE`,
          [uni_id, trial.game_id]
        );

        const existingTeamIds = existingTeams.rows.map(r => r.team_id);

        if (existingTeamIds.length > 0) {
          // Deactivate memberships
          await client.query(
            `UPDATE TeamUser SET is_active = FALSE, left_at = NOW()
             WHERE team_id = ANY($1) AND is_active = TRUE`,
            [existingTeamIds]
          );

          // Deactivate teams
          await client.query(
            `UPDATE Team SET is_active = FALSE WHERE team_id = ANY($1)`,
            [existingTeamIds]
          );
        }
      }

      const createdTeams = [];
      const teamMemberNotifs = []; // collect for post-commit notifications

      for (const teamData of enabledTeams) {
        // Determine team_type based on members
        const teamUserIds = teamData._players
          .map(p => signupMap.get(p.signupId))
          .filter(s => s && s.user_id)
          .map(s => s.user_id);

        const hasAlumni = teamUserIds.some(uid => alumniSet.has(uid));
        const teamType = hasAlumni ? 'alumni' : 'student';

        // Determine rating letter from position (A, B, C, ...)
        const rating = teamData.rating || null;

        const teamResult = await client.query(
          `INSERT INTO Team (team_name, team_type, team_rating, uni_id, game_id, is_casual, is_active, trial_session_id)
           VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7)
           RETURNING team_id, team_name, team_rating, is_casual`,
          [
            teamData.name,
            teamType,
            rating,
            uni_id,
            trial.game_id,
            teamData.isCasual || false,
            trial_session_id
          ]
        );

        const newTeam = teamResult.rows[0];

        // Insert team members (only those with user_id)
        let addedCount = 0;
        for (const playerData of teamData._players) {
          const signup = signupMap.get(playerData.signupId);
          if (signup && signup.user_id) {
            // Build player_role: use "Sub" prefix if sub, otherwise use provided role
            let playerRole = playerData.role || null;
            if (playerData.isSub) {
              playerRole = playerRole ? `Sub - ${playerRole}` : 'Sub';
            }

            await client.query(
              `INSERT INTO TeamUser (user_id, team_id, is_active, player_role)
               VALUES ($1, $2, TRUE, $3)
               ON CONFLICT (user_id, team_id, joined_at) DO NOTHING`,
              [signup.user_id, newTeam.team_id, playerRole]
            );
            teamMemberNotifs.push({ userId: signup.user_id, teamName: newTeam.team_name, gameName: trial.game_name || 'your game' });
            addedCount++;
          }
        }

        createdTeams.push({
          team_id: newTeam.team_id,
          team_name: newTeam.team_name,
          team_rating: newTeam.team_rating,
          is_casual: newTeam.is_casual,
          player_count: addedCount,
        });
      }

      await client.query('COMMIT');

      // Fire-and-forget: notify each new team member
      if (teamMemberNotifs.length > 0) {
        (async () => {
          try {
            for (const { userId, teamName, gameName } of teamMemberNotifs) {
              await req.db.query(
                `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
                 VALUES ($1, $2, 'team_added', $3, $4, $5)`,
                [userId, parseInt(uni_id),
                 `You've been added to a team`,
                 `You have been added to ${teamName} (${gameName}).`,
                 '/dashboard']
              );
              sendPushToUser(req.db, userId, {
                title: `Added to ${teamName}`,
                body: `You are now a member of ${teamName} (${gameName}).`,
                url: '/dashboard',
              }, 'team_added');
            }
          } catch (_) { /* ignore */ }
        })();
      }

      // Update lobby_state to mark teams as saved
      const updatedLobbyState = {
        ...lobbyState,
        teamsSaved: true,
      };
      await req.db.query(
        'UPDATE TrialSession SET lobby_state = $1 WHERE trial_session_id = $2',
        [JSON.stringify(updatedLobbyState), trial_session_id]
      );

      // Log the action
      await logCommitteeAction(
        req.db,
        parseInt(uni_id),
        req.session.userId,
        ACTION_TYPES.SAVE_TRIAL_TEAMS,
        TARGET_TYPES.TRIAL,
        parseInt(trial_session_id),
        { teamsCreated: createdTeams.length, mode }
      );

      res.json({ createdTeams, warnings });
    } catch (txError) {
      await client.query('ROLLBACK');
      throw txError;
    } finally {
      client.release();
    }
  } catch (error) {
    logger.error('committee.trial.save_teams_failed', ctx(req, { event: 'committee.trial.save_teams_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to save teams' });
  }
});

/**
 * DELETE /:uni_id/trials/:trial_session_id
 * Delete a trial session (cancels and removes the trial)
 */
router.delete('/:uni_id/trials/:trial_session_id', async (req, res) => {
  const { uni_id, trial_session_id } = req.params;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get trial info and check permissions
    const trialResult = await req.db.query(
      'SELECT game_id, title FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Check if user has permission to manage this trial
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'You do not have permission to delete this trial' });
    }

    // Delete the trial (CASCADE will delete all signups and comments)
    await req.db.query(
      'DELETE FROM TrialSession WHERE trial_session_id = $1',
      [trial_session_id]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.DELETE_TRIAL,
      TARGET_TYPES.TRIAL,
      parseInt(trial_session_id),
      { title: trial.title }
    );

    res.json({
      success: true,
      message: 'Trial deleted successfully'
    });
  } catch (error) {
    logger.error('committee.trial.delete_failed', ctx(req, { event: 'committee.trial.delete_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to delete trial' });
  }
});

/**
 * GET /:uni_id/trials/:trial_session_id/signups
 * Get all signups for a trial with filtering and sorting
 */
router.get('/:uni_id/trials/:trial_session_id/signups', async (req, res) => {
  const { uni_id, trial_session_id } = req.params;
  const { status, sort = 'signup_date', rating_min, role } = req.query;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get trial info and check permissions
    const trialResult = await req.db.query(
      'SELECT game_id FROM TrialSession WHERE trial_session_id = $1 AND uni_id = $2',
      [trial_session_id, uni_id]
    );

    if (trialResult.rows.length === 0) {
      return res.status(404).json({ error: 'Trial not found' });
    }

    const trial = trialResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', trial.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Build query with filters
    let queryConditions = ['trial_session_id = $1'];
    let queryParams = [trial_session_id];
    let paramCount = 2;

    if (status) {
      queryConditions.push(`status = $${paramCount}`);
      queryParams.push(status);
      paramCount++;
    }

    if (rating_min) {
      queryConditions.push(`rating >= $${paramCount}`);
      queryParams.push(parseInt(rating_min));
      paramCount++;
    }

    // Filter by role (from custom_responses)
    if (role) {
      // Look for role in custom_responses fields that are role_selector type
      queryConditions.push(`custom_responses::text ILIKE $${paramCount}`);
      queryParams.push(`%"${role}"%`);
      paramCount++;
    }

    // Determine sort order
    let orderBy = 'signed_up_at DESC';
    if (sort === 'rating') {
      orderBy = 'rating DESC NULLS LAST, signed_up_at DESC';
    } else if (sort === 'name') {
      orderBy = 'player_name ASC';
    } else if (sort === 'rank') {
      orderBy = 'gr.rank_order DESC NULLS LAST, signed_up_at DESC';
    }

    // Get signups
    const signupsResult = await req.db.query(
      `SELECT
        ts.signup_id,
        ts.player_name,
        ts.player_email,
        ts.user_id,
        ts.in_game_name,
        ts.current_rank,
        ts.peak_rank,
        ts.roles_positions,
        ts.main_characters,
        ts.previous_experience,
        ts.team_experience,
        ts.availability,
        ts.preferred_contact,
        ts.discord_username,
        ts.additional_notes,
        ts.rating,
        ts.evaluator_notes,
        ts.evaluated_by,
        ts.evaluated_at,
        ts.status,
        ts.signed_up_at,
        ts.custom_responses,
        ts.rank_id,
        ts.no_show,
        ts.no_show_marked_at,
        gr.rank_name,
        gr.rank_tier,
        gr.rank_order,
        gr.icon_url as rank_icon_url,
        (SELECT COUNT(*) FROM TrialComment WHERE signup_id = ts.signup_id) as comment_count
      FROM TrialSignup ts
      LEFT JOIN GameRank gr ON ts.rank_id = gr.rank_id
      WHERE ${queryConditions.join(' AND ').replace(/trial_session_id/g, 'ts.trial_session_id').replace(/status/g, 'ts.status').replace(/rating/g, 'ts.rating').replace(/signed_up_at/g, 'ts.signed_up_at').replace(/player_name/g, 'ts.player_name')}
      ORDER BY ${orderBy.replace(/rating/g, 'ts.rating').replace(/signed_up_at/g, 'ts.signed_up_at').replace(/player_name/g, 'ts.player_name')}`,
      queryParams
    );

    // Resolve character IDs to names for signups
    const signups = signupsResult.rows;
    for (const signup of signups) {
      // Initialize character_names as empty array
      signup.character_names = [];
      signup.character_details = [];
      signup.main_character_name = null;
      signup.main_character_id = null;

      // Build rank display name
      if (signup.rank_name) {
        signup.rank_display_name = signup.rank_tier
          ? `${signup.rank_name} ${signup.rank_tier}`
          : signup.rank_name;
      }

      // Check custom_responses.main_characters first, then fall back to main_characters column
      let charSelection = signup.custom_responses?.main_characters;

      // If not in custom_responses, try parsing the main_characters column
      if (!charSelection && signup.main_characters) {
        try {
          charSelection = typeof signup.main_characters === 'string'
            ? JSON.parse(signup.main_characters)
            : signup.main_characters;
        } catch (e) {
          // If it's not valid JSON, skip
          charSelection = null;
        }
      }

      if (charSelection) {
        let characterIds = [];
        let mainCharacterId = null;

        // Handle both old format (array) and new format (object)
        if (Array.isArray(charSelection)) {
          characterIds = charSelection;
        } else if (charSelection.character_ids) {
          characterIds = charSelection.character_ids;
          mainCharacterId = charSelection.main_character_id;
        }

        if (characterIds.length > 0) {
          const charResults = await req.db.query(
            'SELECT character_id, character_name, icon_url, icon_main_url FROM GameCharacter WHERE character_id = ANY($1) ORDER BY display_order, character_name',
            [characterIds]
          );
          signup.character_names = charResults.rows.map(r => r.character_name);
          signup.character_details = charResults.rows.map(r => ({
            character_id: r.character_id,
            character_name: r.character_name,
            icon_url: r.icon_url,
            icon_main_url: r.icon_main_url
          }));

          // Find the main character name if specified
          if (mainCharacterId) {
            const mainChar = charResults.rows.find(r => r.character_id === mainCharacterId);
            signup.main_character_name = mainChar ? mainChar.character_name : null;
            signup.main_character_id = mainCharacterId;
          }
        }
      }
    }

    // Get stats
    const statsResult = await req.db.query(
      `SELECT
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
        COUNT(CASE WHEN status = 'accepted' THEN 1 END) as accepted,
        COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected,
        COUNT(CASE WHEN status = 'waitlist' THEN 1 END) as waitlist,
        AVG(CASE WHEN rating IS NOT NULL THEN rating END) as average_rating
      FROM TrialSignup
      WHERE trial_session_id = $1`,
      [trial_session_id]
    );

    res.json({
      signups,
      stats: {
        total: parseInt(statsResult.rows[0].total),
        pending: parseInt(statsResult.rows[0].pending),
        accepted: parseInt(statsResult.rows[0].accepted),
        rejected: parseInt(statsResult.rows[0].rejected),
        waitlist: parseInt(statsResult.rows[0].waitlist),
        average_rating: statsResult.rows[0].average_rating ? parseFloat(statsResult.rows[0].average_rating).toFixed(2) : null
      }
    });
  } catch (error) {
    logger.error('committee.trial.fetch_signups_failed', ctx(req, { event: 'committee.trial.fetch_signups_failed', uniId: uni_id, sessionId: trial_session_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch signups' });
  }
});

/**
 * GET /:uni_id/trials/signups/:signup_id
 * Get detailed information for a single signup
 */
router.get('/:uni_id/trials/signups/:signup_id', async (req, res) => {
  const { uni_id, signup_id } = req.params;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get signup with trial info
    const signupResult = await req.db.query(
      `SELECT
        s.*,
        ts.game_id
      FROM TrialSignup s
      JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
      WHERE s.signup_id = $1 AND ts.uni_id = $2`,
      [signup_id, uni_id]
    );

    if (signupResult.rows.length === 0) {
      return res.status(404).json({ error: 'Signup not found' });
    }

    const signup = signupResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Resolve character IDs to names if present
    signup.character_names = []; // Initialize as empty array
    signup.character_details = []; // Initialize as empty array
    signup.main_character_name = null;
    signup.main_character_id = null;

    // Check custom_responses.main_characters first, then fall back to main_characters column
    let charSelection = signup.custom_responses?.main_characters;

    // If not in custom_responses, try parsing the main_characters column
    if (!charSelection && signup.main_characters) {
      try {
        charSelection = typeof signup.main_characters === 'string'
          ? JSON.parse(signup.main_characters)
          : signup.main_characters;
      } catch (e) {
        // If it's not valid JSON, skip
        charSelection = null;
      }
    }

    if (charSelection) {
      let characterIds = [];
      let mainCharacterId = null;

      // Handle both old format (array) and new format (object)
      if (Array.isArray(charSelection)) {
        characterIds = charSelection;
      } else if (charSelection.character_ids) {
        characterIds = charSelection.character_ids;
        mainCharacterId = charSelection.main_character_id;
      }

      if (characterIds.length > 0) {
        const charResults = await req.db.query(
          'SELECT character_id, character_name, icon_url, icon_main_url FROM GameCharacter WHERE character_id = ANY($1) ORDER BY display_order, character_name',
          [characterIds]
        );
        signup.character_names = charResults.rows.map(r => r.character_name);
        signup.character_details = charResults.rows.map(r => ({
          character_id: r.character_id,
          character_name: r.character_name,
          icon_url: r.icon_url,
          icon_main_url: r.icon_main_url
        }));

        // Find the main character name if specified
        if (mainCharacterId) {
          const mainChar = charResults.rows.find(r => r.character_id === mainCharacterId);
          signup.main_character_name = mainChar ? mainChar.character_name : null;
          signup.main_character_id = mainCharacterId;
        }
      }
    }

    // Get comments
    const commentsResult = await req.db.query(
      `SELECT
        tc.comment_id,
        tc.user_id,
        u.username,
        u.display_name,
        tc.comment,
        tc.created_at
      FROM TrialComment tc
      JOIN "User" u ON tc.user_id = u.user_id
      WHERE tc.signup_id = $1
      ORDER BY tc.created_at ASC`,
      [signup_id]
    );

    res.json({
      signup,
      comments: commentsResult.rows
    });
  } catch (error) {
    logger.error('committee.trial.fetch_signup_details_failed', ctx(req, { event: 'committee.trial.fetch_signup_details_failed', uniId: uni_id, signupId: signup_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch signup details' });
  }
});

/**
 * PUT /:uni_id/trials/signups/:signup_id
 * Update signup evaluation (rating, notes, status)
 */
router.put('/:uni_id/trials/signups/:signup_id', async (req, res) => {
  const { uni_id, signup_id } = req.params;
  const { rating, evaluator_notes, status } = req.body;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get signup with trial info
    const signupResult = await req.db.query(
      `SELECT
        s.signup_id,
        ts.game_id
      FROM TrialSignup s
      JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
      WHERE s.signup_id = $1 AND ts.uni_id = $2`,
      [signup_id, uni_id]
    );

    if (signupResult.rows.length === 0) {
      return res.status(404).json({ error: 'Signup not found' });
    }

    const signup = signupResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Build update query
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (rating !== undefined) {
      if (rating !== null && (rating < 1 || rating > 10)) {
        return res.status(400).json({ error: 'Rating must be between 1 and 10' });
      }
      updates.push(`rating = $${paramCount++}`);
      values.push(rating);
      updates.push(`evaluated_by = $${paramCount++}`);
      values.push(req.session.userId);
      updates.push(`evaluated_at = CURRENT_TIMESTAMP`);
    }

    if (evaluator_notes !== undefined) {
      updates.push(`evaluator_notes = $${paramCount++}`);
      values.push(evaluator_notes?.trim() || null);
    }

    if (status !== undefined) {
      const validStatuses = ['pending', 'accepted', 'rejected', 'waitlist'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
      }
      updates.push(`status = $${paramCount++}`);
      values.push(status);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(signup_id);
    await req.db.query(
      `UPDATE TrialSignup SET ${updates.join(', ')} WHERE signup_id = $${paramCount}`,
      values
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.EVALUATE_SIGNUP,
      TARGET_TYPES.SIGNUP,
      parseInt(signup_id),
      { rating, status }
    );

    // Auto-promote from waitlist: if status changed to 'rejected' and uni is premium,
    // promote the first waitlisted person for this trial session to 'pending'
    let promoted = null;
    if (status === 'rejected') {
      try {
        const uniPremWl = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
        if (uniPremWl.rows[0]?.is_premium) {
          // Get the trial_session_id for this signup
          const sessRes = await req.db.query(
            'SELECT trial_session_id FROM TrialSignup WHERE signup_id = $1',
            [signup_id]
          );
          if (sessRes.rows.length > 0) {
            const sessId = sessRes.rows[0].trial_session_id;
            const promoteRes = await req.db.query(
              `UPDATE TrialSignup SET status = 'pending'
               WHERE signup_id = (
                 SELECT signup_id FROM TrialSignup
                 WHERE trial_session_id = $1 AND status = 'waitlist'
                 ORDER BY created_at ASC LIMIT 1
               )
               RETURNING signup_id, user_id`,
              [sessId]
            );
            if (promoteRes.rows.length > 0) {
              promoted = promoteRes.rows[0].signup_id;
              // Notify the promoted user
              sendEmailIfPreferred(req.db, promoteRes.rows[0].user_id, 'trial_waitlist_promoted', () =>
                ({ subject: 'You have been moved off the waitlist!', html: '<p>A spot has opened up in your trial. Your application is now under review.</p>' })
              );
            }
          }
        }
      } catch (wlErr) {
        console.warn('[committee] Waitlist promote error:', wlErr.message);
      }
    }

    res.json({
      success: true,
      message: 'Signup evaluation updated',
      ...(promoted ? { waitlist_promoted_signup_id: promoted } : {}),
    });
  } catch (error) {
    logger.error('committee.trial.update_signup_failed', ctx(req, { event: 'committee.trial.update_signup_failed', uniId: uni_id, signupId: signup_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update signup' });
  }
});

/**
 * POST /:uni_id/trials/signups/:signup_id/comments
 * Add a comment to a signup
 */
router.post('/:uni_id/trials/signups/:signup_id/comments', async (req, res) => {
  const { uni_id, signup_id } = req.params;
  const { comment } = req.body;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  // Validation
  if (!comment || !comment.trim()) {
    return res.status(400).json({ error: 'Comment is required' });
  }

  try {
    // Get signup with trial info
    const signupResult = await req.db.query(
      `SELECT
        s.signup_id,
        ts.game_id
      FROM TrialSignup s
      JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
      WHERE s.signup_id = $1 AND ts.uni_id = $2`,
      [signup_id, uni_id]
    );

    if (signupResult.rows.length === 0) {
      return res.status(404).json({ error: 'Signup not found' });
    }

    const signup = signupResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Insert comment
    const result = await req.db.query(
      `INSERT INTO TrialComment (signup_id, user_id, comment)
       VALUES ($1, $2, $3)
       RETURNING comment_id`,
      [signup_id, req.session.userId, comment.trim()]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.ADD_SIGNUP_COMMENT,
      TARGET_TYPES.SIGNUP,
      parseInt(signup_id),
      {}
    );

    res.status(201).json({
      success: true,
      comment_id: result.rows[0].comment_id,
      message: 'Comment added successfully'
    });
  } catch (error) {
    logger.error('committee.trial.add_signup_comment_failed', ctx(req, { event: 'committee.trial.add_signup_comment_failed', uniId: uni_id, signupId: signup_id, error: error.message }));
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

/**
 * DELETE /:uni_id/trials/signups/:signup_id
 * Delete a signup (spam/duplicate)
 */
router.delete('/:uni_id/trials/signups/:signup_id', async (req, res) => {
  const { uni_id, signup_id } = req.params;

  // Authentication check
  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Get signup with trial info
    const signupResult = await req.db.query(
      `SELECT
        s.signup_id,
        s.player_email,
        ts.game_id
      FROM TrialSignup s
      JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
      WHERE s.signup_id = $1 AND ts.uni_id = $2`,
      [signup_id, uni_id]
    );

    if (signupResult.rows.length === 0) {
      return res.status(404).json({ error: 'Signup not found' });
    }

    const signup = signupResult.rows[0];

    // Check permission
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);

    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    // Delete signup (cascade will handle comments)
    await req.db.query(
      'DELETE FROM TrialSignup WHERE signup_id = $1',
      [signup_id]
    );

    // Log the action
    await logCommitteeAction(
      req.db,
      parseInt(uni_id),
      req.session.userId,
      ACTION_TYPES.DELETE_SIGNUP,
      TARGET_TYPES.SIGNUP,
      parseInt(signup_id),
      { player_email: signup.player_email }
    );

    res.json({
      success: true,
      message: 'Signup deleted successfully'
    });
  } catch (error) {
    logger.error('committee.trial.delete_signup_failed', ctx(req, { event: 'committee.trial.delete_signup_failed', uniId: uni_id, signupId: signup_id, error: error.message }));
    res.status(500).json({ error: 'Failed to delete signup' });
  }
});

/**
 * PUT /:uni_id/trials/signups/:signup_id/no-show
 * Toggle the no-show flag on a signup (prevents them from being recommended).
 */
router.put('/:uni_id/trials/signups/:signup_id/no-show', async (req, res) => {
  const { uni_id, signup_id } = req.params;
  const { no_show } = req.body;

  if (!req.session.userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  if (typeof no_show !== 'boolean') {
    return res.status(400).json({ error: 'no_show must be a boolean' });
  }

  try {
    // Verify signup belongs to this university
    const signupResult = await req.db.query(
      `SELECT s.signup_id, s.player_name, ts.game_id
       FROM TrialSignup s
       JOIN TrialSession ts ON s.trial_session_id = ts.trial_session_id
       WHERE s.signup_id = $1 AND ts.uni_id = $2`,
      [signup_id, uni_id]
    );

    if (signupResult.rows.length === 0) {
      return res.status(404).json({ error: 'Signup not found' });
    }

    const signup = signupResult.rows[0];

    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams', signup.game_id);
    if (!canManage) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    await req.db.query(
      `UPDATE TrialSignup
       SET no_show = $1,
           no_show_marked_at = CASE WHEN $1 THEN NOW() ELSE NULL END,
           no_show_marked_by = CASE WHEN $1 THEN $2::int ELSE NULL END
       WHERE signup_id = $3`,
      [no_show, req.session.userId, signup_id]
    );

    res.json({ success: true, no_show });
  } catch (error) {
    logger.error('committee.trial.update_no_show_failed', ctx(req, { event: 'committee.trial.update_no_show_failed', uniId: uni_id, signupId: signup_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update no-show status' });
  }
});

// ============================================================================
// PUBLIC PAGE MANAGEMENT
// ============================================================================

/**
 * Slugify a string for use as article slug
 */
function slugify(text, max = 100) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, max);
}

/**
 * GET /api/committee/:uni_id/page/config
 */
router.get('/:uni_id/page/config', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const [cfgRes, premRes] = await Promise.all([
      req.db.query(`SELECT * FROM universitypageconfig WHERE uni_id = $1`, [uni_id]),
      req.db.query(`SELECT is_premium FROM University WHERE uni_id = $1`, [uni_id]),
    ]);
    res.json({ config: cfgRes.rows[0] || null, is_premium: premRes.rows[0]?.is_premium || false });
  } catch (error) {
    logger.error('committee.page.fetch_config_failed', ctx(req, { event: 'committee.page.fetch_config_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch page config' });
  }
});

/**
 * PUT /api/committee/:uni_id/page/config
 */
router.put('/:uni_id/page/config', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const { hero_title, hero_subtitle, hero_image_url, hero_focal_x, hero_focal_y, about_text, accent_color, bg_color, card_color, text_color, discord_widget_url, left_sidebar_width, right_sidebar_width, social_links, teams_visibility, show_public_member_list } = req.body;
    const memberListEnabled = show_public_member_list === undefined ? true : Boolean(show_public_member_list);
    const focalX = hero_focal_x != null ? Math.max(0, Math.min(100, parseInt(hero_focal_x))) : 50;
    const focalY = hero_focal_y != null ? Math.max(0, Math.min(100, parseInt(hero_focal_y))) : 50;
    const result = await req.db.query(
      `INSERT INTO universitypageconfig (uni_id, hero_title, hero_subtitle, hero_image_url, hero_focal_x, hero_focal_y, about_text, accent_color, bg_color, card_color, text_color, discord_widget_url, left_sidebar_width, right_sidebar_width, social_links, teams_visibility, show_public_member_list)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       ON CONFLICT (uni_id) DO UPDATE SET
         hero_title = EXCLUDED.hero_title, hero_subtitle = EXCLUDED.hero_subtitle,
         hero_image_url = EXCLUDED.hero_image_url, hero_focal_x = EXCLUDED.hero_focal_x,
         hero_focal_y = EXCLUDED.hero_focal_y, about_text = EXCLUDED.about_text,
         accent_color = EXCLUDED.accent_color, bg_color = EXCLUDED.bg_color,
         card_color = EXCLUDED.card_color, text_color = EXCLUDED.text_color,
         discord_widget_url = EXCLUDED.discord_widget_url,
         left_sidebar_width = EXCLUDED.left_sidebar_width,
         right_sidebar_width = EXCLUDED.right_sidebar_width,
         social_links = EXCLUDED.social_links, teams_visibility = EXCLUDED.teams_visibility,
         show_public_member_list = EXCLUDED.show_public_member_list
       RETURNING *`,
      [uni_id, hero_title || null, hero_subtitle || null, hero_image_url || null, focalX, focalY, about_text || null,
       accent_color || null, bg_color || null, card_color || null, text_color || null,
       discord_widget_url || null,
       left_sidebar_width ? parseInt(left_sidebar_width) : 320,
       right_sidebar_width ? parseInt(right_sidebar_width) : 320,
       JSON.stringify(social_links || {}), JSON.stringify(teams_visibility || {}), memberListEnabled]
    );
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.UPDATE_PAGE_CONFIG, TARGET_TYPES.PAGE_CONFIG, parseInt(uni_id), {});
    res.json({ config: result.rows[0] });
  } catch (error) {
    logger.error('committee.page.update_config_failed', ctx(req, { event: 'committee.page.update_config_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update page config' });
  }
});

/**
 * GET /api/committee/:uni_id/page/sections
 */
router.get('/:uni_id/page/sections', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const result = await req.db.query(
      `SELECT * FROM universitypagesection WHERE uni_id = $1 ORDER BY position ASC`, [uni_id]
    );
    res.json({ sections: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch sections' });
  }
});

/**
 * PUT /api/committee/:uni_id/page/sections — Replace all sections in a transaction
 */
router.put('/:uni_id/page/sections', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { sections } = req.body;
  if (!Array.isArray(sections)) return res.status(400).json({ error: 'sections must be an array' });
  const client = await req.db.connect();
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    // Premium gate: section count limits for free universities
    const secPremRes = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
    if (!secPremRes.rows[0]?.is_premium) {
      const externalCount = sections.filter(s => (s.config?.audience || 'external') === 'external').length;
      const internalCount = sections.filter(s => (s.config?.audience || 'external') === 'internal').length;
      if (externalCount > 5) {
        return res.status(403).json({
          premium_required: true,
          message: 'Free universities can have up to 5 external (public) sections. Upgrade to premium to add more.',
        });
      }
      if (internalCount > 3) {
        return res.status(403).json({
          premium_required: true,
          message: 'Free universities can have up to 3 internal (members) sections. Upgrade to premium to add more.',
        });
      }
    }

    await client.query('BEGIN');
    await client.query(`DELETE FROM universitypagesection WHERE uni_id = $1`, [uni_id]);
    const inserted = [];
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i];

      // Sanitize user-editable text keys only — structured config (display_mode, ids, layout) untouched
      if (s.config) {
        if (s.config.title) s.config.title = sanitizeText(s.config.title);
        if (s.config.text) s.config.text = sanitizeText(s.config.text);
        if (s.config.body) s.config.body = sanitizeText(s.config.body);
        if (s.config.caption) s.config.caption = sanitizeText(s.config.caption);
      }

      const r = await client.query(
        `INSERT INTO universitypagesection (uni_id, section_type, position, is_visible, config)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [uni_id, s.section_type, i, s.is_visible !== false, JSON.stringify(s.config || {})]
      );
      inserted.push(r.rows[0]);
    }
    await client.query('COMMIT');
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.UPDATE_PAGE_SECTIONS, TARGET_TYPES.PAGE_SECTION, parseInt(uni_id), { count: inserted.length });
    res.json({ sections: inserted });
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('committee.page.update_sections_failed', ctx(req, { event: 'committee.page.update_sections_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update sections' });
  } finally {
    client.release();
  }
});

// ---- Achievements ----

router.get('/:uni_id/page/achievements', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const result = await req.db.query(
      `SELECT a.*, g.game_name, g.image_url AS game_image_url FROM universityachievement a
       LEFT JOIN game g ON a.game_id = g.game_id
       WHERE a.uni_id = $1 ORDER BY a.display_order ASC, a.achievement_id DESC`, [uni_id]
    );
    res.json({ achievements: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch achievements' });
  }
});

router.post('/:uni_id/page/achievements', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const { competition, game_id, season, placement, team_name, team_id, link_url, display_order, is_visible } = req.body;
    if (!competition || !placement) return res.status(400).json({ error: 'competition and placement are required' });
    const result = await req.db.query(
      `INSERT INTO universityachievement (uni_id, competition, game_id, season, placement, team_name, team_id, link_url, display_order, is_visible)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [uni_id, competition, game_id || null, season || null, placement, team_name || null,
       team_id || null, link_url || null, display_order || 0, is_visible !== false]
    );
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.CREATE_ACHIEVEMENT, TARGET_TYPES.ACHIEVEMENT, result.rows[0].achievement_id, { competition, placement });
    res.status(201).json({ achievement: result.rows[0] });
  } catch (error) {
    logger.error('committee.page.create_achievement_failed', ctx(req, { event: 'committee.page.create_achievement_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create achievement' });
  }
});

router.put('/:uni_id/page/achievements/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const { competition, game_id, season, placement, team_name, team_id, link_url, display_order, is_visible } = req.body;
    const result = await req.db.query(
      `UPDATE universityachievement SET competition=$1, game_id=$2, season=$3, placement=$4, team_name=$5,
       team_id=$6, link_url=$7, display_order=$8, is_visible=$9
       WHERE achievement_id=$10 AND uni_id=$11 RETURNING *`,
      [competition, game_id || null, season || null, placement, team_name || null,
       team_id || null, link_url || null, display_order ?? 0, is_visible !== false, id, uni_id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Achievement not found' });
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.UPDATE_ACHIEVEMENT, TARGET_TYPES.ACHIEVEMENT, parseInt(id), {});
    res.json({ achievement: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update achievement' });
  }
});

router.delete('/:uni_id/page/achievements/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    await req.db.query(`DELETE FROM universityachievement WHERE achievement_id=$1 AND uni_id=$2`, [id, uni_id]);
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.DELETE_ACHIEVEMENT, TARGET_TYPES.ACHIEVEMENT, parseInt(id), {});
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete achievement' });
  }
});

// ---- Events ----

router.get('/:uni_id/page/events', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const [eventsRes, trialsRes] = await Promise.all([
      req.db.query(
        `SELECT e.*, g.game_name, FALSE AS is_trial FROM universityevent e
         LEFT JOIN game g ON e.game_id = g.game_id
         WHERE e.uni_id = $1 ORDER BY e.event_date DESC`, [uni_id]
      ),
      req.db.query(
        `SELECT ts.trial_session_id AS event_id, ts.uni_id,
         COALESCE(g.game_name, 'Unknown') || ' Tryouts' AS title,
         ts.status, ts.created_at AS event_date, g.game_name, TRUE AS is_trial, ts.game_id
         FROM trialsession ts LEFT JOIN game g ON ts.game_id = g.game_id
         WHERE ts.uni_id = $1 AND ts.status = 'open' ORDER BY ts.created_at DESC`, [uni_id]
      ),
    ]);
    res.json({ events: eventsRes.rows, trial_events: trialsRes.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

router.post('/:uni_id/page/events', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const { title, description, event_date, end_date, location, game_id, event_type, link_url, is_visible, create_discord_event } = req.body;
    if (!title || !event_date) return res.status(400).json({ error: 'title and event_date are required' });

    // Premium gate: free universities limited to 3 events
    const uniPremRes = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
    if (!uniPremRes.rows[0]?.is_premium) {
      const evCountRes = await req.db.query('SELECT COUNT(*) FROM universityevent WHERE uni_id = $1', [uni_id]);
      if (parseInt(evCountRes.rows[0].count) >= 3) {
        return res.status(403).json({
          premium_required: true,
          message: 'Free universities can have up to 3 events. Upgrade to premium to add more.',
        });
      }
    }

    // Optionally create Discord scheduled event
    let discordEventId = null;
    if (create_discord_event) {
      try {
        const uniRow = await req.db.query('SELECT discord_guild_id FROM university WHERE uni_id = $1', [uni_id]);
        const guildId = uniRow.rows[0]?.discord_guild_id;
        if (guildId) {
          const guild = req.app.locals.discordBot?.client?.guilds?.cache?.get(guildId);
          if (guild) {
            const created = await guild.scheduledEvents.create({
              name: title,
              description: description || undefined,
              scheduledStartTime: new Date(event_date),
              scheduledEndTime: end_date ? new Date(end_date) : undefined,
              entityType: 3, // EXTERNAL
              entityMetadata: { location: location || 'TBA' },
              privacyLevel: 2, // GUILD_ONLY
            });
            discordEventId = created.id;
          }
        }
      } catch (discordErr) {
        console.warn('[committee] Failed to create Discord event:', discordErr.message);
      }
    }

    const result = await req.db.query(
      `INSERT INTO universityevent (uni_id, title, description, event_date, end_date, location, game_id, event_type, link_url, is_visible, created_by, discord_event_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
      [uni_id, title, description || null, event_date, end_date || null, location || null,
       game_id || null, event_type || 'event', link_url || null, is_visible !== false, req.session.userId, discordEventId]
    );
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.CREATE_EVENT, TARGET_TYPES.EVENT, result.rows[0].event_id, { title });
    res.status(201).json({ event: result.rows[0] });
  } catch (error) {
    logger.error('committee.page.create_event_failed', ctx(req, { event: 'committee.page.create_event_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create event' });
  }
});

router.put('/:uni_id/page/events/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const { title, description, event_date, end_date, location, game_id, event_type, link_url, is_visible, discord_event_sync } = req.body;

    // Optionally sync to Discord scheduled event
    if (discord_event_sync) {
      try {
        const evRow = await req.db.query(
          'SELECT discord_event_id FROM universityevent WHERE event_id = $1 AND uni_id = $2',
          [id, uni_id]
        );
        const discordEventId = evRow.rows[0]?.discord_event_id;
        if (discordEventId) {
          const uniRow = await req.db.query('SELECT discord_guild_id FROM university WHERE uni_id = $1', [uni_id]);
          const guildId = uniRow.rows[0]?.discord_guild_id;
          if (guildId) {
            const guild = req.app.locals.discordBot?.client?.guilds?.cache?.get(guildId);
            if (guild) {
              await guild.scheduledEvents.edit(discordEventId, {
                name: title,
                description: description || undefined,
                scheduledStartTime: new Date(event_date),
                scheduledEndTime: end_date ? new Date(end_date) : undefined,
                entityMetadata: { location: location || 'TBA' },
              }).catch(err => console.warn('[committee] Discord event edit failed:', err.message));
            }
          }
        }
      } catch (discordErr) {
        console.warn('[committee] Failed to sync Discord event:', discordErr.message);
      }
    }

    const result = await req.db.query(
      `UPDATE universityevent SET title=$1, description=$2, event_date=$3, end_date=$4, location=$5,
       game_id=$6, event_type=$7, link_url=$8, is_visible=$9, discord_event_sync=$10
       WHERE event_id=$11 AND uni_id=$12 RETURNING *`,
      [title, description || null, event_date, end_date || null, location || null,
       game_id || null, event_type || 'event', link_url || null, is_visible !== false,
       discord_event_sync === true, id, uni_id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Event not found' });
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.UPDATE_EVENT, TARGET_TYPES.EVENT, parseInt(id), {});
    res.json({ event: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update event' });
  }
});

router.delete('/:uni_id/page/events/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    await req.db.query(`DELETE FROM universityevent WHERE event_id=$1 AND uni_id=$2`, [id, uni_id]);
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.DELETE_EVENT, TARGET_TYPES.EVENT, parseInt(id), {});
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete event' });
  }
});

// ---- Articles ----

router.get('/:uni_id/page/articles', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const result = await req.db.query(
      `SELECT a.article_id, a.uni_id, a.title, a.slug, a.cover_image_url, a.author_id,
       u.display_name AS author_name, a.is_published, a.published_at, a.created_at, a.updated_at
       FROM universityarticle a LEFT JOIN "User" u ON a.author_id = u.user_id
       WHERE a.uni_id = $1 ORDER BY a.created_at DESC`, [uni_id]
    );
    res.json({ articles: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch articles' });
  }
});

router.get('/:uni_id/page/articles/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const result = await req.db.query(
      `SELECT a.*, u.display_name AS author_name FROM universityarticle a
       LEFT JOIN "User" u ON a.author_id = u.user_id
       WHERE a.article_id = $1 AND a.uni_id = $2`, [id, uni_id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Article not found' });
    res.json({ article: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch article' });
  }
});

router.post('/:uni_id/page/articles', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const { title, cover_image_url, is_published } = req.body;
    const content = req.body.content !== undefined ? sanitizeText(req.body.content) : undefined;
    if (!title) return res.status(400).json({ error: 'title is required' });
    let baseSlug = slugify(title);
    let slug = baseSlug;
    let suffix = 2;
    while (true) {
      const existing = await req.db.query(
        `SELECT 1 FROM universityarticle WHERE uni_id=$1 AND slug=$2`, [uni_id, slug]
      );
      if (!existing.rows.length) break;
      slug = `${baseSlug}-${suffix++}`;
    }
    const published_at = is_published ? new Date().toISOString() : null;
    const result = await req.db.query(
      `INSERT INTO universityarticle (uni_id, title, slug, content, cover_image_url, author_id, is_published, published_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [uni_id, title, slug, content || null, cover_image_url || null,
       req.session.userId, is_published || false, published_at]
    );
    const actionType = is_published ? ACTION_TYPES.PUBLISH_ARTICLE : ACTION_TYPES.CREATE_ARTICLE;
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      actionType, TARGET_TYPES.ARTICLE, result.rows[0].article_id, { title, slug });
    res.status(201).json({ article: result.rows[0] });
  } catch (error) {
    logger.error('committee.page.create_article_failed', ctx(req, { event: 'committee.page.create_article_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create article' });
  }
});

router.put('/:uni_id/page/articles/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const { title, cover_image_url, is_published } = req.body;
    const content = req.body.content !== undefined ? sanitizeText(req.body.content) : undefined;
    const current = await req.db.query(
      `SELECT is_published, published_at FROM universityarticle WHERE article_id=$1 AND uni_id=$2`, [id, uni_id]
    );
    if (!current.rows[0]) return res.status(404).json({ error: 'Article not found' });
    const wasPublished = current.rows[0].is_published;
    const isNowPublished = is_published !== undefined ? is_published : wasPublished;
    const published_at = (isNowPublished && !wasPublished) ? new Date().toISOString() : current.rows[0].published_at;
    const result = await req.db.query(
      `UPDATE universityarticle SET title=$1, content=$2, cover_image_url=$3, is_published=$4, published_at=$5
       WHERE article_id=$6 AND uni_id=$7 RETURNING *`,
      [title, content || null, cover_image_url || null, isNowPublished, published_at, id, uni_id]
    );
    const actionType = (isNowPublished && !wasPublished) ? ACTION_TYPES.PUBLISH_ARTICLE : ACTION_TYPES.UPDATE_ARTICLE;
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      actionType, TARGET_TYPES.ARTICLE, parseInt(id), {});
    res.json({ article: result.rows[0] });
  } catch (error) {
    logger.error('committee.page.update_article_failed', ctx(req, { event: 'committee.page.update_article_failed', uniId: uni_id, articleId: id, error: error.message }));
    res.status(500).json({ error: 'Failed to update article' });
  }
});

router.patch('/:uni_id/page/articles/:id/publish', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    const { is_published } = req.body;
    const current = await req.db.query(
      `SELECT is_published, published_at FROM universityarticle WHERE article_id=$1 AND uni_id=$2`, [id, uni_id]
    );
    if (!current.rows[0]) return res.status(404).json({ error: 'Article not found' });
    const wasPublished = current.rows[0].is_published;
    const published_at = (is_published && !wasPublished) ? new Date().toISOString() : current.rows[0].published_at;
    const result = await req.db.query(
      `UPDATE universityarticle SET is_published=$1, published_at=$2 WHERE article_id=$3 AND uni_id=$4 RETURNING *`,
      [is_published, published_at, id, uni_id]
    );
    const actionType = (is_published && !wasPublished) ? ACTION_TYPES.PUBLISH_ARTICLE : ACTION_TYPES.UPDATE_ARTICLE;
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      actionType, TARGET_TYPES.ARTICLE, parseInt(id), {});
    res.json({ article: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update publish status' });
  }
});

router.delete('/:uni_id/page/articles/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    await req.db.query(`DELETE FROM universityarticle WHERE article_id=$1 AND uni_id=$2`, [id, uni_id]);
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.DELETE_ARTICLE, TARGET_TYPES.ARTICLE, parseInt(id), {});
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete article' });
  }
});

/**
 * POST /api/committee/:uni_id/page/upload-image
 * Upload an image for use on the university page.
 * Returns { url: '/public/uploads/filename.ext' }
 */
router.post('/:uni_id/page/upload-image', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;

  imageUpload.single('image')(req, res, async (err) => {
    if (err) {
      logger.warn('page.upload_image.rejected', ctx(req, { event: 'page.upload_image.rejected', uni_id, reason: err.message }));
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      logger.warn('page.upload_image.no_file', ctx(req, { event: 'page.upload_image.no_file', uni_id }));
      return res.status(400).json({ error: 'No file uploaded' });
    }
    try {
      const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
      if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
      logger.info('page.upload_image.success', ctx(req, { event: 'page.upload_image.success', uni_id, filename: req.file.filename }));
      res.json({ url: `/public/uploads/${req.file.filename}` });
    } catch (error) {
      logger.error('page.upload_image.failed', ctx(req, { event: 'page.upload_image.failed', uni_id, error: error.message }));
      res.status(500).json({ error: 'Upload failed' });
    }
  });
});

// ============================================================================
// Welfare Tickets
// ============================================================================

/**
 * Generate a human-readable welfare ticket reference e.g. WLF-2026-001
 */
async function generateTicketRef(db) {
  const year = new Date().getFullYear();
  const seq = await db.query(`SELECT nextval('welfare_ticket_ref_seq') AS n`);
  const n = String(seq.rows[0].n).padStart(3, '0');
  return `WLF-${year}-${n}`;
}

/**
 * GET /api/committee/:uni_id/welfare-tickets
 */
router.get('/:uni_id/welfare-tickets', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  const { status, category, page = '1', limit = '25' } = req.query;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  const uniRow = await req.db.query('SELECT is_premium, welfare_forum_channel_id FROM University WHERE uni_id = $1', [uni_id]);
  const uniIsPremium = uniRow.rows[0]?.is_premium || false;
  const welfareForumChannelId = uniRow.rows[0]?.welfare_forum_channel_id || null;

  const conditions = [`wt.uni_id = $1`];
  const params = [uni_id];

  if (status) {
    params.push(status);
    conditions.push(`wt.status = $${params.length}`);
  }
  if (category) {
    params.push(category);
    conditions.push(`wt.category = $${params.length}`);
  }

  const where = conditions.join(' AND ');
  const offset = (parseInt(page) - 1) * parseInt(limit);

  try {
    const countRes = await req.db.query(`SELECT COUNT(*) FROM welfare_ticket wt WHERE ${where}`, params);
    const total = parseInt(countRes.rows[0].count);

    const paramsCopy = [...params];
    paramsCopy.push(parseInt(limit), offset);

    const result = await req.db.query(
      `SELECT
         wt.ticket_id, wt.ticket_ref, wt.subject, wt.description, wt.category, wt.urgency,
         wt.status, wt.is_anonymous, wt.created_at, wt.updated_at, wt.resolved_at,
         wt.discord_thread_id,
         subj.user_id AS subject_user_id, subj.username AS subject_username, subj.display_name AS subject_display_name,
         CASE WHEN wt.is_anonymous = FALSE THEN rep.user_id      ELSE NULL END AS reporter_id,
         CASE WHEN wt.is_anonymous = FALSE THEN rep.username     ELSE NULL END AS reporter_username,
         CASE WHEN wt.is_anonymous = FALSE THEN rep.display_name ELSE NULL END AS reporter_display_name,
         asgn.user_id AS assigned_to, asgn.display_name AS assigned_display_name
       FROM welfare_ticket wt
       LEFT JOIN "User" subj ON subj.user_id = wt.subject_user_id
       LEFT JOIN "User" rep  ON rep.user_id  = wt.reporter_id
       LEFT JOIN "User" asgn ON asgn.user_id = wt.assigned_to
       WHERE ${where}
       ORDER BY
         CASE wt.urgency WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END ASC,
         wt.created_at DESC
       LIMIT $${paramsCopy.length - 1} OFFSET $${paramsCopy.length}`,
      paramsCopy
    );

    res.json({
      tickets: result.rows,
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      uni_is_premium: uniIsPremium,
      welfare_forum_channel_id: welfareForumChannelId,
    });
  } catch (error) {
    logger.error('committee.welfare.fetch_tickets_failed', ctx(req, { event: 'committee.welfare.fetch_tickets_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch welfare tickets' });
  }
});

/**
 * POST /api/committee/:uni_id/welfare-tickets
 */
router.post('/:uni_id/welfare-tickets', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  const welfareUniRes = await req.db.query(
    'SELECT is_premium, welfare_forum_channel_id, discord_guild_id, committee_guild_id FROM University WHERE uni_id = $1',
    [uni_id]
  );
  const uniIsPremium = welfareUniRes.rows[0]?.is_premium || false;
  const welfareForumChannelId = welfareUniRes.rows[0]?.welfare_forum_channel_id || null;
  // Prefer committee guild (private) over main guild for welfare threads
  const guildId = welfareUniRes.rows[0]?.committee_guild_id || welfareUniRes.rows[0]?.discord_guild_id || null;

  const { subject, category, urgency = 'medium', subject_username } = req.body;
  const description = req.body.description !== undefined ? sanitizeText(req.body.description) : undefined;

  if (!subject || typeof subject !== 'string' || subject.trim().length === 0 || subject.length > 200) {
    return res.status(400).json({ error: 'subject is required and must be 200 characters or fewer' });
  }
  if (!description || typeof description !== 'string' || description.trim().length === 0) {
    return res.status(400).json({ error: 'description is required' });
  }
  const VALID_CATS = ['mental_health', 'conflict', 'attendance', 'academic', 'other'];
  if (!category || !VALID_CATS.includes(category)) {
    return res.status(400).json({ error: 'Invalid category' });
  }
  const VALID_URGENCY = ['low', 'medium', 'high'];
  if (!VALID_URGENCY.includes(urgency)) {
    return res.status(400).json({ error: 'Invalid urgency' });
  }

  try {
    let subjectUserId = null;
    if (subject_username) {
      const userRes = await req.db.query(
        `SELECT user_id FROM "User" WHERE username = $1 AND uni_id = $2 LIMIT 1`,
        [subject_username.trim(), uni_id]
      );
      if (!userRes.rows.length) {
        return res.status(400).json({ error: 'Member not found in this university' });
      }
      subjectUserId = userRes.rows[0].user_id;
    }

    const ticketRef = await generateTicketRef(req.db);
    const result = await req.db.query(
      `INSERT INTO welfare_ticket (ticket_ref, uni_id, subject, description, category, urgency, reporter_id, subject_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [ticketRef, uni_id, subject.trim(), description.trim(), category, urgency, req.session.userId, subjectUserId]
    );
    const ticket = result.rows[0];

    // If premium + forum channel configured, create a Discord forum thread (fire-and-forget)
    if (uniIsPremium && welfareForumChannelId && guildId) {
      (async () => {
        try {
          const botClient = req.app.locals.discordBot?.client;
          const guild = botClient?.guilds?.cache?.get(guildId);
          if (!guild) return;
          const forumChannel = await guild.channels.fetch(welfareForumChannelId).catch(() => null);
          if (!forumChannel || !forumChannel.threads) return;

          const URGENCY_EMOJI = { high: '[HIGH]', medium: '[MED]', low: '[LOW]' };
          const threadName = `${URGENCY_EMOJI[urgency] || ''} [${ticketRef}] ${subject.trim()}`.slice(0, 100);
          const threadContent = `**Welfare Ticket ${ticketRef}**\n**Category:** ${category}\n**Urgency:** ${urgency}\n\n${description.trim()}`;

          const thread = await forumChannel.threads.create({
            name: threadName,
            message: { content: threadContent },
            reason: `Welfare ticket ${ticketRef} created via platform`,
          });

          await req.db.query(
            'UPDATE welfare_ticket SET discord_thread_id = $1 WHERE ticket_id = $2',
            [thread.id, ticket.ticket_id]
          );
        } catch (err) {
          console.warn(`[WelfareTicket] Discord thread creation failed for ${ticketRef}:`, err.message);
        }
      })();
    }

    // Discord audit log (fire-and-forget)
    sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, uni_id,
      welfareAuditEmbed('Ticket Created', { ref: ticketRef, subject: subject.trim(), detail: `Urgency: ${urgency} | Category: ${category}` })
    );

    // Notify all committee members with manage_welfare permission (fire-and-forget)
    (async () => {
      try {
        const welfareManagers = await req.db.query(
          `SELECT DISTINCT ucr.user_id
           FROM usercommitteerole ucr
           JOIN committeerole cr ON ucr.role_id = cr.role_id
           JOIN committeerolespermission crp ON crp.role_id = cr.role_id
           WHERE cr.uni_id = $1 AND ucr.is_active = TRUE
             AND crp.permission_key = 'manage_welfare'
             AND ucr.user_id != $2`,
          [parseInt(uni_id), req.session.userId]
        );
        for (const { user_id } of welfareManagers.rows) {
          await req.db.query(
            `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
             VALUES ($1, $2, 'welfare_ticket_assigned', $3, $4, $5)`,
            [user_id, parseInt(uni_id),
             `New welfare ticket`,
             `Ticket ${ticketRef}: "${subject.trim()}" — ${urgency} urgency.`,
             '/dashboard']
          );
          sendPushToUser(req.db, user_id, {
            title: `New welfare ticket`,
            body: `${ticketRef}: "${subject.trim()}" — ${urgency} urgency.`,
            url: '/dashboard',
          }, 'welfare_ticket_assigned');
        }
      } catch (_) { /* ignore */ }
    })();

    logger.info('committee.welfare.ticket_created', ctx(req, { event: 'committee.welfare.ticket_created', uniId: uni_id, ticketId: ticket.ticket_id }));
    res.status(201).json({ ticket });
  } catch (error) {
    logger.error('committee.welfare.create_ticket_failed', ctx(req, { event: 'committee.welfare.create_ticket_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create welfare ticket' });
  }
});

/**
 * POST /api/committee/:uni_id/welfare-tickets/import-discord
 * Premium: imports threads from the configured Discord forum channel
 */
router.post('/:uni_id/welfare-tickets/import-discord', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  const uniRes = await req.db.query(
    'SELECT is_premium, welfare_forum_channel_id, discord_guild_id, committee_guild_id FROM University WHERE uni_id = $1',
    [uni_id]
  );
  const uni = uniRes.rows[0];
  if (!uni?.is_premium) {
    return res.status(403).json({ premium_required: true, error: 'Discord forum import requires a premium university account' });
  }
  if (!uni.welfare_forum_channel_id) {
    return res.status(400).json({ error: 'No welfare forum channel configured. Set one in Discord Settings.' });
  }
  // Use committee guild if set, otherwise fall back to main guild
  const effectiveGuildId = uni.committee_guild_id || uni.discord_guild_id;
  if (!effectiveGuildId) {
    return res.status(400).json({ error: 'No Discord server configured.' });
  }

  try {
    const botClient = req.app.locals.discordBot?.client;
    const guild = botClient?.guilds?.cache?.get(effectiveGuildId);
    if (!guild) {
      return res.status(503).json({ error: 'Discord bot is not connected to this server.' });
    }
    const forumChannel = await guild.channels.fetch(uni.welfare_forum_channel_id).catch(() => null);
    if (!forumChannel || !forumChannel.threads) {
      return res.status(400).json({ error: 'The configured channel is not a valid forum channel.' });
    }

    // Fetch threads — forum channels and text channels with threads are both supported
    let threads = [];
    if (forumChannel.threads) {
      // Forum channel or text channel with threads
      let activeError = null;
      let archivedError = null;

      const active = await forumChannel.threads.fetchActive().catch(err => { activeError = err; return null; });
      if (active) threads.push(...active.threads.values());

      // Also fetch archived threads (up to 100)
      const archived = await forumChannel.threads.fetchArchived({ limit: 100 }).catch(err => { archivedError = err; return null; });
      if (archived) threads.push(...archived.threads.values());

      if (!active && !archived) {
        const errMsg = activeError?.message || archivedError?.message || 'Unknown error';
        return res.status(503).json({ error: `Failed to fetch threads from Discord: ${errMsg}. Check the bot has View Channel and Read Message History permissions in the forum.` });
      }
    } else {
      return res.status(400).json({ error: 'The configured channel does not support threads or is not a forum channel.' });
    }

    // Deduplicate (a thread might appear in both active and archived briefly)
    const seen = new Set();
    threads = threads.filter(t => { if (seen.has(t.id)) return false; seen.add(t.id); return true; });

    if (threads.length === 0) {
      return res.json({ imported: 0, skipped: 0, errors: [], debug: 'No threads found in the configured forum channel. Ensure the bot has View Channel and Read Message History permissions, and that the channel contains posts.' });
    }

    // Find which thread IDs are already imported
    const threadIds = threads.map(t => t.id).filter(Boolean);
    const existingRes = threadIds.length
      ? await req.db.query(
          `SELECT discord_thread_id FROM welfare_ticket WHERE discord_thread_id = ANY($1::text[]) AND uni_id = $2`,
          [threadIds, uni_id]
        )
      : { rows: [] };
    const alreadyImported = new Set(existingRes.rows.map(r => r.discord_thread_id));

    let imported = 0;
    const errors = [];

    for (const thread of threads) {
      if (alreadyImported.has(thread.id)) continue;

      try {
        // Use fetchStarterMessage for forum posts (more reliable than messages.fetch)
        let description = '(No message content — imported from Discord)';
        const starterMsg = await thread.fetchStarterMessage({ cache: false }).catch(() => null);
        if (starterMsg?.content) {
          description = starterMsg.content.slice(0, 2000);
        } else {
          // Fallback: fetch oldest message manually
          const msgs = await thread.messages.fetch({ limit: 1, after: '0' }).catch(() => null);
          const firstMsg = msgs ? [...msgs.values()][0] : null;
          if (firstMsg?.content) description = firstMsg.content.slice(0, 2000);
        }
        const subject = thread.name.slice(0, 200) || '(Untitled thread)';

        const ticketRef = await generateTicketRef(req.db);
        await req.db.query(
          `INSERT INTO welfare_ticket (ticket_ref, uni_id, subject, description, category, urgency, reporter_id, discord_thread_id)
           VALUES ($1, $2, $3, $4, 'other', 'medium', $5, $6)`,
          [ticketRef, uni_id, subject, description, req.session.userId, thread.id]
        );
        imported++;
      } catch (err) {
        logger.warn('committee.welfare.import_thread_failed', ctx(req, { event: 'committee.welfare.import_thread_failed', threadId: thread.id, threadName: thread.name, error: err.message }));
        errors.push(thread.name);
      }
    }

    res.json({ imported, skipped: alreadyImported.size, errors, total_found: threads.length });
  } catch (error) {
    logger.error('committee.welfare.import_discord_failed', ctx(req, { event: 'committee.welfare.import_discord_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to import from Discord' });
  }
});

/**
 * PATCH /api/committee/:uni_id/welfare-tickets/:ticket_id
 */
router.patch('/:uni_id/welfare-tickets/:ticket_id', validate(UniTicketParams, 'params'), validate(WelfareUpdateBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  const { status, urgency, assigned_to } = req.body;

  try {
    const isResolving = status === 'resolved' || status === 'closed';
    const result = await req.db.query(
      `UPDATE welfare_ticket
       SET status      = COALESCE($1, status),
           urgency     = COALESCE($2, urgency),
           assigned_to = CASE WHEN $3::integer IS NOT NULL THEN $3::integer ELSE assigned_to END,
           resolved_by  = CASE WHEN $4 THEN $5 ELSE resolved_by END,
           resolved_at  = CASE WHEN $4 THEN NOW() ELSE resolved_at END,
           updated_at   = NOW()
       WHERE ticket_id = $6 AND uni_id = $7
       RETURNING *`,
      [status || null, urgency || null, assigned_to || null, isResolving, req.session.userId, ticket_id, uni_id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Ticket not found' });

    // Log activity for explicit changes (fire-and-forget)
    (async () => {
      try {
        if (status) {
          await req.db.query(
            `INSERT INTO welfare_ticket_activity (ticket_id, user_id, type, content) VALUES ($1, $2, 'status_change', $3)`,
            [ticket_id, req.session.userId, status]
          );
        }
        if (assigned_to) {
          const u = await req.db.query(
            'SELECT display_name, username FROM "User" WHERE user_id = $1',
            [parseInt(assigned_to)]
          );
          const name = u.rows[0]?.display_name || u.rows[0]?.username || 'a member';
          await req.db.query(
            `INSERT INTO welfare_ticket_activity (ticket_id, user_id, type, content) VALUES ($1, $2, 'assigned', $3)`,
            [ticket_id, req.session.userId, name]
          );
        }
      } catch (_) { /* ignore */ }
    })();

    // Discord audit log for status/assignment changes (fire-and-forget)
    {
      const t = result.rows[0];
      if (status) {
        sendDiscordAuditLog(req.db, req.app.locals.discordBot?.client, uni_id,
          welfareAuditEmbed('Status Updated', { ref: t.ticket_ref, subject: t.subject, detail: status.replace('_', ' ') })
        );
      }
    }

    if (status) {
      logger.info('committee.welfare.ticket_status_updated', ctx(req, { event: 'committee.welfare.ticket_status_updated', uniId: uni_id, ticketId: ticket_id, status }));
    }
    if (assigned_to) {
      logger.info('committee.welfare.ticket_assigned', ctx(req, { event: 'committee.welfare.ticket_assigned', uniId: uni_id, ticketId: ticket_id, assigneeId: parseInt(assigned_to) }));
    }

    if (assigned_to) {
      const ticketRef = result.rows[0].ticket_ref;
      const ticketSubject = result.rows[0].subject;
      const assigneeId = parseInt(assigned_to);
      (async () => {
        try {
          const u = await req.db.query(
            'SELECT display_name, username FROM "User" WHERE user_id = $1',
            [assigneeId]
          );
          const assigneeName = u.rows[0]?.display_name || u.rows[0]?.username || 'Committee Member';
          sendEmailIfPreferred(req.db, assigneeId, 'welfare_ticket_assigned', () =>
            buildWelfareAssignedEmail({ ticketRef, assigneeName })
          );
          await req.db.query(
            `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
             VALUES ($1, $2, 'welfare_ticket_assigned', $3, $4, $5)`,
            [assigneeId, parseInt(uni_id),
             `Welfare ticket assigned to you`,
             `Ticket ${ticketRef}: "${ticketSubject}" has been assigned to you.`,
             '/dashboard']
          );
          sendPushToUser(req.db, assigneeId, {
            title: `Welfare ticket assigned`,
            body: `Ticket ${ticketRef}: "${ticketSubject}" has been assigned to you.`,
            url: '/dashboard',
          }, 'welfare_ticket_assigned');
        } catch (_) { /* ignore */ }
      })();
    }

    res.json({ ticket: result.rows[0] });
  } catch (error) {
    logger.error('committee.welfare.update_ticket_failed', ctx(req, { event: 'committee.welfare.update_ticket_failed', uniId: uni_id, ticketId: ticket_id, error: error.message }));
    res.status(500).json({ error: 'Failed to update welfare ticket' });
  }
});

/**
 * GET /api/committee/:uni_id/welfare-tickets/:ticket_id/activity
 */
router.get('/:uni_id/welfare-tickets/:ticket_id/activity', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  try {
    const result = await req.db.query(
      `SELECT a.activity_id, a.type, a.content, a.created_at,
              u.display_name AS user_display_name, u.username AS user_username
       FROM welfare_ticket_activity a
       LEFT JOIN "User" u ON a.user_id = u.user_id
       JOIN welfare_ticket t ON a.ticket_id = t.ticket_id
       WHERE a.ticket_id = $1 AND t.uni_id = $2
       ORDER BY a.created_at ASC`,
      [ticket_id, uni_id]
    );
    res.json({ activity: result.rows });
  } catch (error) {
    logger.error('committee.welfare.fetch_activity_failed', ctx(req, { event: 'committee.welfare.fetch_activity_failed', uniId: uni_id, ticketId: ticket_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch activity' });
  }
});

/**
 * POST /api/committee/:uni_id/welfare-tickets/:ticket_id/notes
 */
router.post('/:uni_id/welfare-tickets/:ticket_id/notes', validate(UniTicketParams, 'params'), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, ticket_id } = req.params;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_welfare');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  const content = sanitizeText(String(req.body.content || '').trim());
  if (!content) return res.status(400).json({ error: 'Note content is required' });
  if (content.length > 2000) return res.status(400).json({ error: 'Note too long (max 2000 characters)' });

  try {
    const ticketCheck = await req.db.query(
      'SELECT ticket_id FROM welfare_ticket WHERE ticket_id = $1 AND uni_id = $2',
      [ticket_id, uni_id]
    );
    if (!ticketCheck.rows.length) return res.status(404).json({ error: 'Ticket not found' });

    const actResult = await req.db.query(
      `INSERT INTO welfare_ticket_activity (ticket_id, user_id, type, content)
       VALUES ($1, $2, 'note', $3) RETURNING *`,
      [ticket_id, req.session.userId, content]
    );
    await req.db.query('UPDATE welfare_ticket SET updated_at = NOW() WHERE ticket_id = $1', [ticket_id]);

    const userRes = await req.db.query(
      'SELECT display_name, username FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    res.json({
      activity: {
        ...actResult.rows[0],
        user_display_name: userRes.rows[0]?.display_name || userRes.rows[0]?.username || 'Staff',
        user_username: userRes.rows[0]?.username || null,
      },
    });
  } catch (error) {
    logger.error('committee.welfare.add_note_failed', ctx(req, { event: 'committee.welfare.add_note_failed', uniId: uni_id, ticketId: ticket_id, error: error.message }));
    res.status(500).json({ error: 'Failed to add note' });
  }
});

// ---- Discord Team Role Sync (premium) ----

/**
 * GET  /:uni_id/teams/:team_id/discord-role — get current mapping
 * PUT  /:uni_id/teams/:team_id/discord-role — set discord_role_id (premium)
 * DELETE /:uni_id/teams/:team_id/discord-role — clear mapping
 */
router.get('/:uni_id/teams/:team_id/discord-role', async (req, res) => {
  const { uni_id, team_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const result = await req.db.query(
      'SELECT team_id, team_name, discord_role_id FROM Team WHERE team_id = $1 AND uni_id = $2',
      [team_id, uni_id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Team not found' });
    res.json({ team: result.rows[0] });
  } catch (error) {
    logger.error('committee.teams.fetch_discord_role_failed', ctx(req, { event: 'committee.teams.fetch_discord_role_failed', uniId: uni_id, teamId: team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to fetch team discord role' });
  }
});

router.put('/:uni_id/teams/:team_id/discord-role', validate(UniTeamParams, 'params'), validate(DiscordRoleBody), async (req, res) => {
  const { uni_id, team_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    const uniPremSync = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
    if (!uniPremSync.rows[0]?.is_premium) {
      return res.status(403).json({ premium_required: true, error: 'Discord team role sync requires a premium university account' });
    }

    const { discord_role_id } = req.body;

    const teamCheck = await req.db.query(
      'SELECT team_id FROM Team WHERE team_id = $1 AND uni_id = $2',
      [team_id, uni_id]
    );
    if (!teamCheck.rows.length) return res.status(404).json({ error: 'Team not found' });

    await req.db.query(
      'UPDATE Team SET discord_role_id = $1 WHERE team_id = $2',
      [String(discord_role_id).trim().slice(0, 100), team_id]
    );

    // Immediately sync all current members for this team
    try {
      const memberSync = req.app.locals.discordBot?.getFeature?.('memberSync');
      if (memberSync?.syncTeamRoles) {
        await memberSync.syncTeamRoles(parseInt(uni_id), parseInt(team_id));
      }
    } catch (syncErr) {
      console.warn('[committee] Team role sync on set:', syncErr.message);
    }

    res.json({ success: true });
  } catch (error) {
    logger.error('committee.teams.set_discord_role_failed', ctx(req, { event: 'committee.teams.set_discord_role_failed', uniId: uni_id, teamId: team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to set team discord role' });
  }
});

router.delete('/:uni_id/teams/:team_id/discord-role', async (req, res) => {
  const { uni_id, team_id } = req.params;
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const canManage = await hasPermission(req.db, req.session.userId, parseInt(uni_id), 'manage_teams');
    if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

    await req.db.query('UPDATE Team SET discord_role_id = NULL WHERE team_id = $1 AND uni_id = $2', [team_id, uni_id]);
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.teams.clear_discord_role_failed', ctx(req, { event: 'committee.teams.clear_discord_role_failed', uniId: uni_id, teamId: team_id, error: error.message }));
    res.status(500).json({ error: 'Failed to clear team discord role' });
  }
});

// ─── Team Categories ──────────────────────────────────────────────────────────

/**
 * GET /api/committee/:uni_id/team-categories
 * List all categories for the university, each with their assigned teams.
 */
router.get('/:uni_id/team-categories', async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  const uni_id = parseInt(req.params.uni_id, 10);
  if (isNaN(uni_id)) return res.status(400).json({ error: 'Invalid university id' });

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  try {
    const catRes = await req.db.query(
      `SELECT tc.category_id, tc.name, tc.display_order,
              tc.game_id, cg.game_name AS scoped_game_name, cg.image_url AS scoped_game_image,
              COALESCE(
                JSON_AGG(
                  JSON_BUILD_OBJECT(
                    'team_id', t.team_id,
                    'team_name', t.team_name,
                    'game_name', g.game_name,
                    'game_image_url', g.image_url,
                    'category_rank', t.category_rank
                  ) ORDER BY COALESCE(t.category_rank, 9999), t.team_name
                ) FILTER (WHERE t.team_id IS NOT NULL),
                '[]'
              ) AS teams
       FROM team_category tc
       LEFT JOIN game cg ON cg.game_id = tc.game_id
       LEFT JOIN team t ON t.category_id = tc.category_id
       LEFT JOIN game g ON g.game_id = t.game_id
       WHERE tc.uni_id = $1
       GROUP BY tc.category_id, tc.name, tc.display_order, tc.game_id, cg.game_name, cg.image_url
       ORDER BY tc.display_order, tc.name`,
      [uni_id]
    );
    res.json({ categories: catRes.rows });
  } catch (err) {
    logger.error('committee.team_category.fetch_failed', ctx(req, { event: 'committee.team_category.fetch_failed', uniId: uni_id, error: err.message }));
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

/**
 * POST /api/committee/:uni_id/team-categories
 * Create a new category.
 */
router.post('/:uni_id/team-categories', validate(UniIdParams, 'params'), validate(TeamCategoryBody), async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  const { name, game_id } = req.body;

  try {
    const countRes = await req.db.query(
      'SELECT COUNT(*) FROM team_category WHERE uni_id = $1',
      [uni_id]
    );
    const displayOrder = parseInt(countRes.rows[0].count, 10);

    const result = await req.db.query(
      `INSERT INTO team_category (uni_id, name, display_order, game_id)
       VALUES ($1, $2, $3, $4)
       RETURNING category_id, name, display_order, game_id`,
      [uni_id, name, displayOrder, game_id]
    );
    logger.info('committee.team_category.created', ctx(req, { event: 'committee.team_category.created', uniId: uni_id, categoryId: result.rows[0].category_id, name }));
    res.json({ category: { ...result.rows[0], teams: [] } });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'A category with that name already exists for this scope' });
    logger.error('committee.team_category.create_failed', ctx(req, { event: 'committee.team_category.create_failed', uniId: uni_id, name, error: err.message }));
    res.status(500).json({ error: 'Failed to create category' });
  }
});

/**
 * PUT /api/committee/:uni_id/team-categories/:category_id
 * Rename or reorder a category.
 */
router.put('/:uni_id/team-categories/:category_id', validate(z.object({ uni_id: z.coerce.number().int().positive(), category_id: z.coerce.number().int().positive() }), 'params'), validate(TeamCategoryUpdateBody), async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, category_id } = req.params;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  const { name, display_order } = req.body;

  try {
    const updates = [];
    const values = [];
    let p = 1;
    if (name !== undefined) { updates.push(`name = $${p++}`); values.push(String(name).trim()); }
    if (display_order !== undefined) { updates.push(`display_order = $${p++}`); values.push(parseInt(display_order, 10)); }
    if (updates.length === 0) return res.status(400).json({ error: 'Nothing to update' });

    values.push(category_id, uni_id);
    const result = await req.db.query(
      `UPDATE team_category SET ${updates.join(', ')}
       WHERE category_id = $${p++} AND uni_id = $${p}
       RETURNING category_id, name, display_order`,
      values
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Category not found' });
    logger.info('committee.team_category.updated', ctx(req, { event: 'committee.team_category.updated', uniId: uni_id, categoryId: category_id }));
    res.json({ category: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'A category with that name already exists' });
    logger.error('committee.team_category.update_failed', ctx(req, { event: 'committee.team_category.update_failed', uniId: uni_id, categoryId: category_id, error: err.message }));
    res.status(500).json({ error: 'Failed to update category' });
  }
});

/**
 * DELETE /api/committee/:uni_id/team-categories/:category_id
 * Delete a category (teams get category_id = NULL automatically via FK ON DELETE SET NULL).
 */
router.delete('/:uni_id/team-categories/:category_id', async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  const uni_id = parseInt(req.params.uni_id, 10);
  const category_id = parseInt(req.params.category_id, 10);
  if (isNaN(uni_id) || isNaN(category_id)) return res.status(400).json({ error: 'Invalid id' });

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  try {
    const result = await req.db.query(
      'DELETE FROM team_category WHERE category_id = $1 AND uni_id = $2 RETURNING category_id',
      [category_id, uni_id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Category not found' });
    logger.info('committee.team_category.deleted', ctx(req, { event: 'committee.team_category.deleted', uniId: uni_id, categoryId: category_id }));
    res.json({ success: true });
  } catch (err) {
    logger.error('committee.team_category.delete_failed', ctx(req, { event: 'committee.team_category.delete_failed', uniId: uni_id, categoryId: category_id, error: err.message }));
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

/**
 * PUT /api/committee/:uni_id/teams/:team_id/category
 * Assign (or unassign) a team to a category, with an optional rank.
 * Body: { category_id: number | null, category_rank: number | null }
 */
router.put('/:uni_id/teams/:team_id/category', validate(UniTeamParams, 'params'), validate(TeamCategoryAssignBody), async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, team_id } = req.params;

  const canManage = await hasPermission(req.db, req.session.userId, uni_id, 'manage_teams');
  if (!canManage) return res.status(403).json({ error: 'Insufficient permissions' });

  const { category_id, category_rank } = req.body;
  const catId = category_id;
  const rank = category_rank;

  try {
    // Verify category belongs to this uni (if setting)
    if (catId !== null) {
      const check = await req.db.query(
        'SELECT category_id FROM team_category WHERE category_id = $1 AND uni_id = $2',
        [catId, uni_id]
      );
      if (!check.rows[0]) return res.status(404).json({ error: 'Category not found' });
    }

    const result = await req.db.query(
      `UPDATE team SET category_id = $1, category_rank = $2
       WHERE team_id = $3 AND uni_id = $4
       RETURNING team_id, category_id, category_rank`,
      [catId, rank, team_id, uni_id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Team not found' });
    res.json({ success: true, team: result.rows[0] });
  } catch (err) {
    logger.error('committee.team_category.assign_failed', ctx(req, { event: 'committee.team_category.assign_failed', uniId: uni_id, teamId: team_id, categoryId: catId, error: err.message }));
    res.status(500).json({ error: 'Failed to assign category' });
  }
});

// ============================================================================
// EVENTS MANAGEMENT (manage_events permission)
// ============================================================================

/**
 * GET /api/committee/:uni_id/events
 * List all events with RSVP counts (requires manage_events or president/admin)
 */
router.get('/:uni_id/events', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    const [eventsRes, trialsRes] = await Promise.all([
      req.db.query(
        `SELECT e.*, g.game_name, g.image_url AS game_image_url, FALSE AS is_trial,
                (SELECT COUNT(*) FROM event_rsvp er WHERE er.event_id = e.event_id AND er.status = 'going')::int AS rsvp_going_count,
                (SELECT COUNT(*) FROM event_rsvp er WHERE er.event_id = e.event_id AND er.status = 'tentative')::int AS rsvp_tentative_count
         FROM universityevent e
         LEFT JOIN game g ON e.game_id = g.game_id
         WHERE e.uni_id = $1 ORDER BY e.event_date DESC`, [uni_id]
      ),
      req.db.query(
        `SELECT ts.trial_session_id AS event_id, ts.uni_id,
                COALESCE(g.game_name, 'Unknown') || ' Tryouts' AS title,
                ts.status, ts.created_at AS event_date, g.game_name, TRUE AS is_trial, ts.game_id,
                0 AS rsvp_going_count, 0 AS rsvp_tentative_count
         FROM trialsession ts LEFT JOIN game g ON ts.game_id = g.game_id
         WHERE ts.uni_id = $1 AND ts.status = 'open' ORDER BY ts.created_at DESC`, [uni_id]
      ),
    ]);
    res.json({ events: eventsRes.rows, trial_events: trialsRes.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

/**
 * POST /api/committee/:uni_id/events
 * Create a new event
 */
router.post('/:uni_id/events', validate(UniIdParams, 'params'), validate(EventBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    const { title, description, event_date, end_date, location, game_id, event_type, link_url, is_visible, create_discord_event, source_discord_event_id } = req.body;

    // Premium gate: free universities limited to 3 events
    const uniPremRes = await req.db.query('SELECT is_premium FROM University WHERE uni_id = $1', [uni_id]);
    if (!uniPremRes.rows[0]?.is_premium) {
      const evCountRes = await req.db.query('SELECT COUNT(*) FROM universityevent WHERE uni_id = $1', [uni_id]);
      if (parseInt(evCountRes.rows[0].count) >= 3) {
        return res.status(403).json({
          premium_required: true,
          message: 'Free universities can have up to 3 events. Upgrade to premium to add more.',
        });
      }
    }

    // source_discord_event_id: link to an existing Discord event (filled from import form)
    let discordEventId = source_discord_event_id || null;
    if (!discordEventId && create_discord_event) {
      try {
        const uniRow = await req.db.query('SELECT discord_guild_id FROM university WHERE uni_id = $1', [uni_id]);
        const guildId = uniRow.rows[0]?.discord_guild_id;
        if (guildId) {
          const guild = req.app.locals.discordBot?.client?.guilds?.cache?.get(guildId);
          if (guild) {
            const created = await guild.scheduledEvents.create({
              name: title,
              description: description || undefined,
              scheduledStartTime: new Date(event_date),
              scheduledEndTime: end_date ? new Date(end_date) : undefined,
              entityType: 3,
              entityMetadata: { location: location || 'TBA' },
              privacyLevel: 2,
            });
            discordEventId = created.id;
          }
        }
      } catch (discordErr) {
        console.warn('[committee/events] Discord event create failed:', discordErr.message);
      }
    }

    const result = await req.db.query(
      `INSERT INTO universityevent (uni_id, title, description, event_date, end_date, location, game_id, event_type, link_url, is_visible, created_by, discord_event_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
      [uni_id, title, description || null, event_date, end_date || null, location || null,
       game_id || null, event_type || 'event', link_url || null, is_visible !== false, req.session.userId, discordEventId]
    );
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.CREATE_EVENT, TARGET_TYPES.EVENT, result.rows[0].event_id, { title });
    logger.info('committee.event.created', ctx(req, { event: 'committee.event.created', uniId: uni_id, eventId: result.rows[0].event_id, title }));
    res.status(201).json({ event: result.rows[0] });
  } catch (error) {
    logger.error('committee.event.create_failed', ctx(req, { event: 'committee.event.create_failed', uniId: uni_id, error: error.message }));
    res.status(500).json({ error: 'Failed to create event' });
  }
});

/**
 * PUT /api/committee/:uni_id/events/:id
 * Update an event
 */
router.put('/:uni_id/events/:id', validate(UniAndIdParams, 'params'), validate(EventUpdateBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    const { title, description, event_date, end_date, location, game_id, event_type, link_url, is_visible, discord_event_sync } = req.body;

    if (discord_event_sync) {
      try {
        const evRow = await req.db.query(
          'SELECT discord_event_id FROM universityevent WHERE event_id = $1 AND uni_id = $2', [id, uni_id]
        );
        const discordEventId = evRow.rows[0]?.discord_event_id;
        if (discordEventId) {
          const uniRow = await req.db.query('SELECT discord_guild_id FROM university WHERE uni_id = $1', [uni_id]);
          const guildId = uniRow.rows[0]?.discord_guild_id;
          if (guildId) {
            const guild = req.app.locals.discordBot?.client?.guilds?.cache?.get(guildId);
            if (guild) {
              await guild.scheduledEvents.edit(discordEventId, {
                name: title,
                description: description || undefined,
                scheduledStartTime: new Date(event_date),
                scheduledEndTime: end_date ? new Date(end_date) : undefined,
                entityMetadata: { location: location || 'TBA' },
              }).catch(err => console.warn('[committee/events] Discord sync failed:', err.message));
            }
          }
        }
      } catch (discordErr) {
        console.warn('[committee/events] Discord event sync failed:', discordErr.message);
      }
    }

    const result = await req.db.query(
      `UPDATE universityevent SET title=$1, description=$2, event_date=$3, end_date=$4, location=$5,
       game_id=$6, event_type=$7, link_url=$8, is_visible=$9, discord_event_sync=$10
       WHERE event_id=$11 AND uni_id=$12 RETURNING *`,
      [title, description || null, event_date, end_date || null, location || null,
       game_id || null, event_type || 'event', link_url || null, is_visible !== false,
       discord_event_sync === true, id, uni_id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Event not found' });
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.UPDATE_EVENT, TARGET_TYPES.EVENT, parseInt(id), {});
    res.json({ event: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update event' });
  }
});

/**
 * DELETE /api/committee/:uni_id/events/:id
 * Delete an event
 */
router.delete('/:uni_id/events/:id', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    await req.db.query(`DELETE FROM universityevent WHERE event_id=$1 AND uni_id=$2`, [id, uni_id]);
    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.DELETE_EVENT, TARGET_TYPES.EVENT, parseInt(id), {});
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete event' });
  }
});

/**
 * POST /api/committee/:uni_id/events/:id/banner
 * Upload a banner image for an event
 */
router.post('/:uni_id/events/:id/banner', (req, res, next) => {
  imageUpload.single('banner')(req, res, err => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}, async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const evCheck = await req.db.query(
      'SELECT event_id FROM universityevent WHERE event_id = $1 AND uni_id = $2', [id, uni_id]
    );
    if (!evCheck.rows[0]) return res.status(404).json({ error: 'Event not found' });

    const url = `/public/uploads/${req.file.filename}`;
    await req.db.query('UPDATE universityevent SET banner_image_url = $1 WHERE event_id = $2', [url, id]);
    logger.info('committee.event.banner.uploaded', ctx(req, { event: 'committee.event.banner.uploaded', uniId: uni_id, eventId: id }));
    res.json({ success: true, banner_image_url: url });
  } catch (error) {
    logger.error('committee.event.banner.upload_failed', ctx(req, { event: 'committee.event.banner.upload_failed', uniId: uni_id, eventId: id, error: error.message }));
    res.status(500).json({ error: 'Failed to upload banner' });
  }
});

/**
 * DELETE /api/committee/:uni_id/events/:id/banner
 * Remove the banner image from an event
 */
router.delete('/:uni_id/events/:id/banner', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    const evCheck = await req.db.query(
      'SELECT event_id FROM universityevent WHERE event_id = $1 AND uni_id = $2', [id, uni_id]
    );
    if (!evCheck.rows[0]) return res.status(404).json({ error: 'Event not found' });

    await req.db.query('UPDATE universityevent SET banner_image_url = NULL WHERE event_id = $1', [id]);
    res.json({ success: true });
  } catch (error) {
    logger.error('committee.event.banner.remove_failed', ctx(req, { event: 'committee.event.banner.remove_failed', uniId: uni_id, eventId: id, error: error.message }));
    res.status(500).json({ error: 'Failed to remove banner' });
  }
});

/**
 * GET /api/committee/:uni_id/events/:id/rsvps
 * Get the RSVP lists for an event
 */
router.get('/:uni_id/events/:id/rsvps', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    // Verify event belongs to this university
    const evCheck = await req.db.query(
      'SELECT event_id FROM universityevent WHERE event_id = $1 AND uni_id = $2', [id, uni_id]
    );
    if (!evCheck.rows[0]) return res.status(404).json({ error: 'Event not found' });

    const result = await req.db.query(
      `SELECT er.rsvp_id, er.status, er.created_at,
              u.user_id, u.username, u.display_name, u.avatar_url
       FROM event_rsvp er
       JOIN "User" u ON u.user_id = er.user_id
       WHERE er.event_id = $1
       ORDER BY er.status ASC, er.created_at ASC`,
      [id]
    );
    const going     = result.rows.filter(r => r.status === 'going');
    const tentative = result.rows.filter(r => r.status === 'tentative');
    res.json({ going, tentative });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch RSVPs' });
  }
});

/**
 * POST /api/committee/:uni_id/events/:id/blast
 * Send an in-app notification + email to all RSVPs for an event
 * Body: { message: string }
 */
router.post('/:uni_id/events/:id/blast', validate(UniAndIdParams, 'params'), validate(EventBlastBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  const { message } = req.body;

  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    const evRes = await req.db.query(
      'SELECT event_id, title, event_date, location FROM universityevent WHERE event_id = $1 AND uni_id = $2',
      [id, uni_id]
    );
    if (!evRes.rows[0]) return res.status(404).json({ error: 'Event not found' });
    const ev = evRes.rows[0];

    // Get all RSVPs (both statuses — no 'not_going' exists)
    const rsvpRes = await req.db.query(
      `SELECT user_id FROM event_rsvp WHERE event_id = $1`, [id]
    );

    // Blast scalable for esport society scale (<200 RSVPs)
    for (const { user_id } of rsvpRes.rows) {
      await req.db.query(
        `INSERT INTO notification (user_id, uni_id, notification_type, title, body, link_url)
         VALUES ($1, $2, 'event_blast', $3, $4, $5)`,
        [user_id, parseInt(uni_id), `Update: ${ev.title}`, message.trim(), `/university/events`]
      );
      sendEmailIfPreferred(req.db, user_id, 'event_rsvp_update', () =>
        buildEventBlastEmail({
          eventTitle: ev.title,
          coordinatorMessage: message.trim(),
          eventDate: ev.event_date,
          location: ev.location,
        })
      );
      sendPushToUser(req.db, user_id, {
        title: `Update: ${ev.title}`,
        body: message.trim(),
        url: `/university/events`,
      }, 'event_rsvp_update');
    }

    await logCommitteeAction(req.db, parseInt(uni_id), req.session.userId,
      ACTION_TYPES.SEND_EVENT_BLAST, TARGET_TYPES.EVENT, parseInt(id),
      { recipients: rsvpRes.rows.length, message: message.slice(0, 100) });

    logger.info('committee.event.blast_sent', ctx(req, { event: 'committee.event.blast_sent', uniId: uni_id, eventId: parseInt(id), recipients: rsvpRes.rows.length }));
    res.json({ success: true, recipients: rsvpRes.rows.length });
  } catch (error) {
    logger.error('committee.event.blast_failed', ctx(req, { event: 'committee.event.blast_failed', uniId: uni_id, eventId: parseInt(id), error: error.message }));
    res.status(500).json({ error: 'Failed to send blast' });
  }
});

/**
 * GET /api/committee/:uni_id/events/:id/reminders
 * List scheduled reminders for an event
 */
router.get('/:uni_id/events/:id/reminders', async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    const result = await req.db.query(
      `SELECT reminder_id, remind_at, offset_label, sent, sent_at, created_at
       FROM event_reminder WHERE event_id = $1 AND uni_id = $2 ORDER BY remind_at ASC`,
      [id, uni_id]
    );
    res.json({ reminders: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch reminders' });
  }
});

/**
 * POST /api/committee/:uni_id/events/:id/reminders
 * Replace all unsent reminders for an event
 * Body: { offsets: [{ hours_before: number, label: string }] }
 */
router.post('/:uni_id/events/:id/reminders', validate(UniAndIdParams, 'params'), validate(EventRemindersBody), async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  const { uni_id, id } = req.params;
  const { offsets } = req.body;

  try {
    const allowed = await hasPermission(req.db, req.session.userId, uni_id, 'manage_events');
    if (!allowed) return res.status(403).json({ error: 'Insufficient permissions' });

    const evRes = await req.db.query(
      'SELECT event_id, event_date FROM universityevent WHERE event_id = $1 AND uni_id = $2', [id, uni_id]
    );
    if (!evRes.rows[0]) return res.status(404).json({ error: 'Event not found' });
    const eventDate = new Date(evRes.rows[0].event_date);

    // Delete unsent reminders before replacing
    await req.db.query(
      'DELETE FROM event_reminder WHERE event_id = $1 AND sent = FALSE', [id]
    );

    for (const offset of offsets) {
      const hoursBefore = Number(offset.hours_before);
      if (!isFinite(hoursBefore) || hoursBefore <= 0) continue;
      const remindAt = new Date(eventDate.getTime() - hoursBefore * 3600 * 1000);
      if (remindAt <= new Date()) continue; // Skip past dates

      await req.db.query(
        `INSERT INTO event_reminder (event_id, uni_id, remind_at, offset_label, created_by)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, uni_id, remindAt.toISOString(), offset.label || null, req.session.userId]
      );
    }

    const result = await req.db.query(
      `SELECT reminder_id, remind_at, offset_label, sent FROM event_reminder
       WHERE event_id = $1 AND uni_id = $2 ORDER BY remind_at ASC`, [id, uni_id]
    );
    res.json({ reminders: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to save reminders' });
  }
});

export default router;
