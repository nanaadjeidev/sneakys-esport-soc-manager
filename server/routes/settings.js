import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import logger from '../utils/logger.js';
import { ctx } from '../utils/logContext.js';
import { findUniversityByEmail } from '../utils/universityEmailDomains.js';

const router = express.Router();

// --- Schemas ---

const PersonalEmailBody = z.object({
  personal_email: z.string().trim().toLowerCase().email().or(z.string().trim().length(0)).optional().nullable(),
});

const UniversityEmailBody = z.object({
  university_email: z.string().trim().toLowerCase().email(),
});

const PreferencesBody = z.object({
  notification_preferences: z.any(),
});

const PushPreferencesBody = z.object({
  push_preferences: z.any(),
});

const DiscordPreferencesBody = z.object({
  discord_preferences: z.any(),
});

const PrivacyBody = z.object({
  hide_from_member_list: z.boolean(),
});

const ActiveUniBody = z.object({
  active_uni_id: z.coerce.number().int().positive(),
});

// --- Middleware ---

// All routes require authentication
const requireAuth = (req, res, next) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not authenticated' });
  next();
};

// 3 exports per user per hour
const dataExportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => String(req.session.userId),
  message: { error: 'Too many export requests. Please wait before requesting another export.' },
});

/**
 * GET /api/settings
 * Return the authenticated user's settings fields
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await req.db.query(
      `SELECT u.user_id, u.username, u.personal_email, u.university_email,
              u.notification_preferences, u.push_preferences, u.discord_preferences,
              u.hide_from_member_list,
              u.uni_id, u.secondary_uni_id, u.active_uni_id, u.verified,
              uni.uni_name, uni.email_domain, uni.email_domains, uni.url_slug,
              suni.uni_name AS secondary_uni_name
       FROM "User" u
       LEFT JOIN University uni ON u.uni_id = uni.uni_id
       LEFT JOIN University suni ON u.secondary_uni_id = suni.uni_id
       WHERE u.user_id = $1`,
      [req.session.userId]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'User not found' });
    res.json(result.rows[0]);
  } catch (error) {
    logger.error('settings.fetch.failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
});

/**
 * PUT /api/settings/personal-email
 * Update the user's personal email
 */
router.put('/personal-email', requireAuth, validate(PersonalEmailBody), async (req, res) => {
  const { personal_email } = req.body;

  // Basic validation - allow null/empty to clear it
  const email = personal_email ? personal_email.trim().toLowerCase() : null;

  try {
    await req.db.query(
      'UPDATE "User" SET personal_email = $1 WHERE user_id = $2',
      [email, req.session.userId]
    );
    logger.info('settings.personal_email.updated', ctx(req, {
      event: 'settings.personal_email.updated',
      hasEmail: !!email,
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.personal_email.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update email' });
  }
});

/**
 * PUT /api/settings/notifications
 * Update the user's notification preferences
 */
router.put('/notifications', requireAuth, validate(PreferencesBody), async (req, res) => {
  const { notification_preferences = {} } = req.body;

  if (notification_preferences === null || typeof notification_preferences !== 'object') {
    return res.status(400).json({ error: 'notification_preferences must be an object' });
  }

  const NOTIF_KEYS = ['team_invites', 'team_added', 'match_results', 'announcements',
    'trial_updates', 'trial_signup_confirmation', 'welfare_ticket_assigned', 'scrim_result',
    'report_received', 'committee_position', 'task_assigned', 'event_rsvp_update', 'event_reminder'];

  const sanitised = {};
  for (const key of NOTIF_KEYS) {
    if (key in notification_preferences) {
      sanitised[key] = Boolean(notification_preferences[key]);
    }
  }

  try {
    await req.db.query(
      'UPDATE "User" SET notification_preferences = $1::jsonb WHERE user_id = $2',
      [JSON.stringify(sanitised), req.session.userId]
    );
    logger.info('settings.notifications.updated', ctx(req, {
      event: 'settings.notifications.updated',
      keys: Object.keys(sanitised),
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.notifications.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update notification preferences' });
  }
});

/**
 * PUT /api/settings/university-email
 * Change the user's university email (and therefore their registered university).
 * Marks the user inactive on active teams from their old university.
 */
router.put('/university-email', requireAuth, validate(UniversityEmailBody), async (req, res) => {
  const { university_email } = req.body;

  const email = university_email.trim().toLowerCase();

  try {
    const emailDomain = email.split('@')[1];
    const newUni = await findUniversityByEmail(req.db, email);

    if (!newUni) {
      return res.status(400).json({
        error: 'No registered university found for this email domain',
        domain: emailDomain,
      });
    }

    // Get user's current university
    const userResult = await req.db.query(
      'SELECT uni_id FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    const oldUniId = userResult.rows[0]?.uni_id;

    // If same university as current, just update the email (re-verify same uni)
    if (oldUniId === newUni.uni_id) {
      await req.db.query(
        'UPDATE "User" SET university_email = $1, verified = FALSE WHERE user_id = $2',
        [email, req.session.userId]
      );
      logger.info('settings.university_email.updated', ctx(req, {
        event: 'settings.university_email.updated',
        uniId: newUni.uni_id,
        uniName: newUni.uni_name,
        uniChanged: false,
      }));
      return res.json({ success: true, university: { uni_id: newUni.uni_id, uni_name: newUni.uni_name } });
    }

    // Different university - mark user inactive on old uni's active teams
    let teamsDeactivated = 0;
    if (oldUniId) {
      const deactivateResult = await req.db.query(
        `UPDATE TeamUser tu
         SET is_active = FALSE
         FROM Team t
         WHERE tu.team_id = t.team_id
           AND tu.user_id = $1
           AND tu.is_active = TRUE
           AND t.uni_id = $2`,
        [req.session.userId, oldUniId]
      );
      teamsDeactivated = deactivateResult.rowCount;
    }

    // Update user record
    await req.db.query(
      `UPDATE "User"
       SET university_email = $1,
           uni_id = $2,
           verified = FALSE
       WHERE user_id = $3`,
      [email, newUni.uni_id, req.session.userId]
    );

    logger.info('settings.university_email.updated', ctx(req, {
      event: 'settings.university_email.updated',
      oldUniId,
      newUniId: newUni.uni_id,
      newUniName: newUni.uni_name,
      uniChanged: true,
      teamsDeactivated,
    }));

    res.json({
      success: true,
      university: { uni_id: newUni.uni_id, uni_name: newUni.uni_name },
      teams_left: !!oldUniId,
    });
  } catch (error) {
    logger.error('settings.university_email.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update university email' });
  }
});

/**
 * PUT /api/settings/privacy
 * Update user privacy settings (hide_from_member_list)
 */
router.put('/privacy', requireAuth, validate(PrivacyBody), async (req, res) => {
  const { hide_from_member_list } = req.body;

  try {
    await req.db.query(
      'UPDATE "User" SET hide_from_member_list = $1 WHERE user_id = $2',
      [hide_from_member_list, req.session.userId]
    );
    logger.info('settings.privacy.updated', ctx(req, {
      event: 'settings.privacy.updated',
      hideFromMemberList: hide_from_member_list,
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.privacy.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update privacy settings' });
  }
});

/**
 * PUT /api/settings/active-university
 * Switch the user's active university display between primary and secondary.
 * body: { active_uni_id: number }
 */
router.put('/active-university', requireAuth, validate(ActiveUniBody), async (req, res) => {
  const { active_uni_id } = req.body;

  try {
    const userRes = await req.db.query(
      'SELECT uni_id, secondary_uni_id, active_uni_id FROM "User" WHERE user_id = $1',
      [req.session.userId]
    );
    if (!userRes.rows.length) return res.status(404).json({ error: 'User not found' });

    const { uni_id, secondary_uni_id, active_uni_id: prev_active } = userRes.rows[0];
    if (active_uni_id !== uni_id && active_uni_id !== secondary_uni_id) {
      return res.status(400).json({ error: 'active_uni_id must be one of your enrolled universities' });
    }

    await req.db.query(
      'UPDATE "User" SET active_uni_id = $1 WHERE user_id = $2',
      [active_uni_id, req.session.userId]
    );
    logger.info('settings.active_university.switched', ctx(req, {
      event: 'settings.active_university.switched',
      fromUniId: prev_active ?? uni_id,
      toUniId: active_uni_id,
    }));
    res.json({ success: true, active_uni_id });
  } catch (error) {
    logger.error('settings.active_university.switch_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update active university' });
  }
});

/**
 * PUT /api/settings/push-preferences
 * Update per-type push notification preferences
 */
router.put('/push-preferences', requireAuth, validate(PushPreferencesBody), async (req, res) => {
  const { push_preferences } = req.body;

  const NOTIF_KEYS = ['team_invites', 'team_added', 'match_results', 'announcements',
    'trial_updates', 'trial_signup_confirmation', 'welfare_ticket_assigned', 'scrim_result',
    'report_received', 'committee_position', 'task_assigned', 'event_rsvp_update', 'event_reminder'];

  const sanitised = {};
  for (const key of NOTIF_KEYS) {
    if (key in push_preferences) {
      sanitised[key] = Boolean(push_preferences[key]);
    }
  }

  try {
    await req.db.query(
      'UPDATE "User" SET push_preferences = $1::jsonb WHERE user_id = $2',
      [JSON.stringify(sanitised), req.session.userId]
    );
    logger.info('settings.push_preferences.updated', ctx(req, {
      event: 'settings.push_preferences.updated',
      keys: Object.keys(sanitised),
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.push_preferences.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update push preferences' });
  }
});

/**
 * PUT /api/settings/discord-preferences
 * Update per-type Discord DM notification preferences
 */
router.put('/discord-preferences', requireAuth, validate(DiscordPreferencesBody), async (req, res) => {
  const { discord_preferences } = req.body;

  const NOTIF_KEYS = ['team_invites', 'team_added', 'match_results', 'announcements',
    'trial_updates', 'trial_signup_confirmation', 'welfare_ticket_assigned', 'scrim_result',
    'report_received', 'committee_position', 'task_assigned', 'event_rsvp_update', 'event_reminder'];

  const sanitised = {};
  for (const key of NOTIF_KEYS) {
    if (key in discord_preferences) {
      sanitised[key] = Boolean(discord_preferences[key]);
    }
  }

  try {
    await req.db.query(
      'UPDATE "User" SET discord_preferences = $1::jsonb WHERE user_id = $2',
      [JSON.stringify(sanitised), req.session.userId]
    );
    logger.info('settings.discord_preferences.updated', ctx(req, {
      event: 'settings.discord_preferences.updated',
      keys: Object.keys(sanitised),
    }));
    res.json({ success: true });
  } catch (error) {
    logger.error('settings.discord_preferences.update_failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to update Discord preferences' });
  }
});

/**
 * GET /api/settings/data-export
 * Returns a JSON bundle of all personal data held for the requesting user.
 * The response triggers a file download via Content-Disposition.
 */
router.get('/data-export', requireAuth, dataExportLimiter, async (req, res) => {
  const userId = req.session.userId;

  try {
    const [
      profileRes,
      gameProfilesRes,
      teamMembershipsRes,
      committeeRolesRes,
      trialSignupsRes,
      notificationsRes,
      templateUpvotesRes,
    ] = await Promise.all([
      req.db.query(
        `SELECT user_id, username, display_name, bio, personal_email, university_email,
                real_name, show_real_name, pronouns, graduation_year, course, preferred_playstyle,
                banner_color, accent_color, social_links, hide_from_member_list,
                is_premium, created_at
         FROM "User" WHERE user_id = $1`,
        [userId]
      ),
      req.db.query(
        `SELECT g.game_name, ugp.rank_label, ugp.role_label, ugp.tracker_url, ugp.updated_at
         FROM user_game_profile ugp
         JOIN game g ON g.game_id = ugp.game_id
         WHERE ugp.user_id = $1`,
        [userId]
      ),
      req.db.query(
        `SELECT t.team_name, t.team_type, tu.joined_at
         FROM teamuser tu
         JOIN team t ON t.team_id = tu.team_id
         WHERE tu.user_id = $1`,
        [userId]
      ),
      req.db.query(
        `SELECT cr.role_name, ucr.assigned_at, ucr.is_active,
                u.uni_name
         FROM usercommitteerole ucr
         JOIN committeerole cr ON cr.role_id = ucr.role_id
         JOIN university u ON u.uni_id = cr.uni_id
         WHERE ucr.user_id = $1`,
        [userId]
      ),
      req.db.query(
        `SELECT ts.title AS session_name, g.game_name, tsu.signed_up_at, tsu.status
         FROM trialsignup tsu
         JOIN trialsession ts ON ts.trial_session_id = tsu.trial_session_id
         JOIN game g ON g.game_id = ts.game_id
         WHERE tsu.user_id = $1`,
        [userId]
      ),
      req.db.query(
        `SELECT notification_type, title, body, is_read, created_at
         FROM notification
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 500`,
        [userId]
      ),
      req.db.query(
        `SELECT tt.template_name, tu.created_at AS upvoted_at
         FROM templateupvote tu
         JOIN trialtemplate tt ON tt.template_id = tu.template_id
         WHERE tu.user_id = $1`,
        [userId]
      ),
    ]);

    if (!profileRes.rows.length) {
      return res.status(404).json({ error: 'User not found' });
    }

    const exportPayload = {
      exported_at: new Date().toISOString(),
      profile: profileRes.rows[0],
      game_profiles: gameProfilesRes.rows,
      team_memberships: teamMembershipsRes.rows,
      committee_roles: committeeRolesRes.rows,
      trial_signups: trialSignupsRes.rows,
      notifications: notificationsRes.rows,
      template_upvotes: templateUpvotesRes.rows,
    };

    logger.info('settings.data_export.requested', ctx(req, {
      event: 'settings.data_export.requested',
    }));

    const filename = `data-export-${profileRes.rows[0].username}-${Date.now()}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.json(exportPayload);
  } catch (error) {
    logger.error('settings.data_export.failed', ctx(req, { error: error.message }));
    res.status(500).json({ error: 'Failed to generate data export' });
  }
});

export default router;
